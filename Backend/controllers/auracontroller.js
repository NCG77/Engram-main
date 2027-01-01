const Aura = require("../models/Aura");
const { updateAuraForUser } = require("../services/auraService");

const ALLOWED_TRAITS = [
  "Openness",
  "Conscientiousness",
  "Extraversion",
  "Agreeableness",
  "Neuroticism",
  "Relations",
  "Other",
  "Style",
];
const ALLOWED_TRAIT_SET = new Set(ALLOWED_TRAITS);
const MAX_TRAIT_DESCRIPTION_LENGTH = 600;

function validatePersonalityPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Request body must be a JSON object." };
  }

  let rawTraits;
  if (Object.prototype.hasOwnProperty.call(body, "personality")) {
    const extraKeys = Object.keys(body).filter((key) => key !== "personality");
    if (extraKeys.length > 0) {
      return { error: `Unknown field: ${extraKeys[0]}` };
    }
    if (
      !body.personality ||
      typeof body.personality !== "object" ||
      Array.isArray(body.personality)
    ) {
      return { error: "personality must be an object of trait updates." };
    }
    rawTraits = body.personality;
  } else {
    rawTraits = body;
  }

  const keys = Object.keys(rawTraits);
  if (keys.length === 0) {
    return { error: "Provide at least one personality trait to update." };
  }

  const setFields = {};
  for (const key of keys) {
    if (!ALLOWED_TRAIT_SET.has(key)) {
      return { error: `Unknown personality trait: ${key}` };
    }

    const rawValue = rawTraits[key];
    let description;
    if (typeof rawValue === "string") {
      description = rawValue;
    } else if (
      rawValue &&
      typeof rawValue === "object" &&
      !Array.isArray(rawValue)
    ) {
      const valueKeys = Object.keys(rawValue);
      if (
        valueKeys.length !== 1 ||
        valueKeys[0] !== "Description" ||
        typeof rawValue.Description !== "string"
      ) {
        return {
          error: `${key} must be a string or an object with a string Description.`,
        };
      }
      description = rawValue.Description;
    } else {
      return {
        error: `${key} must be a string or an object with a string Description.`,
      };
    }

    const trimmed = description.trim();
    if (trimmed.length > MAX_TRAIT_DESCRIPTION_LENGTH) {
      return {
        error: `${key} description must be at most ${MAX_TRAIT_DESCRIPTION_LENGTH} characters.`,
      };
    }

    setFields[`personality.${key}.Description`] = trimmed;
  }

  return { setFields };
}

const getAura = async (req, res) => {
  try {
    const aura = await Aura.findOne({ userId: req.userId });
    if (!aura) {
      return res.status(404).json({ error: "No personality found" });
    }
    res.json(aura);
  } catch (err) {
    console.error("getAura error:", err);
    res.status(500).json({ error: "Failed to load personality" });
  }
};

const updateAura = async (req, res) => {
  try {
    const auraDoc = await updateAuraForUser(req.userId);
    if (!auraDoc) {
      return res.status(400).json({ error: "No diary entries to analyze." });
    }
    res.status(200).json(auraDoc);
  } catch (err) {
    console.error("❌ updateAura error:", err);
    res.status(500).json({ error: "Failed to update personality" });
  }
};

const patchAura = async (req, res) => {
  try {
    const { setFields, error } = validatePersonalityPatch(req.body);
    if (error) {
      return res.status(400).json({ error });
    }

    const updatedAura = await Aura.findOneAndUpdate(
      { userId: req.userId },
      { $set: setFields },
      { new: true },
    );

    if (!updatedAura) {
      return res.status(404).json({ error: "No personality found" });
    }

    return res.status(200).json(updatedAura);
  } catch (err) {
    console.error("patchAura error:", err);
    return res.status(500).json({ error: "Failed to save personality edits" });
  }
};

module.exports = {
  getAura,
  updateAura,
  patchAura,
  validatePersonalityPatch,
  ALLOWED_TRAITS,
  MAX_TRAIT_DESCRIPTION_LENGTH,
};
