const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const userRoutes = require("../routes/userRoute");
const authenticateUser = require("../middleware/authmiddleware");

const TEST_SECRET = "test-jwt-secret-for-auth-hardening";

function createQueryChain(result, tracker) {
  const query = {
    select(fields) {
      if (tracker) tracker.selects.push(fields);
      return query;
    },
    lean() {
      if (tracker) tracker.leanCalls += 1;
      return Promise.resolve(result ? { ...result } : null);
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject);
    },
  };
  return query;
}

describe("JWT tokenVersion revocation and HS256 pinning", () => {
  let server;
  let baseUrl;
  let users;
  let tracker;
  const originalMethods = {};

  before(async () => {
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.FRONTEND_URL = "http://localhost:5173";

    originalMethods.findOne = User.findOne;
    originalMethods.findById = User.findById;
    originalMethods.updateOne = User.updateOne;
    originalMethods.findByIdAndUpdate = User.findByIdAndUpdate;

    User.findOne = (filter) => {
      let match = null;
      for (const user of users.values()) {
        if (filter.email && user.email === filter.email) {
          match = user;
          break;
        }
        if (
          filter.passwordResetToken &&
          user.passwordResetToken === filter.passwordResetToken &&
          user.passwordResetExpires &&
          user.passwordResetExpires > filter.passwordResetExpires.$gt
        ) {
          match = user;
          break;
        }
      }
      if (match) {
        const doc = {
          ...match,
          async save() {
            const { save, ...persisted } = doc;
            users.set(String(doc._id), persisted);
            return doc;
          },
        };
        return createQueryChain(doc);
      }
      return createQueryChain(null);
    };

    User.findById = (id) => {
      const user = users.get(String(id)) || null;
      return createQueryChain(user, tracker);
    };

    User.updateOne = async (filter, update) => {
      const user = users.get(String(filter._id));
      if (!user) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(user, update);
      return { matchedCount: 1, modifiedCount: 1 };
    };

    User.findByIdAndUpdate = async (id, update) => {
      const user = users.get(String(id));
      if (!user) return null;
      if (update.$inc) {
        for (const [key, delta] of Object.entries(update.$inc)) {
          user[key] = (user[key] || 0) + delta;
        }
      }
      return { ...user };
    };

    const app = express();
    app.use(express.json());
    app.use("/api/users", userRoutes);
    app.get("/api/protected-resource", authenticateUser, (req, res) => {
      res.json({ ok: true, userId: req.userId });
    });

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    User.findOne = originalMethods.findOne;
    User.findById = originalMethods.findById;
    User.updateOne = originalMethods.updateOne;
    User.findByIdAndUpdate = originalMethods.findByIdAndUpdate;

    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(async () => {
    users = new Map();
    tracker = { selects: [], leanCalls: 0 };

    const hashedPassword = await bcrypt.hash("InitialPass123!", 10);
    users.set("507f1f77bcf86cd799439011", {
      _id: "507f1f77bcf86cd799439011",
      name: "Alice",
      email: "alice@example.com",
      password: hashedPassword,
      tokenVersion: 0,
    });
  });

  async function request(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const body = await res.json();
    return { status: res.status, body };
  }

  it("defines tokenVersion as a required numeric field defaulting to 0 on User schema", () => {
    const tokenVersionPath = User.schema.path("tokenVersion");
    assert.ok(tokenVersionPath, "tokenVersion path should exist on User schema");
    assert.equal(tokenVersionPath.instance, "Number");
    assert.equal(tokenVersionPath.options.required, true);
    assert.equal(tokenVersionPath.options.default, 0);

    const doc = new User({
      name: "Bob",
      email: "bob@example.com",
      password: "hashedpassword",
    });
    assert.equal(doc.tokenVersion, 0);
    assert.equal(doc.validateSync(), undefined);
  });

  it("invalidates pre-reset JWTs on /api/users/me and other protected routes after password reset, and accepts a new login JWT", async () => {
    const loginRes = await request("/api/users/login", {
      method: "POST",
      body: JSON.stringify({
        email: "alice@example.com",
        password: "InitialPass123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const oldToken = loginRes.body.token;

    // Verify JWT header pins HS256 and payload includes tokenVersion: 0
    const decodedComplete = jwt.decode(oldToken, { complete: true });
    assert.equal(decodedComplete.header.alg, "HS256");
    assert.equal(decodedComplete.payload.tokenVersion, 0);

    // Pre-reset token works on /api/users/me and another protected route
    const meBefore = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(meBefore.status, 200);
    assert.equal(meBefore.body.email, "alice@example.com");

    const protectedBefore = await request("/api/protected-resource", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(protectedBefore.status, 200);

    // Verify lightweight lean lookup projecting only tokenVersion
    assert.ok(tracker.selects.includes("tokenVersion"));
    assert.ok(tracker.leanCalls >= 2);

    // Trigger forgot-password and reset-password
    const forgotRes = await request("/api/users/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email: "alice@example.com" }),
    });
    assert.equal(forgotRes.status, 200);
    const resetToken = new URL(forgotRes.body.resetUrl).searchParams.get("token");
    assert.ok(resetToken && resetToken !== "invalid");

    const resetRes = await request("/api/users/reset-password", {
      method: "POST",
      body: JSON.stringify({
        token: resetToken,
        password: "NewPassword456!",
      }),
    });
    assert.equal(resetRes.status, 200);
    assert.equal(users.get("507f1f77bcf86cd799439011").tokenVersion, 1);

    // Pre-reset token is immediately rejected across protected routes
    const meAfter = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(meAfter.status, 401);
    assert.deepEqual(meAfter.body, { message: "Invalid token" });

    const protectedAfter = await request("/api/protected-resource", {
      headers: { Authorization: `Bearer ${oldToken}` },
    });
    assert.equal(protectedAfter.status, 401);
    assert.deepEqual(protectedAfter.body, { message: "Invalid token" });

    // Logging in with the new password issues a fresh JWT with tokenVersion: 1
    const reloginRes = await request("/api/users/login", {
      method: "POST",
      body: JSON.stringify({
        email: "alice@example.com",
        password: "NewPassword456!",
      }),
    });
    assert.equal(reloginRes.status, 200);
    const newToken = reloginRes.body.token;
    const decodedNew = jwt.decode(newToken, { complete: true });
    assert.equal(decodedNew.header.alg, "HS256");
    assert.equal(decodedNew.payload.tokenVersion, 1);

    const meNew = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${newToken}` },
    });
    assert.equal(meNew.status, 200);
    assert.equal(meNew.body.email, "alice@example.com");
  });

  it("rejects JWTs when the user record is deleted from MongoDB", async () => {
    const loginRes = await request("/api/users/login", {
      method: "POST",
      body: JSON.stringify({
        email: "alice@example.com",
        password: "InitialPass123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.token;

    // Delete user from store
    users.delete("507f1f77bcf86cd799439011");

    const meRes = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meRes.status, 401);
    assert.deepEqual(meRes.body, { message: "Invalid token" });
  });

  it("rejects JWTs signed with non-HS256 algorithms (HS384, HS512, none)", async () => {
    const hs384Token = jwt.sign(
      { id: "507f1f77bcf86cd799439011", tokenVersion: 0 },
      TEST_SECRET,
      { algorithm: "HS384", expiresIn: "7d" },
    );
    const hs512Token = jwt.sign(
      { id: "507f1f77bcf86cd799439011", tokenVersion: 0 },
      TEST_SECRET,
      { algorithm: "HS512", expiresIn: "7d" },
    );
    const noneHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" }),
    ).toString("base64url");
    const nonePayload = Buffer.from(
      JSON.stringify({ id: "507f1f77bcf86cd799439011", tokenVersion: 0 }),
    ).toString("base64url");
    const noneToken = `${noneHeader}.${nonePayload}.`;

    for (const token of [hs384Token, hs512Token, noneToken]) {
      const res = await request("/api/users/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.status, 401);
      assert.deepEqual(res.body, { message: "Invalid token" });
    }
  });

  it("rejects JWTs omitting tokenVersion while treating missing user.tokenVersion as 0 for legacy users", async () => {
    // Legacy user without tokenVersion field in MongoDB
    const legacyUser = users.get("507f1f77bcf86cd799439011");
    delete legacyUser.tokenVersion;

    // Token omitting tokenVersion must be rejected
    const tokenWithoutVersion = jwt.sign(
      { id: "507f1f77bcf86cd799439011" },
      TEST_SECRET,
      { algorithm: "HS256", expiresIn: "7d" },
    );
    const resWithoutVersion = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${tokenWithoutVersion}` },
    });
    assert.equal(resWithoutVersion.status, 401);
    assert.deepEqual(resWithoutVersion.body, { message: "Invalid token" });

    // Token with tokenVersion: 0 succeeds for legacy user lacking user.tokenVersion
    const tokenWithZero = jwt.sign(
      { id: "507f1f77bcf86cd799439011", tokenVersion: 0 },
      TEST_SECRET,
      { algorithm: "HS256", expiresIn: "7d" },
    );
    const resWithZero = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${tokenWithZero}` },
    });
    assert.equal(resWithZero.status, 200);
  });

  it("POST /api/users/logout-all increments tokenVersion and invalidates the caller's current JWT", async () => {
    const loginRes = await request("/api/users/login", {
      method: "POST",
      body: JSON.stringify({
        email: "alice@example.com",
        password: "InitialPass123!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const token = loginRes.body.token;

    // Unauthenticated logout-all is rejected
    const unauthLogout = await request("/api/users/logout-all", {
      method: "POST",
    });
    assert.equal(unauthLogout.status, 401);

    // Authenticated logout-all succeeds and increments tokenVersion
    const logoutRes = await request("/api/users/logout-all", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(logoutRes.status, 200);
    assert.equal(users.get("507f1f77bcf86cd799439011").tokenVersion, 1);

    // Subsequent request with the same token is immediately rejected
    const meAfterLogout = await request("/api/users/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(meAfterLogout.status, 401);
    assert.deepEqual(meAfterLogout.body, { message: "Invalid token" });
  });
});
