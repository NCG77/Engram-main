const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const diaryModulePath = require.resolve("../models/diary");
const memoryServicePath = require.resolve("../services/memoryService");

let mockCorpus = [];
let recordedCalls = [];

const mockDiaryModel = {
  find(filter) {
    const call = {
      filter,
      sort: null,
      select: null,
      limit: null,
      lean: false,
    };
    recordedCalls.push(call);

    const queryChain = {
      sort(arg) {
        call.sort = arg;
        return queryChain;
      },
      select(arg) {
        call.select = arg;
        return queryChain;
      },
      limit(arg) {
        call.limit = arg;
        return queryChain;
      },
      async lean() {
        call.lean = true;
        let results = [...mockCorpus];
        if (call.sort && call.sort.createdAt === -1) {
          results.sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
          );
        }
        if (call.limit != null) {
          results = results.slice(0, call.limit);
        }
        return results;
      },
    };
    return queryChain;
  },
};

// Stub Diary model before loading memoryService so tests do not require MongoDB or mongoose
require.cache[diaryModulePath] = {
  id: diaryModulePath,
  filename: diaryModulePath,
  loaded: true,
  exports: mockDiaryModel,
};

delete require.cache[memoryServicePath];
const {
  retrieveMemories,
  tokenize,
  recencyScore,
  DEFAULT_CANDIDATE_WINDOW,
} = require("../services/memoryService");
const { evaluateTurn } = require("../services/personaEval");

function baselineRetrieve(diaries, query, limit, now) {
  const termFrequency = (tokens) => {
    const counts = new Map();
    for (const token of tokens) {
      counts.set(token, (counts.get(token) || 0) + 1);
    }
    const length = tokens.length || 1;
    const tf = new Map();
    for (const [token, count] of counts) {
      tf.set(token, count / length);
    }
    return tf;
  };
  const cosineSimilarity = (tfA, tfB) => {
    let dot = 0;
    let normA = 0;
    let normB = 0;
    for (const [token, value] of tfA) {
      normA += value * value;
      if (tfB.has(token)) {
        dot += value * tfB.get(token);
      }
    }
    for (const value of tfB.values()) {
      normB += value * value;
    }
    if (!normA || !normB) return 0;
    return dot / (Math.sqrt(normA) * Math.sqrt(normB));
  };
  const snippet = (text) => {
    const cleaned = String(text || "").replace(/\s+/g, " ").trim();
    if (cleaned.length <= 420) return cleaned;
    return `${cleaned.slice(0, 420).trim()}…`;
  };

  const queryTf = termFrequency(tokenize(query));
  const ranked = diaries.map((entry) => {
    const entryTf = termFrequency(tokenize(`${entry.title} ${entry.content}`));
    const relevance = cosineSimilarity(queryTf, entryTf);
    const recency = recencyScore(entry.createdAt, now);
    const hasQuery = tokenize(query).length > 0;
    const score = hasQuery ? 0.7 * relevance + 0.3 * recency : recency;
    return {
      id: String(entry._id),
      title: entry.title || "Untitled",
      date: entry.createdAt,
      text: snippet(entry.content),
      score,
      relevance,
      recency,
    };
  });
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}

function makeEntries(count, baseNow = Date.UTC(2026, 5, 1, 12, 0, 0)) {
  const topics = [
    ["mountain", "hiking", "trail", "sunrise"],
    ["coffee", "espresso", "morning", "journal"],
    ["guitar", "acoustic", "melody", "practice"],
    ["pasta", "garlic", "basil", "dinner"],
    ["project", "backend", "latency", "benchmark"],
  ];

  return Array.from({ length: count }, (_, i) => {
    const words = topics[i % topics.length];
    return {
      _id: `entry_${String(i).padStart(4, "0")}`,
      title: `Entry ${i} ${words[0]}`,
      content: `Reflected on ${words.join(" ")} today. ${"Detailed notes about the afternoon. ".repeat(16)}`,
      createdAt: new Date(baseNow - i * 3600 * 1000 * 12),
    };
  });
}

describe("memoryService", () => {
  const originalEnvWindow = process.env.MEMORY_CANDIDATE_WINDOW;
  const originalDateNow = Date.now;

  beforeEach(() => {
    mockCorpus = [];
    recordedCalls = [];
    delete process.env.MEMORY_CANDIDATE_WINDOW;
    Date.now = originalDateNow;
  });

  afterEach(() => {
    if (originalEnvWindow === undefined) {
      delete process.env.MEMORY_CANDIDATE_WINDOW;
    } else {
      process.env.MEMORY_CANDIDATE_WINDOW = originalEnvWindow;
    }
    Date.now = originalDateNow;
  });

  it("passes projection, sort, default candidate window limit, and lean for normal queries", async () => {
    mockCorpus = makeEntries(350);

    const results = await retrieveMemories("user_1", "mountain hiking trail");

    assert.equal(recordedCalls.length, 1);
    assert.deepEqual(recordedCalls[0], {
      filter: { userId: "user_1" },
      sort: { createdAt: -1 },
      select: "_id title content createdAt",
      limit: DEFAULT_CANDIDATE_WINDOW,
      lean: true,
    });
    assert.equal(results.length, 4);
  });

  it("supports configuring the candidate window via options or MEMORY_CANDIDATE_WINDOW", async () => {
    mockCorpus = makeEntries(100);

    await retrieveMemories("user_1", "guitar melody", 4, {
      candidateWindow: 50,
    });
    assert.equal(recordedCalls[0].limit, 50);

    process.env.MEMORY_CANDIDATE_WINDOW = "75";
    await retrieveMemories("user_1", "guitar melody", 4);
    assert.equal(recordedCalls[1].limit, 75);
  });

  it("requests at most limit documents and skips scoring for stopword-only or empty queries", async () => {
    const fixedNow = Date.UTC(2026, 5, 1, 12, 0, 0);
    Date.now = () => fixedNow;

    let contentReads = 0;
    mockCorpus = makeEntries(50, fixedNow).map((entry) => ({
      _id: entry._id,
      title: entry.title,
      createdAt: entry.createdAt,
      get content() {
        contentReads++;
        return entry.content;
      },
    }));

    const results = await retrieveMemories(
      "user_1",
      "the and or is was to for in on",
      4,
    );

    assert.equal(recordedCalls.length, 1);
    assert.equal(recordedCalls[0].select, "_id title content createdAt");
    assert.equal(recordedCalls[0].limit, 4);
    assert.equal(results.length, 4);
    // Only the 4 returned entries should have their content read (once each, for snippet formatting)
    assert.equal(contentReads, 4);

    for (const memory of results) {
      assert.equal(memory.relevance, 0);
      assert.equal(memory.score, memory.recency);
    }

    // Empty query also uses the stopword-only fast path
    const emptyResults = await retrieveMemories("user_1", "   ", 3);
    assert.equal(recordedCalls[1].limit, 3);
    assert.equal(emptyResults.length, 3);
  });

  it("tokenizes the query only once per retrieveMemories call (hoisted outside candidate loop)", async () => {
    mockCorpus = makeEntries(40);
    let queryStringifications = 0;
    const trackedQuery = {
      toString() {
        queryStringifications++;
        return "mountain hiking sunrise";
      },
    };

    const results = await retrieveMemories("user_1", trackedQuery, 4);

    assert.equal(results.length, 4);
    assert.equal(
      queryStringifications,
      1,
      "query must be tokenized exactly once before scoring candidates",
    );
  });

  it("formats snippets only for the final returned limit entries", async () => {
    const fixedNow = Date.UTC(2026, 5, 1, 12, 0, 0);
    Date.now = () => fixedNow;

    const readCounts = new Map();
    mockCorpus = makeEntries(25, fixedNow).map((entry) => {
      readCounts.set(entry._id, 0);
      return {
        _id: entry._id,
        title: entry.title,
        createdAt: entry.createdAt,
        get content() {
          readCounts.set(entry._id, readCounts.get(entry._id) + 1);
          return entry.content;
        },
      };
    });

    const results = await retrieveMemories(
      "user_1",
      "mountain hiking sunrise",
      4,
    );
    const returnedIds = new Set(results.map((m) => m.id));

    for (const [id, count] of readCounts) {
      if (returnedIds.has(id)) {
        // Read once for tokenization during scoring, once for snippet formatting
        assert.equal(count, 2, `returned entry ${id} should be read twice`);
      } else {
        // Read once for tokenization during scoring, never for snippet formatting
        assert.equal(
          count,
          1,
          `non-returned entry ${id} should not be formatted with snippet()`,
        );
      }
    }
  });

  it("matches baseline scores, IDs, ordering, and output shape within the candidate window", async () => {
    const fixedNow = Date.UTC(2026, 5, 1, 12, 0, 0);
    Date.now = () => fixedNow;

    // Include duplicate timestamps and identical content to verify stable tie-breaking
    const corpus = makeEntries(120, fixedNow);
    corpus[5].createdAt = corpus[4].createdAt;
    corpus[5].title = corpus[4].title;
    corpus[5].content = corpus[4].content;
    corpus[10].title = "";
    mockCorpus = corpus;

    for (const query of [
      "mountain hiking trail sunrise",
      "coffee morning",
      "nonexistenttermxyz",
      "the and or is",
    ]) {
      const expected = baselineRetrieve(corpus, query, 4, fixedNow);
      const actual = await retrieveMemories("user_1", query, 4);

      assert.equal(actual.length, expected.length);
      for (let i = 0; i < expected.length; i++) {
        assert.equal(actual[i].id, expected[i].id);
        assert.equal(actual[i].title, expected[i].title);
        assert.deepEqual(actual[i].date, expected[i].date);
        assert.equal(actual[i].text, expected[i].text);
        assert.ok(
          Math.abs(actual[i].score - expected[i].score) < 1e-12,
          `score mismatch for query "${query}" at index ${i}`,
        );
        assert.ok(
          Math.abs(actual[i].relevance - expected[i].relevance) < 1e-12,
          `relevance mismatch for query "${query}" at index ${i}`,
        );
        assert.ok(
          Math.abs(actual[i].recency - expected[i].recency) < 1e-12,
          `recency mismatch for query "${query}" at index ${i}`,
        );
      }
    }
  });

  it("preserves tokenize behavior and downstream personaEval compatibility", async () => {
    assert.deepEqual(tokenize("The quick brown fox, isn't it?"), [
      "quick",
      "brown",
      "fox",
      "isn't",
    ]);

    mockCorpus = makeEntries(10);
    const memories = await retrieveMemories("user_1", "mountain hiking trail");
    const evalResult = evaluateTurn(
      "Back when I went hiking on that mountain trail at sunrise, it felt peaceful.",
      memories,
    );

    assert.equal(evalResult.memoriesUsed, 4);
    assert.ok(evalResult.memoryGrounding > 0);
    assert.equal(evalResult.inCharacter, 100);
  });

  it("returns empty array when limit <= 0 or no diaries exist", async () => {
    mockCorpus = makeEntries(5);
    assert.deepEqual(await retrieveMemories("user_1", "mountain", 0), []);
    assert.equal(recordedCalls.length, 0);

    mockCorpus = [];
    assert.deepEqual(await retrieveMemories("user_1", "mountain", 4), []);
    assert.equal(recordedCalls.length, 1);
  });
});
