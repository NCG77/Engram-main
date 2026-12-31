const Diary = require("../models/diary");
const Aura = require("../models/Aura");
const extractor = require("../TextExtraction/Extractor");

const MAX_ENTRIES_PER_UPDATE = 20;
const MAX_CHARS_PER_UPDATE = 12000;

const FALLBACK_PERSONALITY = {
  Openness: { Description: "Curious and open to new experiences." },
  Conscientiousness: { Description: "Thoughtful and organized." },
  Extraversion: { Description: "Balanced energy levels." },
  Agreeableness: { Description: "Friendly and cooperative." },
  Neuroticism: { Description: "Generally calm and stable." },
  Relations: { Description: "Values personal connections." },
  Other: { Description: "Generated via fallback system." },
  Style: { Description: "Speaks in short, personal first-person sentences." },
};

const inFlight = new Map();

function selectDiaryBatch(recentDiaries, maxChars = MAX_CHARS_PER_UPDATE) {
  const selected = [];
  let totalChars = 0;

  for (const entry of recentDiaries) {
    const content = String(entry.content || "");
    if (selected.length === 0) {
      const boundedContent =
        content.length > maxChars ? content.slice(0, maxChars) : content;
      selected.push({
        content: boundedContent,
        createdAt: entry.createdAt,
      });
      totalChars += boundedContent.length;
      continue;
    }

    if (totalChars + content.length > maxChars) {
      break;
    }

    selected.push({
      content,
      createdAt: entry.createdAt,
    });
    totalChars += content.length;
  }

  return selected.sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
}

async function updateAuraForUser(userId) {
  const key = String(userId);
  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const job = (async () => {
    const previous = await Aura.findOne({ userId });

    const diaryQuery = { userId };
    if (previous?.lastAnalyzedDiaryAt) {
      diaryQuery.createdAt = { $gt: previous.lastAnalyzedDiaryAt };
    }

    const recentDiaries = await Diary.find(diaryQuery)
      .sort({ createdAt: -1 })
      .limit(MAX_ENTRIES_PER_UPDATE)
      .select("content createdAt")
      .lean();

    if (!recentDiaries.length) {
      return previous || null;
    }

    const batch = selectDiaryBatch(recentDiaries, MAX_CHARS_PER_UPDATE);
    const latestDiaryAt = batch[batch.length - 1]?.createdAt || null;

    const payload = batch.map((entry) => ({
      text: entry.content,
      date: entry.createdAt,
    }));

    const apiKey = process.env.API || process.env.GROQ_API_KEY;

    let extracted;
    let usedFallback = false;
    try {
      extracted = await extractor.extractPersonalityFromEntries(
        payload,
        apiKey,
      );
    } catch (err) {
      console.error("❌ [Aura] Extraction failed:", err.message);
      if (previous) {
        return previous;
      }
      extracted = FALLBACK_PERSONALITY;
      usedFallback = true;
    }

    const previousPersonality =
      typeof previous?.personality?.toObject === "function"
        ? previous.personality.toObject()
        : previous?.personality;

    const personality =
      extractor.mergePersonality(previousPersonality, extracted) ||
      extracted ||
      FALLBACK_PERSONALITY;

    const updateFields = { personality };
    if (!usedFallback && latestDiaryAt) {
      updateFields.lastAnalyzedDiaryAt = new Date(latestDiaryAt);
    }

    return Aura.findOneAndUpdate({ userId }, updateFields, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
  })().finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, job);
  return job;
}

module.exports = {
  updateAuraForUser,
  selectDiaryBatch,
  FALLBACK_PERSONALITY,
  MAX_ENTRIES_PER_UPDATE,
  MAX_CHARS_PER_UPDATE,
};
