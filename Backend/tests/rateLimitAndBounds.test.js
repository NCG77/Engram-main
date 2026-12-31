const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const request = require("supertest");

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-for-rate-limit-and-bounds";

const Diary = require("../models/diary");
const Session = require("../models/Session");
const Review = require("../models/Review");
const Aura = require("../models/Aura");
const TurnEval = require("../models/TurnEval");
const Accuracy = require("../models/Accuracy");
const groqClient = require("../utils/Client");
const {
  updateAuraForUser,
  MAX_AURA_DIARY_ENTRIES,
} = require("../services/auraService");
const {
  extractPersonalityFromEntries,
  buildBoundedPromptText,
  MAX_EXTRACTION_CHARS,
  MAX_EXTRACTION_ENTRIES,
} = require("../TextExtraction/Extractor");
const {
  retrieveMemories,
  MAX_MEMORY_DIARY_ENTRIES,
} = require("../services/memoryService");
const {
  recomputeAccuracy,
  MAX_REVIEWS_FOR_ACCURACY,
} = require("../controllers/accuracyservice");

const app = require("../index");

function makeToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: "1h" });
}

function makeQueryMock(result, spy = {}) {
  const query = {
    sort(arg) {
      spy.sort = arg;
      return query;
    },
    skip(arg) {
      spy.skip = arg;
      return query;
    },
    limit(arg) {
      spy.limit = arg;
      return query;
    },
    lean() {
      spy.lean = true;
      return Promise.resolve(result);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return query;
}

function assertRateLimitHeaders(res) {
  assert.ok(
    res.headers["ratelimit-limit"] !== undefined,
    "Expected RateLimit-Limit header to be present",
  );
  assert.ok(
    res.headers["ratelimit-remaining"] !== undefined,
    "Expected RateLimit-Remaining header to be present",
  );
  assert.ok(
    res.headers["ratelimit-reset"] !== undefined,
    "Expected RateLimit-Reset header to be present",
  );
}

test("Mongoose schemas enforce maxlength and array size bounds", () => {
  const userId = "507f1f77bcf86cd799439011";

  const longDiary = new Diary({
    userId,
    title: "a".repeat(201),
    content: "b".repeat(10001),
  });
  const diaryErr = longDiary.validateSync();
  assert.ok(diaryErr?.errors?.title);
  assert.ok(diaryErr?.errors?.content);

  const longSession = new Session({
    userId,
    title: "t".repeat(201),
    messages: Array.from({ length: 101 }, () => ({
      role: "user",
      content: "hi",
    })),
  });
  const sessionErr = longSession.validateSync();
  assert.ok(sessionErr?.errors?.title);
  assert.ok(sessionErr?.errors?.messages);

  const longMessageSession = new Session({
    userId,
    title: "ok",
    messages: [{ role: "user", content: "x".repeat(4001) }],
  });
  const longMsgErr = longMessageSession.validateSync();
  assert.ok(longMsgErr?.errors?.["messages.0.content"]);

  const longReview = new Review({
    user: userId,
    overallLikeness: 8,
    thoughtsFeedback: "f".repeat(2001),
    comments: "c".repeat(2001),
  });
  const reviewErr = longReview.validateSync();
  assert.ok(reviewErr?.errors?.thoughtsFeedback);
  assert.ok(reviewErr?.errors?.comments);
});

test("Payload validation rejects oversized diary, session, and review payloads with HTTP 400 before DB writes", async (t) => {
  const token = makeToken("507f1f77bcf86cd799439012");
  const ip = "10.0.1.1";

  let diaryCreateCalled = false;
  let sessionCreateCalled = false;
  let sessionUpdateCalled = false;
  let reviewCreateCalled = false;

  t.mock.method(Diary, "create", async () => {
    diaryCreateCalled = true;
    return {};
  });
  t.mock.method(Session, "create", async () => {
    sessionCreateCalled = true;
    return {};
  });
  t.mock.method(Session, "findOneAndUpdate", async () => {
    sessionUpdateCalled = true;
    return {};
  });
  t.mock.method(Review, "create", async () => {
    reviewCreateCalled = true;
    return {};
  });

  // Oversized diary title (>200)
  const r1 = await request(app)
    .post("/api/diary/create")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "a".repeat(201), content: "Valid content" });
  assert.equal(r1.status, 400);
  assert.match(r1.body.error, /200/);
  assertRateLimitHeaders(r1);

  // Oversized diary content (>10000)
  const r2 = await request(app)
    .post("/api/diary/create")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "Valid", content: "b".repeat(10001) });
  assert.equal(r2.status, 400);
  assert.match(r2.body.error, /10000/);

  // Oversized session title (>200) on POST
  const r3 = await request(app)
    .post("/api/sessions")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "t".repeat(201), messages: [] });
  assert.equal(r3.status, 400);
  assert.match(r3.body.error, /200/);

  // Oversized session messages array (>100) on POST
  const tooManyMessages = Array.from({ length: 101 }, () => ({
    role: "user",
    content: "hello",
  }));
  const r4 = await request(app)
    .post("/api/sessions")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "Chat", messages: tooManyMessages });
  assert.equal(r4.status, 400);
  assert.match(r4.body.error, /100/);

  // Oversized session message content (>4000) on PUT
  const r5 = await request(app)
    .put("/api/sessions/507f1f77bcf86cd799439099")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({
      messages: [{ role: "user", content: "m".repeat(4001) }],
    });
  assert.equal(r5.status, 400);
  assert.match(r5.body.error, /4000/);

  // Oversized review thoughtsFeedback (>2000)
  const r6 = await request(app)
    .post("/api/reviews")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ overallLikeness: 8, thoughtsFeedback: "f".repeat(2001) });
  assert.equal(r6.status, 400);
  assert.match(r6.body.error, /thoughtsFeedback/);

  // Oversized review comments (>2000)
  const r7 = await request(app)
    .post("/api/reviews")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`)
    .send({ overallLikeness: 8, comments: "c".repeat(2001) });
  assert.equal(r7.status, 400);
  assert.match(r7.body.error, /comments/);

  assert.equal(diaryCreateCalled, false);
  assert.equal(sessionCreateCalled, false);
  assert.equal(sessionUpdateCalled, false);
  assert.equal(reviewCreateCalled, false);
});

test("Express JSON body parser rejects payloads over 100kb with HTTP 413", async () => {
  const token = makeToken("507f1f77bcf86cd799439013");
  const res = await request(app)
    .post("/api/diary/create")
    .set("X-Forwarded-For", "10.0.1.2")
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "Big", content: "x".repeat(120 * 1024) });

  assert.equal(res.status, 413);
  assert.equal(res.body.error, "Request payload too large");
});

test("GET /api/diary and GET /api/sessions enforce bounded pagination (max limit 50)", async (t) => {
  const token = makeToken("507f1f77bcf86cd799439014");
  const ip = "10.0.1.3";

  const diarySpy = {};
  t.mock.method(Diary, "find", () =>
    makeQueryMock([{ _id: "d1", title: "Day 1", content: "Hello" }], diarySpy),
  );

  const diaryRes = await request(app)
    .get("/api/diary?page=2&limit=999")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`);

  assert.equal(diaryRes.status, 200);
  assert.ok(Array.isArray(diaryRes.body));
  assert.equal(diarySpy.limit, 50);
  assert.equal(diarySpy.skip, 50);
  assert.equal(diaryRes.headers["x-page"], "2");
  assert.equal(diaryRes.headers["x-limit"], "50");
  assertRateLimitHeaders(diaryRes);

  const sessionSpy = {};
  t.mock.method(Session, "find", () =>
    makeQueryMock([{ _id: "s1", title: "Chat 1", messages: [] }], sessionSpy),
  );

  const sessionRes = await request(app)
    .get("/api/sessions?page=3&limit=200")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`);

  assert.equal(sessionRes.status, 200);
  assert.ok(Array.isArray(sessionRes.body.sessions));
  assert.equal(sessionRes.body.page, 3);
  assert.equal(sessionRes.body.limit, 50);
  assert.equal(sessionSpy.limit, 50);
  assert.equal(sessionSpy.skip, 100);
  assertRateLimitHeaders(sessionRes);
});

test("expensiveApiLimiter enforces 429 on /api/diary/create per userId even when IP rotates, without colliding across users", async (t) => {
  const userA = makeToken("507f1f77bcf86cd799439021");
  const userB = makeToken("507f1f77bcf86cd799439022");
  const sharedIp = "10.0.2.10";

  t.mock.method(Diary, "create", async (doc) => ({ _id: "d1", ...doc }));
  t.mock.method(Diary, "find", () => makeQueryMock([]));

  // 30 requests from userA succeed
  for (let i = 0; i < 30; i += 1) {
    const res = await request(app)
      .post("/api/diary/create")
      .set("X-Forwarded-For", sharedIp)
      .set("Authorization", `Bearer ${userA}`)
      .send({ title: `Entry ${i}`, content: "Valid diary content" });
    assert.equal(res.status, 201);
    assertRateLimitHeaders(res);
  }

  // 31st request from userA with a DIFFERENT IP still hits 429 (cannot bypass by rotating IP)
  const blocked = await request(app)
    .post("/api/diary/create")
    .set("X-Forwarded-For", "10.0.2.99")
    .set("Authorization", `Bearer ${userA}`)
    .send({ title: "Entry 31", content: "Valid diary content" });
  assert.equal(blocked.status, 429);
  assertRateLimitHeaders(blocked);

  // userB on the SAME sharedIp is NOT blocked by userA's expensiveApiLimiter usage
  const userBRes = await request(app)
    .post("/api/diary/create")
    .set("X-Forwarded-For", sharedIp)
    .set("Authorization", `Bearer ${userB}`)
    .send({ title: "User B Entry", content: "Valid diary content" });
  assert.equal(userBRes.status, 201);
  assertRateLimitHeaders(userBRes);
});

test("expensiveApiLimiter enforces 429 with RateLimit-* headers on POST /api/aura/update", async (t) => {
  const token = makeToken("507f1f77bcf86cd799439023");
  const ip = "10.0.3.10";

  t.mock.method(Diary, "find", () => makeQueryMock([]));

  for (let i = 0; i < 30; i += 1) {
    const res = await request(app)
      .post("/api/aura/update")
      .set("X-Forwarded-For", ip)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 400);
    assertRateLimitHeaders(res);
  }

  const blocked = await request(app)
    .post("/api/aura/update")
    .set("X-Forwarded-For", ip)
    .set("Authorization", `Bearer ${token}`);
  assert.equal(blocked.status, 429);
  assertRateLimitHeaders(blocked);
});

test("apiLimiter enforces 429 with RateLimit-* headers on burst requests to /api/sessions and /api/reviews", async (t) => {
  const token = makeToken("507f1f77bcf86cd799439024");

  t.mock.method(Session, "create", async (doc) => ({ _id: "s1", ...doc }));
  t.mock.method(Review, "create", async (doc) => ({ _id: "r1", ...doc }));
  t.mock.method(Review, "find", () => makeQueryMock([]));
  t.mock.method(TurnEval, "find", () => makeQueryMock([]));
  t.mock.method(Accuracy, "findOneAndUpdate", async () => ({
    overallScore: 80,
    breakdown: {},
    sampleCounts: { reviews: 1, turns: 0 },
    method: "composite-v1",
  }));

  // Burst /api/sessions (100 allowed, 101st returns 429)
  const sessionsIp = "10.0.4.10";
  for (let i = 0; i < 100; i += 1) {
    const res = await request(app)
      .post("/api/sessions")
      .set("X-Forwarded-For", sessionsIp)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Chat", messages: [{ role: "user", content: "Hi" }] });
    assert.equal(res.status, 201);
  }
  const blockedSession = await request(app)
    .post("/api/sessions")
    .set("X-Forwarded-For", sessionsIp)
    .set("Authorization", `Bearer ${token}`)
    .send({ title: "Chat", messages: [{ role: "user", content: "Hi" }] });
  assert.equal(blockedSession.status, 429);
  assertRateLimitHeaders(blockedSession);

  // Burst /api/reviews (100 allowed, 101st returns 429)
  const reviewsIp = "10.0.5.10";
  for (let i = 0; i < 100; i += 1) {
    const res = await request(app)
      .post("/api/reviews")
      .set("X-Forwarded-For", reviewsIp)
      .set("Authorization", `Bearer ${token}`)
      .send({ overallLikeness: 9, comments: "Great" });
    assert.equal(res.status, 201);
  }
  const blockedReview = await request(app)
    .post("/api/reviews")
    .set("X-Forwarded-For", reviewsIp)
    .set("Authorization", `Bearer ${token}`)
    .send({ overallLikeness: 9, comments: "Great" });
  assert.equal(blockedReview.status, 429);
  assertRateLimitHeaders(blockedReview);
});

test("updateAuraForUser, retrieveMemories, and recomputeAccuracy enforce explicit .limit() bounds", async (t) => {
  const userId = "507f1f77bcf86cd799439030";

  // 1. updateAuraForUser limits Diary.find to 30 most recent entries (desc -> reversed to asc)
  const auraSpy = {};
  const olderDate = new Date("2026-01-01T00:00:00Z");
  const newerDate = new Date("2026-01-02T00:00:00Z");
  t.mock.method(Diary, "find", () =>
    makeQueryMock(
      [
        { _id: "2", title: "Newer", content: "Newer text", createdAt: newerDate },
        { _id: "1", title: "Older", content: "Older text", createdAt: olderDate },
      ],
      auraSpy,
    ),
  );
  t.mock.method(Aura, "findOne", async () => null);
  t.mock.method(Aura, "findOneAndUpdate", async (_filter, update) => ({
    userId,
    personality: update.personality,
  }));

  await updateAuraForUser(userId);
  assert.deepEqual(auraSpy.sort, { createdAt: -1 });
  assert.equal(auraSpy.limit, MAX_AURA_DIARY_ENTRIES);
  assert.equal(MAX_AURA_DIARY_ENTRIES, 30);

  // 2. retrieveMemories limits Diary.find to 200 most recent entries
  const memorySpy = {};
  t.mock.method(Diary, "find", () =>
    makeQueryMock(
      [
        {
          _id: "1",
          title: "Hiking",
          content: "Went hiking in the mountains",
          createdAt: newerDate,
        },
      ],
      memorySpy,
    ),
  );

  const memories = await retrieveMemories(userId, "mountains");
  assert.equal(memories.length, 1);
  assert.deepEqual(memorySpy.sort, { createdAt: -1 });
  assert.equal(memorySpy.limit, MAX_MEMORY_DIARY_ENTRIES);
  assert.equal(MAX_MEMORY_DIARY_ENTRIES, 200);
  assert.equal(memorySpy.lean, true);

  // 3. recomputeAccuracy limits Review.find to 200 and TurnEval.find to 80
  const reviewSpy = {};
  const turnSpy = {};
  t.mock.method(Review, "find", () =>
    makeQueryMock(
      [{ overallLikeness: 8, ratings: { openness: 8 }, createdAt: newerDate }],
      reviewSpy,
    ),
  );
  t.mock.method(TurnEval, "find", () => makeQueryMock([], turnSpy));
  t.mock.method(Accuracy, "findOneAndUpdate", async (_f, doc) => doc);

  await recomputeAccuracy(userId);
  assert.deepEqual(reviewSpy.sort, { createdAt: -1 });
  assert.equal(reviewSpy.limit, MAX_REVIEWS_FOR_ACCURACY);
  assert.equal(MAX_REVIEWS_FOR_ACCURACY, 200);
  assert.equal(turnSpy.limit, 80);
});

test("extractPersonalityFromEntries enforces total prompt character cap and entry count cap", async (t) => {
  const hugeEntries = Array.from({ length: 50 }, (_, idx) => ({
    date: new Date(Date.UTC(2026, 0, idx + 1)),
    text: `Entry-${idx}: ` + "z".repeat(2000),
  }));

  const bounded = buildBoundedPromptText(hugeEntries);
  assert.ok(
    bounded.length <= MAX_EXTRACTION_CHARS,
    `Expected bounded text (${bounded.length}) <= ${MAX_EXTRACTION_CHARS}`,
  );
  // Most recent entry must be preserved
  assert.ok(bounded.includes("Entry-49:"));
  // Oldest entries beyond MAX_EXTRACTION_ENTRIES / character budget must be excluded
  assert.ok(!bounded.includes("Entry-0:"));
  assert.equal(MAX_EXTRACTION_ENTRIES, 30);

  let capturedUserPrompt = null;
  t.mock.method(groqClient, "callGroqJSON", async (messages) => {
    capturedUserPrompt = messages[1].content;
    return { Openness: { Description: "Curious and reflective." } };
  });

  const extracted = await extractPersonalityFromEntries(hugeEntries, "fake-key");
  assert.ok(extracted.Openness);
  assert.ok(capturedUserPrompt);
  assert.ok(
    capturedUserPrompt.length <= MAX_EXTRACTION_CHARS,
    `Expected LLM user prompt (${capturedUserPrompt.length}) <= ${MAX_EXTRACTION_CHARS}`,
  );
  assert.ok(capturedUserPrompt.includes("Entry-49:"));
  assert.ok(!capturedUserPrompt.includes("Entry-0:"));
  await assert.rejects(
    () => extractPersonalityFromEntries([], "fake-key"),
    /No diary entries/,
  );
});
