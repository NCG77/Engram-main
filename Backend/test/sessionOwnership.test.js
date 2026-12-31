const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const jwt = require("jsonwebtoken");

const Session = require("../models/Session");
const Aura = require("../models/Aura");
const User = require("../models/User");
const TurnEval = require("../models/TurnEval");
const Review = require("../models/Review");

const clientUtil = require("../utils/Client");
const memoryService = require("../services/memoryService");
const personaEval = require("../services/personaEval");
const accuracyService = require("../controllers/accuracyservice");

const {
  SESSION_NOT_FOUND_ERROR,
  validateOwnedSessionId,
} = require("../utils/sessionValidation");

const USER_A_ID = "507f1f77bcf86cd799439011";
const USER_B_ID = "507f1f77bcf86cd799439012";
const SESSION_A_ID = "65a1b2c3d4e5f60718293a4b";
const SESSION_B_ID = "65a1b2c3d4e5f60718293a4c";
const TEST_JWT_SECRET = "test-jwt-secret-for-session-ownership";

// Track stubbed calls across tests
let sessionStore = new Map();
let calls = {};

function resetMocks() {
  sessionStore = new Map([
    [SESSION_A_ID, USER_A_ID],
    [SESSION_B_ID, USER_B_ID],
  ]);

  calls = {
    sessionExists: [],
    callGroqChat: [],
    turnEvalCreate: [],
    reviewCreate: [],
    recomputeAccuracy: [],
  };
}

// Install stubs before requiring routes/controllers (which destructure service exports)
const originalSessionExists = Session.exists;
const originalAuraFindOne = Aura.findOne;
const originalUserFindById = User.findById;
const originalTurnEvalCreate = TurnEval.create;
const originalReviewCreate = Review.create;
const originalCallGroqChat = clientUtil.callGroqChat;
const originalRetrieveMemories = memoryService.retrieveMemories;
const originalEvaluateTurn = personaEval.evaluateTurn;
const originalRecomputeAccuracy = accuracyService.recomputeAccuracy;

Session.exists = async (query) => {
  calls.sessionExists.push(query);
  const owner = sessionStore.get(String(query._id));
  return owner && owner === String(query.userId) ? { _id: query._id } : null;
};

Aura.findOne = async () => ({
  personality: {
    Openness: { Description: "Curious" },
    Conscientiousness: { Description: "Organized" },
    Extraversion: { Description: "Warm" },
    Agreeableness: { Description: "Kind" },
    Neuroticism: { Description: "Calm" },
    Relations: { Description: "Close" },
    Other: { Description: "Reflective" },
    Style: { Description: "Direct" },
  },
});

User.findById = async () => ({ name: "Alice" });

TurnEval.create = async (doc) => {
  calls.turnEvalCreate.push(doc);
  return { _id: "65a1b2c3d4e5f60718293a99", ...doc };
};

Review.create = async (doc) => {
  calls.reviewCreate.push(doc);
  return { _id: "65a1b2c3d4e5f60718293a88", ...doc };
};

clientUtil.callGroqChat = async (messages, apiKey) => {
  calls.callGroqChat.push({ messages, apiKey });
  return "I remember that day well.";
};

memoryService.retrieveMemories = async () => [];

personaEval.evaluateTurn = () => ({
  memoryGrounding: 80,
  inCharacter: 90,
});

accuracyService.recomputeAccuracy = async (userId) => {
  calls.recomputeAccuracy.push(userId);
  return {
    overallScore: 85,
    breakdown: { likeness: 85 },
    sampleCounts: { reviews: 1, turns: 1 },
    method: "composite-v1",
  };
};

// Require routes AFTER stubbing destructured dependencies
const chatRoutes = require("../routes/chat");
const reviewRoutes = require("../routes/review");

describe("validateOwnedSessionId helper", () => {
  beforeEach(() => {
    resetMocks();
  });

  it("returns valid with undefined sessionId when omitted, null, or empty string", async () => {
    for (const value of [undefined, null, ""]) {
      const result = await validateOwnedSessionId(value, USER_A_ID);
      assert.deepEqual(result, { valid: true, sessionId: undefined });
    }
    assert.equal(calls.sessionExists.length, 0);
  });

  it("returns valid with sessionId when owned by caller", async () => {
    const result = await validateOwnedSessionId(SESSION_A_ID, USER_A_ID);
    assert.deepEqual(result, { valid: true, sessionId: SESSION_A_ID });
    assert.deepEqual(calls.sessionExists, [
      { _id: SESSION_A_ID, userId: USER_A_ID },
    ]);
  });

  it("returns invalid when session belongs to another user", async () => {
    const result = await validateOwnedSessionId(SESSION_B_ID, USER_A_ID);
    assert.deepEqual(result, { valid: false });
  });

  it("returns invalid for malformed strings and non-string types without querying DB", async () => {
    const badInputs = [
      "not-an-object-id",
      "12345",
      "   ",
      [SESSION_A_ID],
      { $ne: null },
      123456789012,
      true,
    ];
    for (const bad of badInputs) {
      const result = await validateOwnedSessionId(bad, USER_A_ID);
      assert.deepEqual(result, { valid: false });
    }
    assert.equal(calls.sessionExists.length, 0);
  });
});

describe("Session ownership enforcement in HTTP handlers", () => {
  let server;
  let baseUrl;
  let tokenUserA;
  let prevJwtSecret;
  let prevGroqKey;

  before(async () => {
    prevJwtSecret = process.env.JWT_SECRET;
    prevGroqKey = process.env.GROQ_API_KEY;
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    process.env.GROQ_API_KEY = "test-groq-api-key";

    tokenUserA = jwt.sign({ id: USER_A_ID }, TEST_JWT_SECRET);

    const app = express();
    app.use(express.json());
    app.use("/api/chat", chatRoutes);
    app.use("/api/reviews", reviewRoutes);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));

    if (prevJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwtSecret;

    if (prevGroqKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroqKey;

    Session.exists = originalSessionExists;
    Aura.findOne = originalAuraFindOne;
    User.findById = originalUserFindById;
    TurnEval.create = originalTurnEvalCreate;
    Review.create = originalReviewCreate;
    clientUtil.callGroqChat = originalCallGroqChat;
    memoryService.retrieveMemories = originalRetrieveMemories;
    personaEval.evaluateTurn = originalEvaluateTurn;
    accuracyService.recomputeAccuracy = originalRecomputeAccuracy;
  });

  beforeEach(() => {
    resetMocks();
  });

  async function postJson(path, body) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenUserA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  describe("POST /api/chat/send", () => {
    it("succeeds when sessionId is omitted or null", async () => {
      const resOmitted = await postJson("/api/chat/send", {
        userMessage: "Hello there",
      });
      assert.equal(resOmitted.status, 200);
      assert.equal(calls.turnEvalCreate.length, 1);
      assert.equal(calls.turnEvalCreate[0].sessionId, undefined);

      const resNull = await postJson("/api/chat/send", {
        userMessage: "Hello again",
        sessionId: null,
      });
      assert.equal(resNull.status, 200);
      assert.equal(calls.turnEvalCreate.length, 2);
      assert.equal(calls.turnEvalCreate[1].sessionId, undefined);
    });

    it("succeeds and persists sessionId when owned by caller", async () => {
      const { status, data } = await postJson("/api/chat/send", {
        userMessage: "Hello from my session",
        sessionId: SESSION_A_ID,
      });
      assert.equal(status, 200);
      assert.equal(data.assistantMessage, "I remember that day well.");
      assert.equal(calls.turnEvalCreate.length, 1);
      assert.equal(calls.turnEvalCreate[0].sessionId, SESSION_A_ID);
    });

    it("returns 404 without calling Groq or writing TurnEval for another user's sessionId", async () => {
      const { status, data } = await postJson("/api/chat/send", {
        userMessage: "Trying another user's session",
        sessionId: SESSION_B_ID,
      });
      assert.equal(status, 404);
      assert.deepEqual(data, { error: SESSION_NOT_FOUND_ERROR });
      assert.equal(calls.callGroqChat.length, 0);
      assert.equal(calls.turnEvalCreate.length, 0);
    });

    it("returns 404 without calling Groq or writing TurnEval for malformed or non-string sessionId", async () => {
      for (const badSessionId of ["invalid-id", [SESSION_A_ID], { $ne: null }]) {
        const { status, data } = await postJson("/api/chat/send", {
          userMessage: "Malformed session test",
          sessionId: badSessionId,
        });
        assert.equal(status, 404);
        assert.deepEqual(data, { error: SESSION_NOT_FOUND_ERROR });
      }
      assert.equal(calls.callGroqChat.length, 0);
      assert.equal(calls.turnEvalCreate.length, 0);
      assert.equal(calls.sessionExists.length, 0);
    });
  });

  describe("POST /api/reviews", () => {
    it("succeeds when sessionId is omitted or null", async () => {
      const resOmitted = await postJson("/api/reviews", {
        overallLikeness: 8,
      });
      assert.equal(resOmitted.status, 201);
      assert.equal(calls.reviewCreate.length, 1);
      assert.equal(calls.reviewCreate[0].sessionId, undefined);

      const resNull = await postJson("/api/reviews", {
        overallLikeness: 9,
        sessionId: null,
      });
      assert.equal(resNull.status, 201);
      assert.equal(calls.reviewCreate.length, 2);
      assert.equal(calls.reviewCreate[1].sessionId, undefined);
    });

    it("succeeds and persists sessionId when owned by caller", async () => {
      const { status, data } = await postJson("/api/reviews", {
        overallLikeness: 9,
        sessionId: SESSION_A_ID,
      });
      assert.equal(status, 201);
      assert.equal(data.message, "Review saved");
      assert.equal(calls.reviewCreate.length, 1);
      assert.equal(calls.reviewCreate[0].sessionId, SESSION_A_ID);
    });

    it("returns 404 without writing Review for another user's sessionId", async () => {
      const { status, data } = await postJson("/api/reviews", {
        overallLikeness: 7,
        sessionId: SESSION_B_ID,
      });
      assert.equal(status, 404);
      assert.deepEqual(data, { error: SESSION_NOT_FOUND_ERROR });
      assert.equal(calls.reviewCreate.length, 0);
    });

    it("returns 404 without writing Review for malformed or non-string sessionId", async () => {
      for (const badSessionId of ["not-a-valid-id", [SESSION_A_ID], { $ne: null }]) {
        const { status, data } = await postJson("/api/reviews", {
          overallLikeness: 7,
          sessionId: badSessionId,
        });
        assert.equal(status, 404);
        assert.deepEqual(data, { error: SESSION_NOT_FOUND_ERROR });
      }
      assert.equal(calls.reviewCreate.length, 0);
      assert.equal(calls.sessionExists.length, 0);
    });
  });
});
