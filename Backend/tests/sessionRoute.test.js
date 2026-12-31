const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const Session = require("../models/Session");
const sessionRouter = require("../routes/sessionRoute");

const OWNER_ID = "507f1f77bcf86cd799439011";
const OTHER_USER_ID = "507f1f77bcf86cd799439022";

function makeToken(userId) {
  return jwt.sign({ id: userId }, process.env.JWT_SECRET);
}

function makeObjectId(index) {
  return index.toString(16).padStart(24, "0");
}

function applyProjection(doc, selectExpr) {
  const clone = structuredClone(doc);
  if (!selectExpr) return clone;

  const tokens = String(selectExpr)
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const exclusions = tokens.filter((t) => t.startsWith("-"));
  const inclusions = tokens.filter((t) => !t.startsWith("-"));

  if (inclusions.length > 0) {
    const projected = {};
    for (const field of inclusions) {
      if (field in clone) projected[field] = clone[field];
    }
    if (!inclusions.includes("-_id") && "_id" in clone) {
      projected._id = clone._id;
    }
    return projected;
  }

  for (const field of exclusions) {
    delete clone[field.slice(1)];
  }
  return clone;
}

function makeQuery(resolver, spy) {
  let selectExpr = null;
  let sortSpec = null;
  let usedLean = false;

  const query = {
    select(expr) {
      selectExpr = expr;
      if (spy) spy.select = expr;
      return query;
    },
    sort(spec) {
      sortSpec = spec;
      if (spy) spy.sort = spec;
      return query;
    },
    lean() {
      usedLean = true;
      if (spy) spy.lean = true;
      return query;
    },
    then(onFulfilled, onRejected) {
      return Promise.resolve()
        .then(() => resolver({ selectExpr, sortSpec, usedLean }))
        .then(onFulfilled, onRejected);
    },
  };
  return query;
}

describe("Session routes: metadata projection and incremental message append", () => {
  let server;
  let baseUrl;
  let store;
  let spies;
  const originals = {
    find: Session.find,
    findOne: Session.findOne,
    create: Session.create,
    findOneAndUpdate: Session.findOneAndUpdate,
    findOneAndDelete: Session.findOneAndDelete,
  };

  before(async () => {
    Session.find = (filter) => {
      const spy = { filter, select: null, sort: null, lean: false };
      spies.find.push(spy);
      return makeQuery(({ selectExpr, sortSpec }) => {
        let results = store.filter((doc) => doc.userId === filter.userId);
        if (sortSpec && sortSpec.updatedAt === -1) {
          results = [...results].sort(
            (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt),
          );
        }
        return results.map((doc) => applyProjection(doc, selectExpr));
      }, spy);
    };

    Session.findOne = (filter) => {
      const spy = { filter, select: null, lean: false };
      spies.findOne.push(spy);
      return makeQuery(({ selectExpr }) => {
        const doc = store.find(
          (item) => item._id === filter._id && item.userId === filter.userId,
        );
        return doc ? applyProjection(doc, selectExpr) : null;
      }, spy);
    };

    Session.create = async (payload) => {
      const now = new Date().toISOString();
      const doc = {
        _id: makeObjectId(store.length + 1),
        userId: payload.userId,
        title: payload.title || "New Chat",
        tokens: payload.tokens || 0,
        messages: payload.messages || [],
        createdAt: now,
        updatedAt: now,
      };
      store.push(doc);
      return structuredClone(doc);
    };

    Session.findOneAndUpdate = (filter, updateOp) => {
      const spy = { filter, updateOp, select: null, lean: false };
      spies.findOneAndUpdate.push(spy);
      return makeQuery(({ selectExpr }) => {
        const doc = store.find(
          (item) => item._id === filter._id && item.userId === filter.userId,
        );
        if (!doc) return null;

        if (updateOp.$push && updateOp.$push.messages) {
          const toAdd = updateOp.$push.messages.$each || [
            updateOp.$push.messages,
          ];
          doc.messages.push(...structuredClone(toAdd));
        }

        if (updateOp.$set) {
          for (const [key, value] of Object.entries(updateOp.$set)) {
            doc[key] =
              value instanceof Date
                ? value.toISOString()
                : structuredClone(value);
          }
        }

        if (!updateOp.$set || !updateOp.$set.updatedAt) {
          doc.updatedAt = new Date().toISOString();
        }

        return applyProjection(doc, selectExpr);
      }, spy);
    };

    Session.findOneAndDelete = async (filter) => {
      const idx = store.findIndex(
        (item) => item._id === filter._id && item.userId === filter.userId,
      );
      if (idx === -1) return null;
      const [removed] = store.splice(idx, 1);
      return removed;
    };

    const app = express();
    app.use(express.json({ limit: "2mb" }));
    app.use("/api/sessions", sessionRouter);

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    Object.assign(Session, originals);
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  beforeEach(() => {
    store = [];
    spies = {
      find: [],
      findOne: [],
      findOneAndUpdate: [],
    };
  });

  it("GET /api/sessions projects metadata only with .select('-messages').lean(), preserves descending updatedAt order, and stays under 10 KiB for 50 sessions of 30 messages", async () => {
    const sampleUserMsg =
      "Hey twin, can you remind me how I felt about the weekend trip and whether I should plan another one soon?";
    const sampleAssistantMsg =
      "Back when we went up north, you loved the quiet morning walks and hated the crowded Sunday drive back. I would keep it short and leave early.";

    const baseTime = Date.UTC(2026, 0, 1, 0, 0, 0);
    for (let i = 1; i <= 50; i++) {
      const messages = [];
      for (let m = 0; m < 15; m++) {
        messages.push({ role: "user", content: `${sampleUserMsg} (${i}-${m})` });
        messages.push({
          role: "assistant",
          content: `${sampleAssistantMsg} (${i}-${m})`,
        });
      }
      store.push({
        _id: makeObjectId(i),
        userId: OWNER_ID,
        title: `Conversation #${i}`,
        tokens: messages.length * 12,
        messages,
        createdAt: new Date(baseTime + i * 1000).toISOString(),
        updatedAt: new Date(baseTime + i * 60_000).toISOString(),
      });
    }

    const res = await fetch(`${baseUrl}/api/sessions`, {
      headers: { Authorization: `Bearer ${makeToken(OWNER_ID)}` },
    });
    assert.equal(res.status, 200);

    const rawBody = await res.text();
    const payloadBytes = Buffer.byteLength(rawBody, "utf8");
    const data = JSON.parse(rawBody);

    assert.equal(data.sessions.length, 50);

    // Verify query shape uses -messages projection, updatedAt -1 sort, and lean()
    assert.equal(spies.find.length, 1);
    assert.equal(spies.find[0].select, "-messages");
    assert.deepEqual(spies.find[0].sort, { updatedAt: -1 });
    assert.equal(spies.find[0].lean, true);

    // Regression guard: ensure messages field is never present on any listed session
    for (const session of data.sessions) {
      assert.equal("messages" in session, false);
      assert.ok(session._id);
      assert.ok(session.title);
      assert.equal(typeof session.tokens, "number");
      assert.ok(session.createdAt);
      assert.ok(session.updatedAt);
    }

    // Verify descending updatedAt order
    assert.equal(data.sessions[0]._id, makeObjectId(50));
    assert.equal(data.sessions[49]._id, makeObjectId(1));

    // Verify payload budget (< 10 KiB vs ~400+ KiB with embedded messages)
    assert.ok(
      payloadBytes < 10 * 1024,
      `Expected GET /api/sessions payload < 10 KiB, got ${(payloadBytes / 1024).toFixed(2)} KiB`,
    );
  });

  it("GET /api/sessions/:id returns 200 with full messages for owner and 404 for invalid IDs or other users", async () => {
    const sessionId = makeObjectId(101);
    store.push({
      _id: sessionId,
      userId: OWNER_ID,
      title: "Morning reflections",
      tokens: 24,
      messages: [
        { role: "user", content: "How did I feel this morning?" },
        { role: "assistant", content: "A bit groggy, then focused after coffee." },
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:05:00.000Z",
    });

    // Owner receives full session with messages
    const ownerRes = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${makeToken(OWNER_ID)}` },
    });
    assert.equal(ownerRes.status, 200);
    const ownerData = await ownerRes.json();
    assert.equal(ownerData._id, sessionId);
    assert.equal(ownerData.messages.length, 2);
    assert.equal(ownerData.messages[0].content, "How did I feel this morning?");

    // Invalid ObjectId returns 404
    const invalidRes = await fetch(`${baseUrl}/api/sessions/not-a-valid-id`, {
      headers: { Authorization: `Bearer ${makeToken(OWNER_ID)}` },
    });
    assert.equal(invalidRes.status, 404);

    // Another user returns 404
    const otherRes = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${makeToken(OTHER_USER_ID)}` },
    });
    assert.equal(otherRes.status, 404);
  });

  it("POST /api/sessions/:id/messages sanitizes, appends via $push/$each, returns metadata only, and enforces auth/validation", async () => {
    const sessionId = makeObjectId(202);
    const initialUpdatedAt = "2026-01-01T00:00:00.000Z";
    store.push({
      _id: sessionId,
      userId: OWNER_ID,
      title: "Incremental session",
      tokens: 24,
      messages: [
        { role: "user", content: "Turn 1 user" },
        { role: "assistant", content: "Turn 1 assistant" },
      ],
      createdAt: initialUpdatedAt,
      updatedAt: initialUpdatedAt,
    });

    // Invalid ID -> 404
    const badIdRes = await fetch(`${baseUrl}/api/sessions/invalid/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${makeToken(OWNER_ID)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Hello" }],
        tokens: 36,
      }),
    });
    assert.equal(badIdRes.status, 404);

    // Empty/invalid messages -> 400
    const badBodyRes = await fetch(
      `${baseUrl}/api/sessions/${sessionId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${makeToken(OWNER_ID)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [{ role: "system", content: "should be stripped" }],
        }),
      },
    );
    assert.equal(badBodyRes.status, 400);

    // Other user -> 404
    const otherUserRes = await fetch(
      `${baseUrl}/api/sessions/${sessionId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${makeToken(OTHER_USER_ID)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [{ role: "user", content: "Hijack attempt" }],
          tokens: 36,
        }),
      },
    );
    assert.equal(otherUserRes.status, 404);

    // Valid append with extra invalid entry filtered out by sanitizeMessages
    const appendRes = await fetch(
      `${baseUrl}/api/sessions/${sessionId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${makeToken(OWNER_ID)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "user", content: "Turn 2 user", extra: "ignored" },
            { role: "system", content: "filtered out" },
            { role: "assistant", content: "Turn 2 assistant" },
          ],
          tokens: 48,
        }),
      },
    );
    assert.equal(appendRes.status, 200);
    const meta = await appendRes.json();

    assert.equal(meta._id, sessionId);
    assert.equal(meta.title, "Incremental session");
    assert.equal(meta.tokens, 48);
    assert.ok(meta.updatedAt);
    assert.notEqual(meta.updatedAt, initialUpdatedAt);
    assert.equal("messages" in meta, false);
    assert.deepEqual(Object.keys(meta).sort(), [
      "_id",
      "title",
      "tokens",
      "updatedAt",
    ]);

    // Verify atomic $push with $each was used without overwriting messages via $set
    const lastUpdateCall = spies.findOneAndUpdate.at(-1);
    assert.deepEqual(lastUpdateCall.updateOp.$push, {
      messages: {
        $each: [
          { role: "user", content: "Turn 2 user" },
          { role: "assistant", content: "Turn 2 assistant" },
        ],
      },
    });
    assert.equal("messages" in (lastUpdateCall.updateOp.$set || {}), false);

    // Verify stored session now has all 4 messages in order
    assert.equal(store[0].messages.length, 4);
    assert.equal(store[0].messages[2].content, "Turn 2 user");
    assert.equal(store[0].messages[3].content, "Turn 2 assistant");
  });

  it("PUT /api/sessions/:id remains backward-compatible and omits messages unless includeMessages=true", async () => {
    const sessionId = makeObjectId(303);
    store.push({
      _id: sessionId,
      userId: OWNER_ID,
      title: "Original title",
      tokens: 24,
      messages: [
        { role: "user", content: "Hi" },
        { role: "assistant", content: "Hello" },
      ],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    // Default PUT omits messages in response
    const defaultPut = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${makeToken(OWNER_ID)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title: "Renamed session", tokens: 36 }),
    });
    assert.equal(defaultPut.status, 200);
    const defaultBody = await defaultPut.json();
    assert.equal(defaultBody.title, "Renamed session");
    assert.equal(defaultBody.tokens, 36);
    assert.equal("messages" in defaultBody, false);

    // Opt-in includeMessages=true includes messages
    const includePut = await fetch(
      `${baseUrl}/api/sessions/${sessionId}?includeMessages=true`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${makeToken(OWNER_ID)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: [
            { role: "user", content: "Updated Hi" },
            { role: "assistant", content: "Updated Hello" },
          ],
          tokens: 24,
        }),
      },
    );
    assert.equal(includePut.status, 200);
    const includeBody = await includePut.json();
    assert.equal(Array.isArray(includeBody.messages), true);
    assert.equal(includeBody.messages.length, 2);
    assert.equal(includeBody.messages[0].content, "Updated Hi");
  });

  it("50-turn conversation achieves O(1) incremental sync (< 50 KiB) and capped 8-message chat history (< 160 KiB)", async () => {
    const sessionId = makeObjectId(404);
    store.push({
      _id: sessionId,
      userId: OWNER_ID,
      title: "Long conversation",
      tokens: 0,
      messages: [],
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const userTurnText =
      "I have been thinking about how I handled that deadline last week and whether I should change my routine for next month.";
    const assistantTurnText =
      "Honestly, you usually do better when you block two quiet hours in the morning instead of pushing everything to late evening. Keep the plan simple.";

    let cumulativeSyncUploadBytes = 0;
    let cumulativeChatHistoryBytes = 0;
    const localMessages = [];

    for (let turn = 1; turn <= 50; turn++) {
      // Simulate ChatInterface.jsx slicing history to last 8 messages for POST /api/chat/send
      const chatPayload = JSON.stringify({
        userMessage: `${userTurnText} [turn ${turn}]`,
        history: localMessages
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content })),
        sessionId,
      });
      cumulativeChatHistoryBytes += Buffer.byteLength(chatPayload, "utf8");

      const turnMessages = [
        { role: "user", content: `${userTurnText} [turn ${turn}]` },
        { role: "assistant", content: `${assistantTurnText} [turn ${turn}]` },
      ];
      localMessages.push(...turnMessages);

      const syncPayload = JSON.stringify({
        messages: turnMessages,
        tokens: localMessages.length * 12,
      });
      cumulativeSyncUploadBytes += Buffer.byteLength(syncPayload, "utf8");

      const res = await fetch(
        `${baseUrl}/api/sessions/${sessionId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${makeToken(OWNER_ID)}`,
            "Content-Type": "application/json",
          },
          body: syncPayload,
        },
      );
      assert.equal(res.status, 200);
      const meta = await res.json();
      assert.equal("messages" in meta, false);
      assert.equal(meta.tokens, localMessages.length * 12);
    }

    assert.equal(store[0].messages.length, 100);
    assert.ok(
      cumulativeSyncUploadBytes < 50 * 1024,
      `Expected 50-turn sync upload < 50 KiB, got ${(cumulativeSyncUploadBytes / 1024).toFixed(2)} KiB`,
    );
    assert.ok(
      cumulativeChatHistoryBytes < 160 * 1024,
      `Expected 50-turn chat history upload < 160 KiB, got ${(cumulativeChatHistoryBytes / 1024).toFixed(2)} KiB`,
    );
  });
});
