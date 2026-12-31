const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");
const { performance } = require("node:perf_hooks");

function createMockResponse() {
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

function loadControllerWithMocks({
  userFindOne = async () => null,
  userCreate = async () => ({}),
  userUpdateOne = async () => ({}),
  bcryptHash = async () => "hashed-password",
  bcryptCompare = async () => true,
  jwtSign = () => "mock-jwt-token",
} = {}) {
  const controllerPath = path.resolve(__dirname, "../controllers/userController.js");
  const userModelPath = path.resolve(__dirname, "../models/User.js");

  const mockUserModel = {
    findOne: userFindOne,
    create: userCreate,
    updateOne: userUpdateOne,
  };

  const originalLoad = Module._load;
  delete require.cache[controllerPath];

  Module._load = function mockedLoad(request, parent, isMain) {
    if (parent && parent.filename === controllerPath) {
      if (request === "../models/User") {
        return mockUserModel;
      }
      if (request === "bcryptjs") {
        return { hash: bcryptHash, compare: bcryptCompare };
      }
      if (request === "jsonwebtoken") {
        return { sign: jwtSign };
      }
    }
    if (request === userModelPath) {
      return mockUserModel;
    }
    return originalLoad.apply(this, arguments);
  };

  try {
    return require(controllerPath);
  } finally {
    Module._load = originalLoad;
  }
}

const {
  MAX_EMAIL_LENGTH,
  normalizeEmail,
  isValidEmail,
} = loadControllerWithMocks();

test("isValidEmail accepts standard, subdomain, plus-tagged, and boundary-length emails", () => {
  assert.equal(isValidEmail("user@example.com"), true);
  assert.equal(isValidEmail("user+tag@sub.example.co.uk"), true);
  assert.equal(isValidEmail("first.last@a.b"), true);

  // 64-char local part boundary
  const maxLocalEmail = `${"a".repeat(64)}@example.com`;
  assert.equal(isValidEmail(maxLocalEmail), true);

  // 254-char total length boundary: 64 + 1 + 63 + 1 + 63 + 1 + 61 = 254
  const maxTotalEmail = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(61)}`;
  assert.equal(maxTotalEmail.length, MAX_EMAIL_LENGTH);
  assert.equal(isValidEmail(maxTotalEmail), true);
});

test("isValidEmail rejects malformed, non-string, and oversized emails", () => {
  const invalidEmails = [
    "",
    "plainaddress",
    "a@localhost",
    "a@.b",
    "a@b.",
    "a@b..c",
    "a@@b.com",
    "@example.com",
    "user@",
    "user name@example.com",
    "user@exam ple.com",
    "user@\texample.com",
    `${"a".repeat(65)}@example.com`,
    `a@${"b".repeat(250)}.com`,
    null,
    undefined,
    12345,
    ["user@example.com"],
    { email: "user@example.com" },
  ];

  for (const input of invalidEmails) {
    assert.equal(isValidEmail(input), false, `Expected invalid: ${JSON.stringify(input)}`);
  }
});

test("normalizeEmail trims, lowercases, strips trailing delimiters in linear time, and bounds length", () => {
  assert.equal(normalizeEmail("  User+Tag@Example.COM ; , \t "), "user+tag@example.com");
  assert.equal(normalizeEmail("user@example.com;;;"), "user@example.com");
  assert.equal(normalizeEmail(null), "");
  assert.equal(normalizeEmail(["user@example.com"]), "");
  assert.equal(normalizeEmail({ $ne: null }), "");

  const oversized = `${"a".repeat(500000)};, `;
  const start = performance.now();
  assert.equal(normalizeEmail(oversized), "");
  assert.ok(performance.now() - start < 50, "normalizeEmail should reject oversized strings immediately");
});

test("registerUser rejects non-string and oversized emails with HTTP 400 in linear time", async () => {
  let dbQueried = false;
  const controller = loadControllerWithMocks({
    userFindOne: async () => {
      dbQueried = true;
      return null;
    },
  });

  const oversizedReDoS = `a@${"a.".repeat(500000)}!`;
  const badInputs = [
    ["user@example.com"],
    { $ne: "" },
    12345,
    oversizedReDoS,
    "a@.b",
    "a@b.",
    "a@b..c",
  ];

  for (const email of badInputs) {
    const res = createMockResponse();
    const start = performance.now();
    await controller.registerUser(
      { body: { name: "Alice", email, password: "password123" } },
      res,
    );
    const elapsedMs = performance.now() - start;

    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { message: "Please enter a valid email address" });
    assert.ok(elapsedMs < 50, `registerUser took too long (${elapsedMs}ms)`);
  }

  assert.equal(dbQueried, false);
});

test("registerUser preserves required-field errors and registers valid emails", async () => {
  let createdUser = null;
  const controller = loadControllerWithMocks({
    userFindOne: async () => null,
    userCreate: async (doc) => {
      createdUser = doc;
      return doc;
    },
  });

  const missingRes = createMockResponse();
  await controller.registerUser(
    { body: { name: "Alice", email: "", password: "password123" } },
    missingRes,
  );
  assert.equal(missingRes.statusCode, 400);
  assert.deepEqual(missingRes.body, { message: "Name, email, and password are required" });

  const okRes = createMockResponse();
  await controller.registerUser(
    { body: { name: "Alice", email: "  Alice+1@Sub.Example.COM; ", password: "password123" } },
    okRes,
  );
  assert.equal(okRes.statusCode, 201);
  assert.deepEqual(okRes.body, { message: "User registered successfully!" });
  assert.equal(createdUser.email, "alice+1@sub.example.com");
});

test("loginUser rejects non-string and oversized emails before normalization or DB lookup", async () => {
  let dbQueried = false;
  const controller = loadControllerWithMocks({
    userFindOne: () => {
      dbQueried = true;
      return { select: async () => null };
    },
  });

  const oversized = `a@${".".repeat(500000)}!`;
  for (const email of [["a@b.com"], { $gt: "" }, 42, oversized]) {
    const res = createMockResponse();
    const start = performance.now();
    await controller.loginUser({ body: { email, password: "password123" } }, res);
    const elapsedMs = performance.now() - start;

    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { message: "Please enter a valid email address" });
    assert.ok(elapsedMs < 50, `loginUser took too long (${elapsedMs}ms)`);
  }

  assert.equal(dbQueried, false);

  const missingRes = createMockResponse();
  await controller.loginUser({ body: { password: "password123" } }, missingRes);
  assert.equal(missingRes.statusCode, 400);
  assert.deepEqual(missingRes.body, { message: "Email and password are required" });
});

test("forgotPassword rejects non-string, malformed, and oversized emails in linear time and accepts valid emails", async () => {
  let queriedEmail = null;
  const controller = loadControllerWithMocks({
    userFindOne: async ({ email }) => {
      queriedEmail = email;
      return null;
    },
  });

  const oversizedReDoS = `a@${"a.".repeat(500000)}!`;
  for (const email of [undefined, null, ["a@b.com"], { $ne: null }, oversizedReDoS, "a@b..c", "a@.b", "a@b."]) {
    const res = createMockResponse();
    const start = performance.now();
    await controller.forgotPassword({ body: { email } }, res);
    const elapsedMs = performance.now() - start;

    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { message: "Please enter a valid email address" });
    assert.ok(elapsedMs < 50, `forgotPassword took too long (${elapsedMs}ms)`);
  }
  assert.equal(queriedEmail, null);

  const okRes = createMockResponse();
  await controller.forgotPassword({ body: { email: "User+Reset@Sub.Example.COM;" } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(queriedEmail, "user+reset@sub.example.com");
  assert.equal(
    okRes.body.message,
    "If an account exists for that email, you can reset the password.",
  );
});
