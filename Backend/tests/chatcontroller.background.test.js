const test = require("node:test");
const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");

const VERCEL_REQUEST_CONTEXT_SYMBOL = Symbol.for("@vercel/request-context");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function loadChatControllerWithMocks(overrides = {}) {
  const paths = {
    chatcontroller: require.resolve("../controllers/chatcontroller"),
    accuracyservice: require.resolve("../controllers/accuracyservice"),
    aura: require.resolve("../models/Aura"),
    user: require.resolve("../models/User"),
    turnEval: require.resolve("../models/TurnEval"),
    review: require.resolve("../models/Review"),
    accuracy: require.resolve("../models/Accuracy"),
    client: require.resolve("../utils/Client"),
    memoryService: require.resolve("../services/memoryService"),
  };

  const originals = {};
  for (const [key, modPath] of Object.entries(paths)) {
    originals[key] = require.cache[modPath];
    delete require.cache[modPath];
  }

  const inject = (modPath, exportsObj) => {
    require.cache[modPath] = {
      id: modPath,
      filename: modPath,
      loaded: true,
      exports: exportsObj,
    };
  };

  const defaultAura = {
    findOne: async () => ({
      personality: {
        Openness: { Description: "Curious and reflective" },
        Conscientiousness: { Description: "Organized" },
        Extraversion: { Description: "Warm" },
        Agreeableness: { Description: "Kind" },
        Neuroticism: { Description: "Calm" },
        Relations: { Description: "Close with family" },
        Other: { Description: "Loves hiking" },
        Style: { Description: "Direct and casual" },
      },
    }),
  };

  const defaultUser = {
    findById: async () => ({ name: "Alex" }),
  };

  const defaultMemoryService = {
    retrieveMemories: async () => [
      {
        id: "entry-1",
        title: "Morning hike",
        text: "Went hiking at sunrise in the hills and drank hot coffee.",
        date: new Date("2026-06-01T08:00:00Z"),
      },
    ],
    tokenize: require("../services/memoryService").tokenize,
  };

  const defaultClient = {
    callGroqChat: async () =>
      "I still remember that sunrise hike in the hills with hot coffee.",
  };

  const defaultTurnEval = {
    create: async (doc) => ({ _id: "turn-1", ...doc, createdAt: new Date() }),
    find: () => ({
      sort: () => ({
        limit: async () => [
          {
            memoryGrounding: 80,
            inCharacter: 100,
            createdAt: new Date(),
          },
        ],
      }),
    }),
  };

  const defaultReview = {
    find: () => ({
      sort: async () => [],
    }),
  };

  const defaultAccuracy = {
    findOneAndUpdate: async (_filter, update) => ({
      _id: "acc-1",
      ...update,
    }),
  };

  inject(paths.aura, overrides.Aura || defaultAura);
  inject(paths.user, overrides.User || defaultUser);
  inject(paths.turnEval, overrides.TurnEval || defaultTurnEval);
  inject(paths.review, overrides.Review || defaultReview);
  inject(paths.accuracy, overrides.Accuracy || defaultAccuracy);
  inject(paths.client, overrides.Client || defaultClient);
  inject(paths.memoryService, overrides.memoryService || defaultMemoryService);

  if (overrides.accuracyservice) {
    inject(paths.accuracyservice, overrides.accuracyservice);
  }

  const controller = require(paths.chatcontroller);

  const restore = () => {
    for (const [key, modPath] of Object.entries(paths)) {
      if (originals[key]) {
        require.cache[modPath] = originals[key];
      } else {
        delete require.cache[modPath];
      }
    }
  };

  return { controller, restore };
}

function createMockRes() {
  const result = {
    statusCode: null,
    body: null,
    jsonCalledAt: null,
  };
  const res = {
    status(code) {
      result.statusCode = code;
      return res;
    },
    json(payload) {
      result.jsonCalledAt = performance.now();
      result.body = payload;
      return res;
    },
  };
  return { res, result };
}

test("POST /api/chat/send flushes immediately with 0 post-LLM DB awaits and cuts latency", async () => {
  const DB_RTT_MS = 45;
  const turnEvalDone = createDeferred();
  const accuracyDone = createDeferred();
  let llmFinishedAt = 0;
  let turnEvalCompletedBeforeJson = false;
  let accuracyCompletedBeforeJson = false;

  const { controller, restore } = loadChatControllerWithMocks({
    Client: {
      callGroqChat: async () => {
        const reply =
          "That sunrise hike in the hills with hot coffee was unforgettable.";
        llmFinishedAt = performance.now();
        return reply;
      },
    },
    TurnEval: {
      create: async (doc) => {
        await sleep(DB_RTT_MS);
        turnEvalDone.resolve(doc);
        return { _id: "turn-bench", ...doc, createdAt: new Date() };
      },
      find: () => ({
        sort: () => ({
          limit: async () => {
            await sleep(DB_RTT_MS);
            return [
              {
                memoryGrounding: 75,
                inCharacter: 100,
                createdAt: new Date(),
              },
            ];
          },
        }),
      }),
    },
    Review: {
      find: () => ({
        sort: async () => {
          await sleep(DB_RTT_MS);
          return [];
        },
      }),
    },
    Accuracy: {
      findOneAndUpdate: async (_filter, update) => {
        await sleep(DB_RTT_MS);
        accuracyDone.resolve(update);
        return { _id: "acc-bench", ...update };
      },
    },
  });

  const prevApiKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-key";

  try {
    // Baseline: 3 sequential DB round-trips after LLM completion
    const baselineStart = performance.now();
    await sleep(DB_RTT_MS); // TurnEval.create
    await sleep(DB_RTT_MS); // Promise.all([Review.find, TurnEval.find])
    await sleep(DB_RTT_MS); // Accuracy.findOneAndUpdate
    const baselinePostLlmMs = performance.now() - baselineStart;

    const { res, result } = createMockRes();
    const req = {
      userId: "507f1f77bcf86cd799439011",
      body: {
        userMessage: "Remember our hike?",
        history: [],
        sessionId: "507f1f77bcf86cd799439012",
      },
    };

    await controller.sendMessage(req, res);

    // Check whether DB writes were still pending when res.json flushed
    const turnState = await Promise.race([
      turnEvalDone.promise.then(() => "done"),
      Promise.resolve("pending"),
    ]);
    const accState = await Promise.race([
      accuracyDone.promise.then(() => "done"),
      Promise.resolve("pending"),
    ]);
    turnEvalCompletedBeforeJson = turnState === "done";
    accuracyCompletedBeforeJson = accState === "done";

    const actualPostLlmMs = result.jsonCalledAt - llmFinishedAt;

    assert.equal(result.statusCode, 200);
    assert.equal(
      result.body.assistantMessage,
      "That sunrise hike in the hills with hot coffee was unforgettable.",
    );
    assert.equal(typeof result.body.turnScores.memoryGrounding, "number");
    assert.equal(typeof result.body.turnScores.inCharacter, "number");
    assert.equal(result.body.turnScores.memoriesUsed, 1);
    assert.equal(result.body.accuracy, null);

    // Confirm 0 post-LLM DB awaits before res.json
    assert.equal(turnEvalCompletedBeforeJson, false);
    assert.equal(accuracyCompletedBeforeJson, false);
    assert.ok(
      actualPostLlmMs < 25,
      `Expected post-LLM latency < 25ms, got ${actualPostLlmMs.toFixed(2)}ms (baseline: ${baselinePostLlmMs.toFixed(2)}ms)`,
    );
    assert.ok(
      baselinePostLlmMs > actualPostLlmMs * 4,
      `Expected significant latency reduction (baseline ${baselinePostLlmMs.toFixed(2)}ms vs actual ${actualPostLlmMs.toFixed(2)}ms)`,
    );

    // Wait for background persistence to finish and confirm both writes completed
    const savedTurn = await turnEvalDone.promise;
    const savedAccuracy = await accuracyDone.promise;

    assert.equal(savedTurn.userId, "507f1f77bcf86cd799439011");
    assert.equal(savedTurn.sessionId, "507f1f77bcf86cd799439012");
    assert.deepEqual(savedTurn.retrievedEntryIds, ["entry-1"]);
    assert.equal(savedAccuracy.userId, "507f1f77bcf86cd799439011");
    assert.equal(savedAccuracy.method, "composite-v1");
    assert.equal(savedAccuracy.sampleCounts.turns, 1);
  } finally {
    if (prevApiKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = prevApiKey;
    }
    restore();
  }
});

test("Background DB failures log errors without failing chat reply or causing unhandled rejections", async () => {
  const errorLogged = createDeferred();
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);

  const originalConsoleError = console.error;
  const loggedMessages = [];
  console.error = (...args) => {
    loggedMessages.push(args.join(" "));
    if (String(args[0]).includes("Turn eval failed:")) {
      errorLogged.resolve(args.join(" "));
    }
  };

  const { controller, restore } = loadChatControllerWithMocks({
    TurnEval: {
      create: async () => {
        await sleep(10);
        throw new Error("MongoDB write timeout");
      },
    },
  });

  const prevApiKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-key";

  try {
    const { res, result } = createMockRes();
    await controller.sendMessage(
      {
        userId: "507f1f77bcf86cd799439011",
        body: { userMessage: "Hey there", history: [] },
      },
      res,
    );

    assert.equal(result.statusCode, 200);
    assert.equal(typeof result.body.assistantMessage, "string");
    assert.ok(result.body.turnScores);
    assert.equal(result.body.accuracy, null);

    const logged = await errorLogged.promise;
    await sleep(20);

    assert.match(logged, /Turn eval failed:.*MongoDB write timeout/);
    assert.equal(unhandled.length, 0);
  } finally {
    console.error = originalConsoleError;
    process.off("unhandledRejection", onUnhandled);
    if (prevApiKey === undefined) {
      delete process.env.GROQ_API_KEY;
    } else {
      process.env.GROQ_API_KEY = prevApiKey;
    }
    restore();
  }
});

test("scheduleBackgroundTask calls Vercel waitUntil on Vercel and falls back cleanly in local Node", async () => {
  const { controller, restore } = loadChatControllerWithMocks();
  const prevVercel = process.env.VERCEL;
  const prevCtx = globalThis[VERCEL_REQUEST_CONTEXT_SYMBOL];

  try {
    // 1. Explicit Vercel mode with waitUntilFn
    let receivedPromise = null;
    const vercelTask = controller.scheduleBackgroundTask(Promise.resolve("ok"), {
      isVercel: true,
      waitUntilFn: (p) => {
        receivedPromise = p;
      },
    });
    assert.strictEqual(receivedPromise, vercelTask);
    await vercelTask;

    // 2. Real @vercel/functions waitUntil integration via Vercel request context symbol
    process.env.VERCEL = "1";
    const trackedByVercel = [];
    globalThis[VERCEL_REQUEST_CONTEXT_SYMBOL] = {
      get: () => ({
        waitUntil: (p) => trackedByVercel.push(p),
      }),
    };

    const realWaitUntilTask = controller.scheduleBackgroundTask(
      Promise.resolve("persisted"),
    );
    assert.equal(trackedByVercel.length, 1);
    assert.strictEqual(trackedByVercel[0], realWaitUntilTask);
    await realWaitUntilTask;

    // 3. Local Node mode (no VERCEL env, no Vercel request context)
    delete process.env.VERCEL;
    delete globalThis[VERCEL_REQUEST_CONTEXT_SYMBOL];
    let localWaitUntilCalled = false;
    const localTask = controller.scheduleBackgroundTask(Promise.resolve("local"), {
      waitUntilFn: () => {
        localWaitUntilCalled = true;
      },
    });
    assert.equal(localWaitUntilCalled, false);
    await localTask;
  } finally {
    if (prevVercel === undefined) {
      delete process.env.VERCEL;
    } else {
      process.env.VERCEL = prevVercel;
    }
    if (prevCtx === undefined) {
      delete globalThis[VERCEL_REQUEST_CONTEXT_SYMBOL];
    } else {
      globalThis[VERCEL_REQUEST_CONTEXT_SYMBOL] = prevCtx;
    }
    restore();
  }
});
