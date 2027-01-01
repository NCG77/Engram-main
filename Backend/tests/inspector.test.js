const test = require("node:test");
const assert = require("node:assert/strict");
const Aura = require("../models/Aura");
const {
  patchAura,
  validatePersonalityPatch,
  MAX_TRAIT_DESCRIPTION_LENGTH,
} = require("../controllers/auracontroller");
const { sanitizeRetrievedMemories } = require("../controllers/chatcontroller");

function createMockRes() {
  return {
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
}

test("validatePersonalityPatch accepts nested and flat trait updates", () => {
  const nested = validatePersonalityPatch({
    personality: {
      Style: { Description: "  Short candid sentences with dry humor.  " },
      Relations: "Values honest, low-drama friendships.",
    },
  });
  assert.equal(nested.error, undefined);
  assert.deepEqual(nested.setFields, {
    "personality.Style.Description": "Short candid sentences with dry humor.",
    "personality.Relations.Description": "Values honest, low-drama friendships.",
  });

  const flat = validatePersonalityPatch({
    Openness: { Description: "Curious about outdoor routes and gear." },
  });
  assert.equal(flat.error, undefined);
  assert.deepEqual(flat.setFields, {
    "personality.Openness.Description": "Curious about outdoor routes and gear.",
  });
});

test("validatePersonalityPatch rejects unknown keys, empty payloads, and oversized descriptions", () => {
  const unknownTrait = validatePersonalityPatch({
    personality: { UnknownTrait: { Description: "Nope" } },
  });
  assert.match(unknownTrait.error, /Unknown personality trait/);

  const unknownTopLevel = validatePersonalityPatch({
    personality: { Style: "Ok" },
    extra: true,
  });
  assert.match(unknownTopLevel.error, /Unknown field/);

  const empty = validatePersonalityPatch({ personality: {} });
  assert.match(empty.error, /at least one personality trait/);

  const tooLong = validatePersonalityPatch({
    personality: {
      Style: { Description: "x".repeat(MAX_TRAIT_DESCRIPTION_LENGTH + 1) },
    },
  });
  assert.match(tooLong.error, /at most 600 characters/);

  const badType = validatePersonalityPatch({
    personality: { Style: { Description: 42 } },
  });
  assert.match(badType.error, /must be a string/);
});

test("patchAura persists validated trait updates via Aura.findOneAndUpdate", async () => {
  const originalFindOneAndUpdate = Aura.findOneAndUpdate;
  let capturedFilter = null;
  let capturedUpdate = null;

  Aura.findOneAndUpdate = async (filter, update) => {
    capturedFilter = filter;
    capturedUpdate = update;
    return {
      userId: filter.userId,
      personality: {
        Style: { Description: "Speaks in short candid sentences." },
      },
    };
  };

  try {
    const req = {
      userId: "user-123",
      body: {
        personality: {
          Style: { Description: "Speaks in short candid sentences." },
        },
      },
    };
    const res = createMockRes();
    await patchAura(req, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(capturedFilter, { userId: "user-123" });
    assert.deepEqual(capturedUpdate, {
      $set: {
        "personality.Style.Description": "Speaks in short candid sentences.",
      },
    });
    assert.equal(
      res.body.personality.Style.Description,
      "Speaks in short candid sentences.",
    );
  } finally {
    Aura.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("patchAura returns 404 when user has no Aura document", async () => {
  const originalFindOneAndUpdate = Aura.findOneAndUpdate;
  Aura.findOneAndUpdate = async () => null;

  try {
    const req = {
      userId: "missing-user",
      body: { personality: { Other: "Reflective." } },
    };
    const res = createMockRes();
    await patchAura(req, res);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.error, "No personality found");
  } finally {
    Aura.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("sanitizeRetrievedMemories strips internal ranking fields and keeps metadata", () => {
  const sanitized = sanitizeRetrievedMemories([
    {
      id: "6610a",
      title: "Ridge Trail Solo Walk",
      date: "2026-10-14T06:40:00.000Z",
      text: "06:40 start. Fog lifted at 1,400m.",
      score: 0.8812345,
      relevance: 0.91,
      recency: 0.82,
      userId: "should-not-leak",
    },
  ]);

  assert.deepEqual(sanitized, [
    {
      id: "6610a",
      title: "Ridge Trail Solo Walk",
      date: "2026-10-14T06:40:00.000Z",
      text: "06:40 start. Fog lifted at 1,400m.",
      score: 0.8812,
    },
  ]);
  assert.deepEqual(sanitizeRetrievedMemories(null), []);
});
