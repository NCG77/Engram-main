const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Diary = require("../models/diary");
const Aura = require("../models/Aura");
const extractor = require("../TextExtraction/Extractor");
const auraService = require("../services/auraService");
const { getAura, updateAura } = require("../controllers/auracontroller");
const { createDiaryEntry } = require("../controllers/diaryController");

const {
  updateAuraForUser,
  selectDiaryBatch,
  FALLBACK_PERSONALITY,
  MAX_ENTRIES_PER_UPDATE,
  MAX_CHARS_PER_UPDATE,
} = auraService;

function makePersonality(suffix) {
  return {
    Openness: { Description: `Curious and imaginative (${suffix}).` },
    Conscientiousness: { Description: `Disciplined and methodical (${suffix}).` },
    Extraversion: { Description: `Enjoys small deep conversations (${suffix}).` },
    Agreeableness: { Description: `Warm and empathetic (${suffix}).` },
    Neuroticism: { Description: `Reflective under stress (${suffix}).` },
    Relations: { Description: `Close to family and two friends (${suffix}).` },
    Other: { Description: `Loves late-night journaling (${suffix}).` },
    Style: { Description: `Short candid first-person notes (${suffix}).` },
  };
}

function makeDiaries(userId, count, contentLength = 250) {
  const baseTime = new Date("2026-01-01T00:00:00.000Z").getTime();
  const entries = [];
  for (let i = 1; i <= count; i++) {
    const prefix = `Entry #${i}: `;
    const filler = "x".repeat(Math.max(0, contentLength - prefix.length));
    entries.push({
      _id: new mongoose.Types.ObjectId(),
      userId,
      title: `Day ${i}`,
      content: prefix + filler,
      createdAt: new Date(baseTime + i * 60_000),
    });
  }
  return entries;
}

function createInMemoryStore(initialDiaries = [], initialAura = null) {
  const diaries = [...initialDiaries];
  let auraDoc = initialAura ? { ...initialAura } : null;
  const queryLog = [];

  const origDiaryFind = Diary.find;
  const origDiaryCreate = Diary.create;
  const origAuraFindOne = Aura.findOne;
  const origAuraFindOneAndUpdate = Aura.findOneAndUpdate;

  Diary.find = (filter) => {
    const record = {
      filter: { ...filter },
      sortSpec: null,
      limitVal: null,
      selectSpec: null,
      usedLean: false,
    };
    queryLog.push(record);

    const chain = {
      sort(spec) {
        record.sortSpec = spec;
        return chain;
      },
      limit(n) {
        record.limitVal = n;
        return chain;
      },
      select(fields) {
        record.selectSpec = fields;
        return chain;
      },
      lean() {
        record.usedLean = true;
        return chain;
      },
      then(resolve, reject) {
        try {
          let results = diaries.filter(
            (d) => String(d.userId) === String(filter.userId),
          );
          if (filter.createdAt && filter.createdAt.$gt) {
            const gtTime = new Date(filter.createdAt.$gt).getTime();
            results = results.filter(
              (d) => new Date(d.createdAt).getTime() > gtTime,
            );
          }
          if (record.sortSpec && record.sortSpec.createdAt) {
            const dir = record.sortSpec.createdAt;
            results.sort(
              (a, b) =>
                dir *
                (new Date(a.createdAt).getTime() -
                  new Date(b.createdAt).getTime()),
            );
          }
          if (typeof record.limitVal === "number") {
            results = results.slice(0, record.limitVal);
          }
          if (record.selectSpec) {
            const keys = String(record.selectSpec).split(/\s+/).filter(Boolean);
            results = results.map((entry) => {
              const projected = {};
              for (const k of keys) {
                projected[k] = entry[k];
              }
              return projected;
            });
          }
          resolve(results);
        } catch (err) {
          reject(err);
        }
      },
    };
    return chain;
  };

  Diary.create = async (doc) => {
    const created = {
      _id: new mongoose.Types.ObjectId(),
      ...doc,
      createdAt: doc.createdAt || new Date(),
    };
    diaries.push(created);
    return created;
  };

  Aura.findOne = async ({ userId }) => {
    if (auraDoc && String(auraDoc.userId) === String(userId)) {
      return auraDoc;
    }
    return null;
  };

  Aura.findOneAndUpdate = async ({ userId }, update) => {
    auraDoc = {
      ...(auraDoc || { _id: new mongoose.Types.ObjectId(), userId }),
      ...update,
    };
    return auraDoc;
  };

  return {
    diaries,
    queryLog,
    getAuraDoc: () => auraDoc,
    restore() {
      Diary.find = origDiaryFind;
      Diary.create = origDiaryCreate;
      Aura.findOne = origAuraFindOne;
      Aura.findOneAndUpdate = origAuraFindOneAndUpdate;
    },
  };
}

const cleanups = [];

afterEach(() => {
  while (cleanups.length) {
    cleanups.pop()();
  }
});

describe("selectDiaryBatch", () => {
  it("caps batch to character budget and sorts chronologically", () => {
    const userId = new mongoose.Types.ObjectId();
    // Newest-first input (as returned by createdAt: -1)
    const newestFirst = [
      { content: "c".repeat(400), createdAt: new Date("2026-01-03T00:00:00Z") },
      { content: "b".repeat(400), createdAt: new Date("2026-01-02T00:00:00Z") },
      { content: "a".repeat(400), createdAt: new Date("2026-01-01T00:00:00Z") },
    ];

    const batch = selectDiaryBatch(newestFirst, 850);
    assert.equal(batch.length, 2);
    assert.equal(batch[0].content, "b".repeat(400));
    assert.equal(batch[1].content, "c".repeat(400));
  });

  it("truncates a single oversized newest entry to the character budget", () => {
    const newestFirst = [
      { content: "z".repeat(2000), createdAt: new Date("2026-01-05T00:00:00Z") },
    ];
    const batch = selectDiaryBatch(newestFirst, 500);
    assert.equal(batch.length, 1);
    assert.equal(batch[0].content.length, 500);
  });
});

describe("updateAuraForUser", () => {
  it("50th diary entry queries only entries newer than lastAnalyzedDiaryAt and sends only the new entry", async () => {
    const userId = new mongoose.Types.ObjectId();
    const entries = makeDiaries(userId, 50, 200);
    const entry49At = entries[48].createdAt;
    const entry50At = entries[49].createdAt;

    const store = createInMemoryStore(entries, {
      userId,
      personality: makePersonality("v49"),
      lastAnalyzedDiaryAt: entry49At,
    });
    cleanups.push(() => store.restore());

    const calls = [];
    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async (payload) => {
      calls.push(payload);
      return {
        Openness: { Description: "Explores bold new creative ideas (v50)." },
      };
    };
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const updated = await updateAuraForUser(userId);

    assert.equal(store.queryLog.length, 1);
    const q = store.queryLog[0];
    assert.deepEqual(q.filter, { userId, createdAt: { $gt: entry49At } });
    assert.deepEqual(q.sortSpec, { createdAt: -1 });
    assert.equal(q.limitVal, MAX_ENTRIES_PER_UPDATE);
    assert.equal(q.selectSpec, "content createdAt");
    assert.equal(q.usedLean, true);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].length, 1);
    assert.match(calls[0][0].text, /^Entry #50:/);

    assert.equal(
      updated.personality.Openness.Description,
      "Explores bold new creative ideas (v50).",
    );
    assert.equal(
      updated.personality.Conscientiousness.Description,
      "Disciplined and methodical (v49).",
    );
    assert.equal(
      new Date(updated.lastAnalyzedDiaryAt).getTime(),
      entry50At.getTime(),
    );
  });

  it("calling updateAuraForUser twice after one save performs zero Groq requests on the second call", async () => {
    const userId = new mongoose.Types.ObjectId();
    const entries = makeDiaries(userId, 1, 150);

    const store = createInMemoryStore(entries, null);
    cleanups.push(() => store.restore());

    let groqCalls = 0;
    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async () => {
      groqCalls += 1;
      return makePersonality("v1");
    };
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const first = await updateAuraForUser(userId);
    assert.equal(groqCalls, 1);
    assert.equal(
      new Date(first.lastAnalyzedDiaryAt).getTime(),
      entries[0].createdAt.getTime(),
    );

    const second = await updateAuraForUser(userId);
    assert.equal(groqCalls, 1, "Second call must not invoke Groq");
    assert.deepEqual(second.personality, first.personality);
  });

  it("200-entry history benchmark confirms constant prompt size and bounded queries vs full-history baseline", async () => {
    const userId = new mongoose.Types.ObjectId();
    const entries200 = makeDiaries(userId, 200, 400);
    const fullHistoryChars = entries200.reduce(
      (sum, e) => sum + e.content.length,
      0,
    );

    // 1. Legacy Aura document without lastAnalyzedDiaryAt -> bounded recent slice
    const storeLegacy = createInMemoryStore(entries200, {
      userId,
      personality: makePersonality("legacy"),
    });
    cleanups.push(() => storeLegacy.restore());

    const capturedPayloads = [];
    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async (payload) => {
      capturedPayloads.push(payload);
      return makePersonality("updated");
    };
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const afterLegacy = await updateAuraForUser(userId);
    assert.equal(capturedPayloads.length, 1);
    assert.ok(capturedPayloads[0].length <= MAX_ENTRIES_PER_UPDATE);
    const legacyPromptChars = capturedPayloads[0].reduce(
      (sum, item) => sum + item.text.length,
      0,
    );
    assert.ok(legacyPromptChars <= MAX_CHARS_PER_UPDATE);
    assert.ok(
      legacyPromptChars < fullHistoryChars / 5,
      `Expected bounded slice (${legacyPromptChars}) to be far smaller than full history (${fullHistoryChars})`,
    );
    assert.equal(
      new Date(afterLegacy.lastAnalyzedDiaryAt).getTime(),
      entries200[199].createdAt.getTime(),
    );

    // 2. Append 201st entry -> incremental update sends only 1 entry (400 chars)
    const entry201 = {
      _id: new mongoose.Types.ObjectId(),
      userId,
      title: "Day 201",
      content: "Entry #201: " + "y".repeat(388),
      createdAt: new Date(entries200[199].createdAt.getTime() + 60_000),
    };
    storeLegacy.diaries.push(entry201);

    await updateAuraForUser(userId);
    assert.equal(capturedPayloads.length, 2);
    assert.equal(capturedPayloads[1].length, 1);
    const incrementalPromptChars = capturedPayloads[1][0].text.length;
    assert.equal(incrementalPromptChars, 400);
    assert.equal(storeLegacy.queryLog.length, 2);
  });

  it("preserves FALLBACK_PERSONALITY when Groq fails for a new user", async () => {
    const userId = new mongoose.Types.ObjectId();
    const entries = makeDiaries(userId, 1, 100);
    const store = createInMemoryStore(entries, null);
    cleanups.push(() => store.restore());

    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async () => {
      throw new Error("Groq 503 unavailable");
    };
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const result = await updateAuraForUser(userId);
    assert.deepEqual(result.personality, FALLBACK_PERSONALITY);
    assert.equal(result.lastAnalyzedDiaryAt, undefined);
  });

  it("returns previous Aura without advancing cursor when Groq fails for an existing user", async () => {
    const userId = new mongoose.Types.ObjectId();
    const entries = makeDiaries(userId, 2, 100);
    const initialCursor = entries[0].createdAt;
    const prev = {
      userId,
      personality: makePersonality("existing"),
      lastAnalyzedDiaryAt: initialCursor,
    };
    const store = createInMemoryStore(entries, prev);
    cleanups.push(() => store.restore());

    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async () => {
      throw new Error("Groq timeout");
    };
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const result = await updateAuraForUser(userId);
    assert.deepEqual(result.personality, prev.personality);
    assert.equal(
      new Date(result.lastAnalyzedDiaryAt).getTime(),
      initialCursor.getTime(),
    );
  });
});

describe("Schema and API contract compatibility", () => {
  it("Aura Mongoose schema accepts 8 personality keys and optional lastAnalyzedDiaryAt", () => {
    const userId = new mongoose.Types.ObjectId();
    const withCursor = new Aura({
      userId,
      personality: makePersonality("schema"),
      lastAnalyzedDiaryAt: new Date("2026-02-01T12:00:00Z"),
    });
    assert.equal(withCursor.validateSync(), undefined);
    assert.ok(withCursor.lastAnalyzedDiaryAt instanceof Date);

    const legacyWithoutCursor = new Aura({
      userId,
      personality: makePersonality("legacy"),
    });
    assert.equal(legacyWithoutCursor.validateSync(), undefined);
    assert.equal(legacyWithoutCursor.lastAnalyzedDiaryAt, null);
  });

  it("GET /api/aura, POST /api/aura/update, and POST /api/diary/create preserve response contracts", async () => {
    const userId = new mongoose.Types.ObjectId();
    const store = createInMemoryStore([], null);
    cleanups.push(() => store.restore());

    const origExtract = extractor.extractPersonalityFromEntries;
    extractor.extractPersonalityFromEntries = async () =>
      makePersonality("contract");
    cleanups.push(() => {
      extractor.extractPersonalityFromEntries = origExtract;
    });

    const makeRes = () => {
      const out = { statusCode: 200, body: null };
      const res = {
        status(code) {
          out.statusCode = code;
          return res;
        },
        json(payload) {
          out.body = payload;
          return res;
        },
      };
      return { res, out };
    };

    // 1. POST /api/diary/create returns { diaryEntry } with 201 immediately
    const createRes = makeRes();
    await createDiaryEntry(
      { userId, body: { title: "First", content: "Hello journal!" } },
      createRes.res,
    );
    assert.equal(createRes.out.statusCode, 201);
    assert.equal(createRes.out.body.diaryEntry.title, "First");
    assert.equal(createRes.out.body.diaryEntry.content, "Hello journal!");

    // 2. POST /api/aura/update returns 200 with auraDoc
    const updateRes = makeRes();
    await updateAura({ userId }, updateRes.res);
    assert.equal(updateRes.out.statusCode, 200);
    assert.ok(updateRes.out.body.personality.Openness.Description);
    assert.ok(updateRes.out.body.lastAnalyzedDiaryAt);

    // 3. GET /api/aura returns the same auraDoc with all 8 personality keys
    const getRes = makeRes();
    await getAura({ userId }, getRes.res);
    assert.equal(getRes.out.statusCode, 200);
    for (const key of extractor.PERSONALITY_KEYS) {
      assert.equal(typeof getRes.out.body.personality[key].Description, "string");
    }
  });
});
