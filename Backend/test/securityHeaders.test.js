const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const app = require("../index");

describe("Express security headers", () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it("GET / returns required security headers and omits X-Powered-By", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");

    const hsts = res.headers.get("strict-transport-security");
    assert.ok(hsts, "Expected Strict-Transport-Security header");
    assert.match(hsts, /max-age=31536000/);
    assert.match(hsts, /includeSubDomains/i);
    assert.doesNotMatch(hsts, /preload/i);
  });

  it("preserves CORS preflight responses for allowed origins", async () => {
    for (const origin of ["http://localhost:5173", "http://localhost:3000"]) {
      const res = await fetch(`${baseUrl}/api/users/login`, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Content-Type, Authorization",
        },
      });

      assert.equal(res.status, 204);
      assert.equal(res.headers.get("access-control-allow-origin"), origin);
      assert.equal(res.headers.get("access-control-allow-credentials"), "true");
      assert.equal(res.headers.get("x-powered-by"), null);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    }
  });
});

describe("Vercel security header configurations", () => {
  const repoRoot = path.resolve(__dirname, "..", "..");

  for (const relPath of ["vercel.json", "engram-complete/vercel.json"]) {
    it(`${relPath} is valid JSON with all five required security headers`, () => {
      const raw = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
      const config = JSON.parse(raw);

      assert.ok(Array.isArray(config.headers), "headers must be an array");
      const globalRule = config.headers.find((rule) => rule.source === "/(.*)");
      assert.ok(globalRule, "Expected global header rule for /(.*)");

      const headerMap = new Map(
        globalRule.headers.map((h) => [h.key, h.value]),
      );

      const hsts = headerMap.get("Strict-Transport-Security");
      assert.ok(hsts, "Missing Strict-Transport-Security");
      assert.match(hsts, /max-age=31536000/);
      assert.match(hsts, /includeSubDomains/);
      assert.doesNotMatch(hsts, /preload/i);

      assert.equal(headerMap.get("X-Content-Type-Options"), "nosniff");
      assert.equal(headerMap.get("X-Frame-Options"), "DENY");
      assert.equal(headerMap.get("Referrer-Policy"), "no-referrer");

      const csp = headerMap.get("Content-Security-Policy");
      assert.ok(csp, "Missing Content-Security-Policy");
      assert.match(csp, /default-src 'self'/);
      assert.match(csp, /https:\/\/fonts\.googleapis\.com/);
      assert.match(csp, /https:\/\/fonts\.gstatic\.com/);
      assert.match(csp, /connect-src [^;]*'self'/);
      assert.match(csp, /object-src 'none'/);
      assert.match(csp, /base-uri 'self'/);
      assert.match(csp, /frame-ancestors 'none'/);
      assert.doesNotMatch(csp, /unsafe-eval/i);
    });
  }

  it("Backend/vercel.json is valid JSON and aligns route headers with helmet", () => {
    const raw = fs.readFileSync(
      path.join(repoRoot, "Backend", "vercel.json"),
      "utf8",
    );
    const config = JSON.parse(raw);

    assert.ok(Array.isArray(config.routes), "routes must be an array");
    const catchAllRoute = config.routes.find(
      (r) => r.src === "/(.*)" && r.dest === "index.js",
    );
    assert.ok(catchAllRoute, "Expected catch-all route to index.js");
    assert.equal(
      catchAllRoute.headers["X-Content-Type-Options"],
      "nosniff",
    );
    assert.equal(catchAllRoute.headers["X-Frame-Options"], "DENY");
    assert.equal(catchAllRoute.headers["Referrer-Policy"], "no-referrer");
    assert.match(
      catchAllRoute.headers["Strict-Transport-Security"],
      /max-age=31536000; includeSubDomains/,
    );
    assert.doesNotMatch(
      catchAllRoute.headers["Strict-Transport-Security"],
      /preload/i,
    );
  });
});
