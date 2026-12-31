const groqClient = require("../utils/Client");

const PERSONALITY_KEYS = [
  "Openness",
  "Conscientiousness",
  "Extraversion",
  "Agreeableness",
  "Neuroticism",
  "Relations",
  "Other",
  "Style",
];

const ENTRY_SEPARATOR = "\n\n__ENTRY_SEPARATOR__\n\n";
const MAX_EXTRACTION_ENTRIES = 30;
const MAX_EXTRACTION_CHARS = 24000;

function formatEntry(item) {
  const dateLabel = item.date
    ? new Date(item.date).toISOString().slice(0, 10)
    : "undated";
  return `[${dateLabel}]\n${item.text || ""}`;
}

function buildBoundedPromptText(payload) {
  const recentEntries = payload.slice(-MAX_EXTRACTION_ENTRIES);
  const selected = [];
  let remaining = MAX_EXTRACTION_CHARS;

  for (let i = recentEntries.length - 1; i >= 0 && remaining > 0; i -= 1) {
    const formatted = formatEntry(recentEntries[i]);
    const sepCost = selected.length > 0 ? ENTRY_SEPARATOR.length : 0;

    if (formatted.length + sepCost <= remaining) {
      selected.push(formatted);
      remaining -= formatted.length + sepCost;
    } else if (remaining > sepCost) {
      const available = remaining - sepCost;
      selected.push(formatted.slice(0, available));
      remaining = 0;
    } else {
      break;
    }
  }

  return selected.reverse().join(ENTRY_SEPARATOR);
}

function mergePersonality(prev, neu) {
  if (!prev || Object.keys(prev).length === 0) return neu;
  if (!neu || Object.keys(neu).length === 0) return prev;

  const merged = { ...prev };
  for (const key of PERSONALITY_KEYS) {
    const nextDescription = neu[key]?.Description;
    if (typeof nextDescription === "string" && nextDescription.trim().length > 5) {
      merged[key] = { Description: nextDescription.trim() };
    }
  }
  return merged;
}

async function extractPersonalityFromEntries(payload, apiKey) {
  if (!Array.isArray(payload) || payload.length === 0) {
    throw new Error("No diary entries to analyze");
  }

  const text = buildBoundedPromptText(payload);

  const systemPrompt = `
You are an AI that extracts personality traits (OCEAN model) from dated diary entries.
Each entry is a PAST moment, not the present. Describe how this person tends to think and feel, not a plot summary of what they did on a given day.
Later entries represent more recent self-description and should weigh more when they conflict with older ones.

Analyze the text and return a JSON object.

STRICT RULES:
1. Output PURE JSON only.
2. Schema:
{
  "Openness": { "Description": "..." },
  "Conscientiousness": { "Description": "..." },
  "Extraversion": { "Description": "..." },
  "Agreeableness": { "Description": "..." },
  "Neuroticism": { "Description": "..." },
  "Relations": { "Description": "..." },
  "Other": { "Description": "..." },
  "Style": { "Description": "How this person writes: sentence length, slang, formality, emotional tone, typical phrases." }
}
3. Descriptions must be specific to this person, not generic trait definitions.
4. Style must be usable as a speaking guide for a digital twin.
`;

  return groqClient.callGroqJSON(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: text },
    ],
    apiKey,
  );
}

module.exports = {
  extractPersonalityFromEntries,
  mergePersonality,
  buildBoundedPromptText,
  PERSONALITY_KEYS,
  MAX_EXTRACTION_ENTRIES,
  MAX_EXTRACTION_CHARS,
};
