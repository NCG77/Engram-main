const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const cors = require("cors");

const {
  DEV_LOCALHOST_ORIGINS,
  normalizeOrigin,
  parseOriginList,
  buildAllowedOrigins,
  createCorsOptions,
} = require("../utils/cors");

function evaluateOrigin(corsOptions, origin) {
  return new Promise((resolve, reject) => {
    corsOptions.origin(origin, (err, allowed) => {
      if (err) return reject(err);
      resolve(allowed);
    });
  });
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("CORS origin parsing and allowlist", () => {
  it("normalizes whitespace and trailing slashes", () => {
    assert.equal(
      normalizeOrigin("  https://engram.example.com/  "),
      "https://engram.example.com",
    );
    assert.equal(
      normalizeOrigin("https://engram.example.com///"),
      "https://engram.example.com",
    );
    assert.equal(normalizeOrigin("   "), "");
    assert.equal(normalizeOrigin(undefined), "");
  });

  it("parses comma-separated origin lists and filters empty entries", () => {
    assert.deepEqual(
      parseOriginList(
        " https://app.example.com/ , , https://admin.example.com/ ",
      ),
      ["https://app.example.com", "https://admin.example.com"],
    );
  });

  it("rejects localhost origins in production and allows configured FRONTEND_URL", async () => {
    const options = createCorsOptions({
      NODE_ENV: "production",
      FRONTEND_URL: " https://engram.example.com/ ",
    });

    assert.equal(options.credentials, true);
    assert.equal(
      await evaluateOrigin(options, "https://engram.example.com"),
      true,
    );
    assert.equal(
      await evaluateOrigin(options, "http://localhost:5173"),
      false,
    );
    assert.equal(
      await evaluateOrigin(options, "http://localhost:3000"),
      false,
    );
    assert.equal(await evaluateOrigin(options, "https://evil.example"), false);
    assert.equal(await evaluateOrigin(options, undefined), true);
  });

  it("supports comma-separated FRONTEND_URL and ALLOWED_ORIGINS in production", async () => {
    const env = {
      NODE_ENV: "production",
      FRONTEND_URL: "https://engram.example.com/, https://www.engram.example.com",
      ALLOWED_ORIGINS: "https://beta.engram.example.com/ , ",
    };

    assert.deepEqual(buildAllowedOrigins(env), [
      "https://engram.example.com",
      "https://www.engram.example.com",
      "https://beta.engram.example.com",
    ]);

    const options = createCorsOptions(env);
    assert.equal(
      await evaluateOrigin(options, "https://engram.example.com"),
      true,
    );
    assert.equal(
      await evaluateOrigin(options, "https://www.engram.example.com"),
      true,
    );
    assert.equal(
      await evaluateOrigin(options, "https://beta.engram.example.com"),
      true,
    );
    assert.equal(
      await evaluateOrigin(options, "http://localhost:5173"),
      false,
    );
  });

  it("rejects all browser origins in production when FRONTEND_URL is unset", async () => {
    const env = { NODE_ENV: "production" };
    assert.deepEqual(buildAllowedOrigins(env), []);

    const options = createCorsOptions(env);
    assert.equal(
      await evaluateOrigin(options, "http://localhost:5173"),
      false,
    );
    assert.equal(
      await evaluateOrigin(options, "http://localhost:3000"),
      false,
    );
    assert.equal(
      await evaluateOrigin(options, "https://engram.example.com"),
      false,
    );
    // Requests without an Origin header (e.g. health checks / server-to-server) stay allowed
    assert.equal(await evaluateOrigin(options, undefined), true);
  });

  it("allows localhost origins in non-production environments", async () => {
    for (const nodeEnv of [undefined, "development", "test"]) {
      const options = createCorsOptions({
        NODE_ENV: nodeEnv,
        FRONTEND_URL: "https://staging.example.com/",
      });

      for (const localhostOrigin of DEV_LOCALHOST_ORIGINS) {
        assert.equal(await evaluateOrigin(options, localhostOrigin), true);
      }
      assert.equal(
        await evaluateOrigin(options, "https://staging.example.com"),
        true,
      );
      assert.equal(
        await evaluateOrigin(options, "https://unlisted.example.com"),
        false,
      );
    }
  });
});

describe("Express CORS middleware HTTP behavior", () => {
  it("omits Access-Control-Allow-Origin for localhost in production and sets it for FRONTEND_URL", async () => {
    const app = express();
    app.use(
      cors(
        createCorsOptions({
          NODE_ENV: "production",
          FRONTEND_URL: "https://engram.example.com/",
        }),
      ),
    );
    app.get("/health", (req, res) => res.status(200).json({ ok: true }));

    await withServer(app, async (baseUrl) => {
      const prodRes = await fetch(`${baseUrl}/health`, {
        headers: { Origin: "https://engram.example.com" },
      });
      assert.equal(prodRes.status, 200);
      assert.equal(
        prodRes.headers.get("access-control-allow-origin"),
        "https://engram.example.com",
      );
      assert.equal(
        prodRes.headers.get("access-control-allow-credentials"),
        "true",
      );

      for (const localhostOrigin of DEV_LOCALHOST_ORIGINS) {
        const blockedRes = await fetch(`${baseUrl}/health`, {
          headers: { Origin: localhostOrigin },
        });
        assert.equal(blockedRes.status, 200);
        assert.equal(
          blockedRes.headers.get("access-control-allow-origin"),
          null,
        );

        const preflightRes = await fetch(`${baseUrl}/health`, {
          method: "OPTIONS",
          headers: {
            Origin: localhostOrigin,
            "Access-Control-Request-Method": "POST",
          },
        });
        assert.equal(
          preflightRes.headers.get("access-control-allow-origin"),
          null,
        );
      }

      const noOriginRes = await fetch(`${baseUrl}/health`);
      assert.equal(noOriginRes.status, 200);
      assert.equal(
        noOriginRes.headers.get("access-control-allow-origin"),
        null,
      );
    });
  });

  it("allows localhost origins over HTTP in development", async () => {
    const app = express();
    app.use(
      cors(
        createCorsOptions({
          NODE_ENV: "development",
        }),
      ),
    );
    app.get("/health", (req, res) => res.status(200).json({ ok: true }));

    await withServer(app, async (baseUrl) => {
      for (const localhostOrigin of DEV_LOCALHOST_ORIGINS) {
        const res = await fetch(`${baseUrl}/health`, {
          headers: { Origin: localhostOrigin },
        });
        assert.equal(res.status, 200);
        assert.equal(
          res.headers.get("access-control-allow-origin"),
          localhostOrigin,
        );
        assert.equal(
          res.headers.get("access-control-allow-credentials"),
          "true",
        );
      }
    });
  });

  it("enforces production CORS policy on Backend/index.js app", async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevFrontendUrl = process.env.FRONTEND_URL;
    const prevAllowedOrigins = process.env.ALLOWED_ORIGINS;
    const prevMongoUri = process.env.MONGO_URI;

    process.env.NODE_ENV = "production";
    process.env.FRONTEND_URL = "https://engram.example.com/";
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.MONGO_URI;

    const indexPath = require.resolve("../index");
    delete require.cache[indexPath];

    try {
      const app = require("../index");
      await withServer(app, async (baseUrl) => {
        const allowedRes = await fetch(`${baseUrl}/`, {
          headers: { Origin: "https://engram.example.com" },
        });
        assert.equal(allowedRes.status, 200);
        assert.equal(
          allowedRes.headers.get("access-control-allow-origin"),
          "https://engram.example.com",
        );
        assert.equal(
          allowedRes.headers.get("access-control-allow-credentials"),
          "true",
        );

        const blockedRes = await fetch(`${baseUrl}/`, {
          headers: { Origin: "http://localhost:5173" },
        });
        assert.equal(blockedRes.status, 200);
        assert.equal(
          blockedRes.headers.get("access-control-allow-origin"),
          null,
        );
      });
    } finally {
      delete require.cache[indexPath];
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
      if (prevFrontendUrl === undefined) delete process.env.FRONTEND_URL;
      else process.env.FRONTEND_URL = prevFrontendUrl;
      if (prevAllowedOrigins === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = prevAllowedOrigins;
      if (prevMongoUri === undefined) delete process.env.MONGO_URI;
      else process.env.MONGO_URI = prevMongoUri;
    }
  });
});
