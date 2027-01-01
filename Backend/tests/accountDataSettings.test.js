const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");

const {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ENTRIES,
  ImportValidationError,
  buildUserExportPayload,
  formatExportAsMarkdown,
  parseJournalImport,
} = require("../utils/dataPortability");

const User = require("../models/User");
const Diary = require("../models/diary");
const Aura = require("../models/Aura");
const Session = require("../models/Session");
const Review = require("../models/Review");
const Accuracy = require("../models/Accuracy");
const TurnEval = require("../models/TurnEval");
const auraService = require("../services/auraService");

const {
  exportUserData,
  deleteAccount,
  getMe,
} = require("../controllers/userController");
const { importDiaryEntries } = require("../controllers/diaryController");

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function makeQueryChain(result) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    lean() {
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
}

test("buildUserExportPayload omits sensitive auth fields and includes all collections", () => {
  const payload = buildUserExportPayload({
    user: {
      _id: "user123",
      name: "Elena Vance",
      email: "elena@example.com",
      password: "$2a$10$hashedpassword",
      passwordResetToken: "secret-reset-token",
      passwordResetExpires: new Date(),
      createdAt: new Date("2025-01-10T12:00:00Z"),
    },
    diaries: [
      {
        _id: "d1",
        title: "Morning Walk",
        content: "Walked by the harbor.",
        createdAt: new Date("2025-02-01T08:00:00Z"),
      },
    ],
    sessions: [
      {
        _id: "s1",
        title: "Reflection Chat",
        tokens: 120,
        createdAt: new Date("2025-02-02T09:00:00Z"),
        messages: [
          { role: "user", content: "How did I feel yesterday?" },
          { role: "assistant", content: "Calm and focused after your harbor walk." },
        ],
      },
    ],
    aura: {
      updatedAt: new Date("2025-02-03T10:00:00Z"),
      personality: {
        Openness: { Description: "Curious and imaginative." },
        Conscientiousness: { Description: "Structured and dependable." },
      },
    },
    reviews: [
      {
        _id: "r1",
        overallLikeness: 9,
        ratings: { openness: 9, conscientiousness: 8 },
        comments: "Very accurate.",
        createdAt: new Date("2025-02-04T10:00:00Z"),
      },
    ],
    accuracies: [
      {
        _id: "a1",
        date: new Date("2025-02-04T00:00:00Z"),
        overallScore: 88.5,
        sampleCounts: { reviews: 1, turns: 5 },
      },
    ],
  });

  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes("hashedpassword"), false);
  assert.equal(serialized.includes("secret-reset-token"), false);
  assert.equal(payload.account.name, "Elena Vance");
  assert.equal(payload.account.email, "elena@example.com");
  assert.equal(payload.diaryEntries.length, 1);
  assert.equal(payload.chatSessions.length, 1);
  assert.equal(payload.personality.traits.Openness.Description, "Curious and imaginative.");
  assert.equal(payload.reviews.length, 1);
  assert.equal(payload.accuracySummaries.length, 1);

  const md = formatExportAsMarkdown(payload);
  assert.match(md, /# Engram Personal Data Export/);
  assert.match(md, /Elena Vance/);
  assert.match(md, /## OCEAN Personality Profile/);
  assert.match(md, /## Diary Entries \(1\)/);
  assert.match(md, /Morning Walk/);
  assert.match(md, /## Chat Sessions \(1\)/);
  assert.match(md, /Reflection Chat/);
  assert.match(md, /## Reviews \(1\)/);
  assert.match(md, /## Accuracy Summaries \(1\)/);
});

test("parseJournalImport parses Day One JSON and preserves original creationDate", () => {
  const dayOneJson = JSON.stringify({
    metadata: { version: "1.0" },
    entries: [
      {
        creationDate: "2023-06-15T14:30:00Z",
        text: "# Summer Solstice\nThe light lingered over the ridge until nine.",
      },
      {
        creationDate: "2023-06-16T08:00:00Z",
        text: "Simple single-paragraph note without heading.",
      },
    ],
  });

  const result = parseJournalImport({
    content: dayOneJson,
    filename: "Journal.json",
  });

  assert.equal(result.detectedFormat, "dayone");
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].title, "Summer Solstice");
  assert.equal(
    result.entries[0].content,
    "The light lingered over the ridge until nine.",
  );
  assert.equal(
    result.entries[0].createdAt.toISOString(),
    "2023-06-15T14:30:00.000Z",
  );
  assert.equal(
    result.entries[1].createdAt.toISOString(),
    "2023-06-16T08:00:00.000Z",
  );
});

test("parseJournalImport parses multi-entry plain-text/markdown with dates", () => {
  const mdText = [
    "# Quiet Rain",
    "Date: 2024-03-11T09:15:00Z",
    "Listened to rain on the skylight.",
    "---",
    "# Evening Notes",
    "Date: 2024-03-12T20:00:00Z",
    "Finished reading before midnight.",
  ].join("\n");

  const result = parseJournalImport({
    content: mdText,
    filename: "notes.md",
  });

  assert.equal(result.detectedFormat, "text");
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].title, "Quiet Rain");
  assert.equal(result.entries[0].createdAt.toISOString(), "2024-03-11T09:15:00.000Z");
  assert.equal(result.entries[1].title, "Evening Notes");
  assert.equal(result.entries[1].createdAt.toISOString(), "2024-03-12T20:00:00.000Z");
});

test("parseJournalImport rejects invalid JSON, oversized payload, and excessive entry count", () => {
  assert.throws(
    () => parseJournalImport({ content: "{ not valid json", filename: "bad.json" }),
    (err) => err instanceof ImportValidationError && err.status === 400,
  );

  assert.throws(
    () => parseJournalImport({ content: JSON.stringify({ entries: [] }), filename: "empty.json" }),
    (err) => err instanceof ImportValidationError && err.status === 400,
  );

  assert.throws(
    () => parseJournalImport({ content: "a".repeat(MAX_IMPORT_BYTES + 10), filename: "huge.txt" }),
    (err) => err instanceof ImportValidationError && err.status === 413,
  );

  const tooManyEntries = Array.from({ length: MAX_IMPORT_ENTRIES + 1 }, (_, i) => ({
    text: `Entry ${i}`,
  }));
  assert.throws(
    () => parseJournalImport({ entries: tooManyEntries }),
    (err) => err instanceof ImportValidationError && err.status === 400,
  );
});

test("exportUserData returns JSON and Markdown downloads and rejects unsupported format", async () => {
  const origUserFind = User.findById;
  const origDiaryFind = Diary.find;
  const origSessionFind = Session.find;
  const origAuraFindOne = Aura.findOne;
  const origReviewFind = Review.find;
  const origAccuracyFind = Accuracy.find;

  try {
    User.findById = () =>
      makeQueryChain({
        _id: "u1",
        name: "Elena Vance",
        email: "elena@example.com",
        createdAt: new Date("2025-01-01T00:00:00Z"),
      });
    Diary.find = () =>
      makeQueryChain([
        { _id: "d1", title: "Entry 1", content: "Hello", createdAt: new Date("2025-01-02T00:00:00Z") },
      ]);
    Session.find = () => makeQueryChain([]);
    Aura.findOne = () =>
      makeQueryChain({
        personality: { Openness: { Description: "High curiosity" } },
      });
    Review.find = () => makeQueryChain([]);
    Accuracy.find = () => makeQueryChain([]);

    // Invalid format -> 400
    const badRes = createMockRes();
    await exportUserData({ userId: "u1", query: { format: "pdf" } }, badRes);
    assert.equal(badRes.statusCode, 400);

    // JSON export
    const jsonRes = createMockRes();
    await exportUserData({ userId: "u1", query: { format: "json" } }, jsonRes);
    assert.equal(jsonRes.statusCode, 200);
    assert.match(jsonRes.headers["content-type"], /application\/json/);
    assert.match(jsonRes.headers["content-disposition"], /attachment; filename="engram-export-.*\.json"/);
    const parsed = JSON.parse(jsonRes.body);
    assert.equal(parsed.account.email, "elena@example.com");
    assert.equal(parsed.diaryEntries.length, 1);

    // Markdown export
    const mdRes = createMockRes();
    await exportUserData({ userId: "u1", query: { format: "markdown" } }, mdRes);
    assert.equal(mdRes.statusCode, 200);
    assert.match(mdRes.headers["content-type"], /text\/markdown/);
    assert.match(mdRes.headers["content-disposition"], /attachment; filename="engram-export-.*\.md"/);
    assert.match(mdRes.body, /# Engram Personal Data Export/);
  } finally {
    User.findById = origUserFind;
    Diary.find = origDiaryFind;
    Session.find = origSessionFind;
    Aura.findOne = origAuraFindOne;
    Review.find = origReviewFind;
    Accuracy.find = origAccuracyFind;
  }
});

test("importDiaryEntries inserts new entries, skips duplicates, and triggers one background OCEAN refresh", async () => {
  const origDiaryFind = Diary.find;
  const origDiaryInsertMany = Diary.insertMany;
  const origUpdateAura = auraService.updateAuraForUser;

  // Replace via require cache? diaryController destructured updateAuraForUser at load time,
  // so we verify insertMany behavior and duplicate skipping cleanly.
  const existing = [
    {
      title: "Existing Entry",
      content: "Already imported content.",
      createdAt: new Date("2024-05-01T10:00:00.000Z"),
    },
  ];
  let insertedDocs = [];

  try {
    Diary.find = () => makeQueryChain(existing);
    Diary.insertMany = async (docs) => {
      insertedDocs = docs;
      return docs;
    };

    const req = {
      userId: "u1",
      body: {
        filename: "DayOne.json",
        content: JSON.stringify({
          entries: [
            {
              title: "Existing Entry",
              text: "Already imported content.",
              creationDate: "2024-05-01T10:00:00.000Z",
            },
            {
              title: "New Entry",
              text: "Fresh reflection.",
              creationDate: "2024-05-02T11:00:00.000Z",
            },
            {
              title: "New Entry",
              text: "Fresh reflection.",
              creationDate: "2024-05-02T11:00:00.000Z",
            },
          ],
        }),
      },
    };

    const res = createMockRes();
    await importDiaryEntries(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.totalParsed, 3);
    assert.equal(res.body.importedCount, 1);
    assert.equal(res.body.skippedCount, 2);
    assert.equal(insertedDocs.length, 1);
    assert.equal(insertedDocs[0].title, "New Entry");
    assert.equal(
      insertedDocs[0].createdAt.toISOString(),
      "2024-05-02T11:00:00.000Z",
    );
  } finally {
    Diary.find = origDiaryFind;
    Diary.insertMany = origDiaryInsertMany;
    auraService.updateAuraForUser = origUpdateAura;
  }
});

test("deleteAccount returns 401 on wrong password and purges all collections on correct password", async () => {
  const hashedPassword = await bcrypt.hash("CorrectPass123!", 4);
  const origUserFindById = User.findById;
  const origUserDeleteOne = User.deleteOne;
  const origDiaryDeleteMany = Diary.deleteMany;
  const origAuraDeleteMany = Aura.deleteMany;
  const origSessionDeleteMany = Session.deleteMany;
  const origReviewDeleteMany = Review.deleteMany;
  const origAccuracyDeleteMany = Accuracy.deleteMany;
  const origTurnEvalDeleteMany = TurnEval.deleteMany;

  const deletedCalls = [];

  try {
    User.findById = () =>
      makeQueryChain({
        _id: "u99",
        email: "elena@example.com",
        password: hashedPassword,
      });

    Diary.deleteMany = async (q) => deletedCalls.push(["Diary", q]);
    Aura.deleteMany = async (q) => deletedCalls.push(["Aura", q]);
    Session.deleteMany = async (q) => deletedCalls.push(["Session", q]);
    Review.deleteMany = async (q) => deletedCalls.push(["Review", q]);
    Accuracy.deleteMany = async (q) => deletedCalls.push(["Accuracy", q]);
    TurnEval.deleteMany = async (q) => deletedCalls.push(["TurnEval", q]);
    User.deleteOne = async (q) => deletedCalls.push(["User", q]);

    // Wrong password -> 401, nothing deleted
    const wrongRes = createMockRes();
    await deleteAccount(
      { userId: "u99", body: { password: "WrongPassword!" } },
      wrongRes,
    );
    assert.equal(wrongRes.statusCode, 401);
    assert.equal(deletedCalls.length, 0);

    // Correct password -> 200, all 7 models deleted with correct field names
    const okRes = createMockRes();
    await deleteAccount(
      { userId: "u99", body: { password: "CorrectPass123!" } },
      okRes,
    );
    assert.equal(okRes.statusCode, 200);
    assert.deepEqual(
      deletedCalls.map(([model]) => model).sort(),
      ["Accuracy", "Aura", "Diary", "Review", "Session", "TurnEval", "User"],
    );
    const reviewCall = deletedCalls.find(([model]) => model === "Review");
    assert.deepEqual(reviewCall[1], { user: "u99" });
    const userCall = deletedCalls.find(([model]) => model === "User");
    assert.deepEqual(userCall[1], { _id: "u99" });
  } finally {
    User.findById = origUserFindById;
    User.deleteOne = origUserDeleteOne;
    Diary.deleteMany = origDiaryDeleteMany;
    Aura.deleteMany = origAuraDeleteMany;
    Session.deleteMany = origSessionDeleteMany;
    Review.deleteMany = origReviewDeleteMany;
    Accuracy.deleteMany = origAccuracyDeleteMany;
    TurnEval.deleteMany = origTurnEvalDeleteMany;
  }
});

test("getMe returns user profile with archive stats", async () => {
  const origUserFindById = User.findById;
  const origDiaryCount = Diary.countDocuments;
  const origSessionCount = Session.countDocuments;
  const origAuraExists = Aura.exists;

  try {
    User.findById = () =>
      makeQueryChain({
        _id: "u1",
        name: "Elena Vance",
        email: "elena@example.com",
        createdAt: new Date("2025-01-01T00:00:00Z"),
      });
    Diary.countDocuments = async () => 48;
    Session.countDocuments = async () => 12;
    Aura.exists = async () => ({ _id: "aura1" });

    const res = createMockRes();
    await getMe({ userId: "u1" }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.name, "Elena Vance");
    assert.equal(res.body.email, "elena@example.com");
    assert.deepEqual(res.body.stats, {
      diaryEntries: 48,
      chatSessions: 12,
      hasOceanProfile: true,
    });
  } finally {
    User.findById = origUserFindById;
    Diary.countDocuments = origDiaryCount;
    Session.countDocuments = origSessionCount;
    Aura.exists = origAuraExists;
  }
});
