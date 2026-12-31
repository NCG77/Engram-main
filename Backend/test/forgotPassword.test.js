const { describe, it, before, after, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const express = require("express");

const User = require("../models/User");
const mailService = require("../services/mailService");
const userRoutes = require("../routes/userRoute");

describe("POST /api/users/forgot-password", () => {
  let server;
  let baseUrl;

  const originalFindOne = User.findOne;
  const originalUpdateOne = User.updateOne;
  const originalIsMailConfigured = mailService.isMailConfigured;
  const originalSendPasswordResetEmail = mailService.sendPasswordResetEmail;
  const originalConsoleLog = console.log;
  const originalConsoleError = console.error;

  let logCalls;
  let errorCalls;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api/users", userRoutes);

    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => {
    logCalls = [];
    errorCalls = [];
    console.log = (...args) => logCalls.push(args.join(" "));
    console.error = (...args) => errorCalls.push(args.join(" "));
  });

  afterEach(() => {
    User.findOne = originalFindOne;
    User.updateOne = originalUpdateOne;
    mailService.isMailConfigured = originalIsMailConfigured;
    mailService.sendPasswordResetEmail = originalSendPasswordResetEmail;
    console.log = originalConsoleLog;
    console.error = originalConsoleError;
  });

  async function postForgotPassword(body) {
    const res = await fetch(`${baseUrl}/api/users/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return { status: res.status, data };
  }

  it("returns identical generic payloads without resetUrl or tokens for registered and unregistered emails, sends mail only for registered users, and logs no reset links", async () => {
    const updates = [];
    const sentEmails = [];

    mailService.isMailConfigured = () => true;
    mailService.sendPasswordResetEmail = async (payload) => {
      sentEmails.push(payload);
    };
    User.updateOne = async (filter, update) => {
      updates.push({ filter, update });
      return { matchedCount: 1, modifiedCount: 1 };
    };
    User.findOne = async ({ email }) => {
      if (email === "alice@example.com") {
        return { _id: "user-123", email };
      }
      return null;
    };

    const registeredRes = await postForgotPassword({ email: "alice@example.com" });
    const unregisteredRes = await postForgotPassword({ email: "unknown@example.com" });

    assert.equal(registeredRes.status, 200);
    assert.equal(unregisteredRes.status, 200);
    assert.deepEqual(registeredRes.data, {
      message: "If an account exists for that email, you can reset the password.",
    });
    assert.deepEqual(unregisteredRes.data, registeredRes.data);
    assert.equal("resetUrl" in registeredRes.data, false);
    assert.equal("resetUrl" in unregisteredRes.data, false);

    // Mail sent only for registered user
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, "alice@example.com");
    const parsedUrl = new URL(sentEmails[0].resetUrl);
    const rawToken = parsedUrl.searchParams.get("token");
    assert.ok(rawToken && /^[a-f0-9]{64}$/.test(rawToken));

    // Stored hash matches SHA-256 of emailed raw token
    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].filter, { _id: "user-123" });
    const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    assert.equal(updates[0].update.passwordResetToken, expectedHash);
    assert.notEqual(updates[0].update.passwordResetToken, rawToken);
    assert.ok(updates[0].update.passwordResetExpires instanceof Date);

    // Response body never contains raw token
    assert.equal(JSON.stringify(registeredRes.data).includes(rawToken), false);

    // No reset links or tokens written to stdout or stderr
    const allLogs = [...logCalls, ...errorCalls].join("\n");
    assert.equal(allLogs.includes("reset-password"), false);
    assert.equal(allLogs.includes(rawToken), false);
    assert.equal(logCalls.length, 0);
  });

  it("fails closed with HTTP 503 for both registered and unregistered emails when email delivery is not configured", async () => {
    let findOneCalled = false;
    let updateOneCalled = false;
    let sendCalled = false;

    mailService.isMailConfigured = () => false;
    mailService.sendPasswordResetEmail = async () => {
      sendCalled = true;
    };
    User.findOne = async () => {
      findOneCalled = true;
      return { _id: "user-123", email: "alice@example.com" };
    };
    User.updateOne = async () => {
      updateOneCalled = true;
    };

    const registeredRes = await postForgotPassword({ email: "alice@example.com" });
    const unregisteredRes = await postForgotPassword({ email: "unknown@example.com" });

    assert.equal(registeredRes.status, 503);
    assert.equal(unregisteredRes.status, 503);
    assert.deepEqual(registeredRes.data, unregisteredRes.data);
    assert.equal("resetUrl" in registeredRes.data, false);
    assert.equal(findOneCalled, false);
    assert.equal(updateOneCalled, false);
    assert.equal(sendCalled, false);
    assert.equal(logCalls.length, 0);
  });

  it("returns HTTP 503, clears persisted token, and never logs the token when email transport fails", async () => {
    const updates = [];
    let leakedToken = "";

    mailService.isMailConfigured = () => true;
    mailService.sendPasswordResetEmail = async ({ resetUrl }) => {
      leakedToken = new URL(resetUrl).searchParams.get("token");
      const err = new Error(`SMTP failure while sending ${resetUrl}`);
      err.code = "ECONNREFUSED";
      throw err;
    };
    User.findOne = async () => ({ _id: "user-123", email: "alice@example.com" });
    User.updateOne = async (filter, update) => {
      updates.push({ filter, update });
      return { matchedCount: 1, modifiedCount: 1 };
    };

    const res = await postForgotPassword({ email: "alice@example.com" });

    assert.equal(res.status, 503);
    assert.equal("resetUrl" in res.data, false);
    assert.ok(leakedToken);
    assert.equal(JSON.stringify(res.data).includes(leakedToken), false);

    // Persisted token was rolled back via $unset
    assert.equal(updates.length, 2);
    assert.deepEqual(updates[1], {
      filter: { _id: "user-123" },
      update: { $unset: { passwordResetToken: 1, passwordResetExpires: 1 } },
    });

    // Neither stdout nor stderr contains the reset URL or token
    const allLogs = [...logCalls, ...errorCalls].join("\n");
    assert.equal(allLogs.includes("reset-password"), false);
    assert.equal(allLogs.includes(leakedToken), false);
    assert.equal(logCalls.length, 0);
  });

  it("returns HTTP 400 for invalid email addresses", async () => {
    const res = await postForgotPassword({ email: "not-an-email" });
    assert.equal(res.status, 400);
    assert.equal("resetUrl" in res.data, false);
  });
});

describe("mailService", () => {
  const savedEnv = {};
  const envKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"];
  const originalCreateTransporter = mailService.createTransporter;

  beforeEach(() => {
    for (const key of envKeys) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    mailService.createTransporter = originalCreateTransporter;
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it("detects unconfigured vs configured SMTP settings", () => {
    assert.equal(mailService.isMailConfigured(), false);

    process.env.SMTP_HOST = "smtp.example.com";
    assert.equal(mailService.isMailConfigured(), false);

    process.env.SMTP_FROM = "no-reply@engram.app";
    assert.equal(mailService.isMailConfigured(), true);
  });

  it("throws MailNotConfiguredError when sending without configuration", async () => {
    await assert.rejects(
      () =>
        mailService.sendPasswordResetEmail({
          to: "alice@example.com",
          resetUrl: "http://localhost:5173/reset-password?token=abc",
        }),
      (err) => err.code === "MAIL_NOT_CONFIGURED",
    );
  });

  it("sends reset link email using configured transporter", async () => {
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "587";
    process.env.SMTP_USER = "mailer@engram.app";
    process.env.SMTP_PASS = "secret";
    process.env.SMTP_FROM = "no-reply@engram.app";

    const sent = [];
    mailService.createTransporter = () => ({
      sendMail: async (message) => {
        sent.push(message);
        return { messageId: "test-id" };
      },
    });

    const resetUrl = "http://localhost:5173/reset-password?token=deadbeef";
    await mailService.sendPasswordResetEmail({ to: "alice@example.com", resetUrl });

    assert.equal(sent.length, 1);
    assert.equal(sent[0].from, "no-reply@engram.app");
    assert.equal(sent[0].to, "alice@example.com");
    assert.equal(sent[0].subject, "Reset your Engram password");
    assert.ok(sent[0].text.includes(resetUrl));
    assert.ok(sent[0].html.includes(resetUrl));
  });
});
