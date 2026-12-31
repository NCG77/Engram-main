const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const {
  registerUser,
  loginUser,
  resetPassword,
} = require("../controllers/userController");

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe("userController native bcrypt password hashing", () => {
  const originalFindOne = User.findOne;
  const originalCreate = User.create;
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = "test-jwt-secret-for-bcrypt-verification";
  });

  afterEach(() => {
    User.findOne = originalFindOne;
    User.create = originalCreate;
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it("loads native bcrypt cleanly and no longer depends on bcryptjs", () => {
    assert.equal(typeof bcrypt.hash, "function");
    assert.equal(typeof bcrypt.compare, "function");
    assert.throws(() => require.resolve("bcryptjs"), { code: "MODULE_NOT_FOUND" });
  });

  it("registerUser hashes passwords with native bcrypt ($2b$10$) and loginUser verifies them", async () => {
    let createdDoc = null;
    User.findOne = async () => null;
    User.create = async (doc) => {
      createdDoc = { _id: "user-1", ...doc };
      return createdDoc;
    };

    const regRes = createMockRes();
    await registerUser(
      {
        body: {
          name: "Alice",
          email: "alice@example.com",
          password: "StrongPassword123!",
        },
      },
      regRes,
    );

    assert.equal(regRes.statusCode, 201);
    assert.deepEqual(regRes.body, { message: "User registered successfully!" });
    assert.ok(createdDoc, "Expected User.create to be called");
    assert.match(
      createdDoc.password,
      /^\$2b\$10\$/,
      "Expected native bcrypt cost-10 ($2b$10$) hash",
    );
    assert.equal(
      await bcrypt.compare("StrongPassword123!", createdDoc.password),
      true,
    );

    // Verify loginUser accepts the newly created $2b$10$ hash
    User.findOne = () => ({
      select: async () => createdDoc,
    });

    const loginRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "alice@example.com",
          password: "StrongPassword123!",
        },
      },
      loginRes,
    );

    assert.equal(loginRes.statusCode, 200);
    assert.equal(loginRes.body.message, "Login successful");
    assert.equal(loginRes.body.name, "Alice");
    assert.equal(loginRes.body.userId, "user-1");
    const decoded = jwt.verify(loginRes.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.id, "user-1");

    // Verify wrong password is rejected with 401
    const badLoginRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "alice@example.com",
          password: "WrongPassword123!",
        },
      },
      badLoginRes,
    );
    assert.equal(badLoginRes.statusCode, 401);
    assert.deepEqual(badLoginRes.body, { message: "Invalid credentials" });
  });

  it("loginUser validates existing legacy $2a$10$ hashes without requiring password resets", async () => {
    const legacySalt = await bcrypt.genSalt(10, "a");
    const legacyHash = await bcrypt.hash("LegacyPassword123!", legacySalt);
    assert.match(legacyHash, /^\$2a\$10\$/);

    const legacyUser = {
      _id: "legacy-user-1",
      name: "Bob",
      email: "bob@example.com",
      password: legacyHash,
    };

    User.findOne = () => ({
      select: async () => legacyUser,
    });

    const okRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "bob@example.com",
          password: "LegacyPassword123!",
        },
      },
      okRes,
    );

    assert.equal(okRes.statusCode, 200);
    assert.equal(okRes.body.message, "Login successful");
    assert.equal(okRes.body.userId, "legacy-user-1");
    const decoded = jwt.verify(okRes.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.id, "legacy-user-1");

    const badRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "bob@example.com",
          password: "NotTheLegacyPassword!",
        },
      },
      badRes,
    );
    assert.equal(badRes.statusCode, 401);
    assert.deepEqual(badRes.body, { message: "Invalid credentials" });
  });

  it("resetPassword re-hashes with native bcrypt ($2b$10$) and loginUser accepts the new password", async () => {
    const rawToken = "valid-reset-token-123";
    const expectedTokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const oldSalt = await bcrypt.genSalt(10, "a");
    const oldHash = await bcrypt.hash("OldPassword123!", oldSalt);

    let saved = false;
    const userDoc = {
      _id: "reset-user-1",
      name: "Carol",
      email: "carol@example.com",
      password: oldHash,
      passwordResetToken: expectedTokenHash,
      passwordResetExpires: new Date(Date.now() + 60_000),
      async save() {
        saved = true;
      },
    };

    User.findOne = (query) => {
      assert.equal(query.passwordResetToken, expectedTokenHash);
      return {
        select: async () => userDoc,
      };
    };

    const resetRes = createMockRes();
    await resetPassword(
      {
        body: {
          token: rawToken,
          password: "NewResetPassword123!",
        },
      },
      resetRes,
    );

    assert.equal(resetRes.statusCode, 200);
    assert.deepEqual(resetRes.body, {
      message: "Password updated. You can sign in now.",
    });
    assert.equal(saved, true);
    assert.equal(userDoc.passwordResetToken, undefined);
    assert.equal(userDoc.passwordResetExpires, undefined);
    assert.match(userDoc.password, /^\$2b\$10\$/);

    // Login with new password succeeds; old password fails
    User.findOne = () => ({
      select: async () => userDoc,
    });

    const newLoginRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "carol@example.com",
          password: "NewResetPassword123!",
        },
      },
      newLoginRes,
    );
    assert.equal(newLoginRes.statusCode, 200);

    const oldLoginRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "carol@example.com",
          password: "OldPassword123!",
        },
      },
      oldLoginRes,
    );
    assert.equal(oldLoginRes.statusCode, 401);
  });

  it("returns expected error responses for non-string password inputs", async () => {
    User.findOne = async () => null;
    User.create = async () => {
      throw new Error("Should not create user with non-string password");
    };

    const regNumRes = createMockRes();
    await registerUser(
      {
        body: {
          name: "Dave",
          email: "dave@example.com",
          password: 12345678,
        },
      },
      regNumRes,
    );
    assert.equal(regNumRes.statusCode, 500);
    assert.deepEqual(regNumRes.body, { error: "Registration failed" });

    const regObjRes = createMockRes();
    await registerUser(
      {
        body: {
          name: "Dave",
          email: "dave@example.com",
          password: { raw: "12345678" },
        },
      },
      regObjRes,
    );
    assert.equal(regObjRes.statusCode, 500);
    assert.deepEqual(regObjRes.body, { error: "Registration failed" });

    const validHash = await bcrypt.hash("ValidPassword123!", 10);
    User.findOne = () => ({
      select: async () => ({
        _id: "user-2",
        name: "Dave",
        email: "dave@example.com",
        password: validHash,
      }),
    });

    const loginNumRes = createMockRes();
    await loginUser(
      {
        body: {
          email: "dave@example.com",
          password: 12345678,
        },
      },
      loginNumRes,
    );
    assert.equal(loginNumRes.statusCode, 500);
    assert.deepEqual(loginNumRes.body, { error: "Login failed" });

    const resetNumRes = createMockRes();
    await resetPassword(
      {
        body: {
          token: "some-valid-token",
          password: 12345678,
        },
      },
      resetNumRes,
    );
    assert.equal(resetNumRes.statusCode, 500);
    assert.deepEqual(resetNumRes.body, { error: "Could not reset password" });
  });
});
