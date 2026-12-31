const Diary = require("../models/diary");
const { updateAuraForUser } = require("../services/auraService");

const MAX_DIARY_TITLE_LENGTH = 200;
const MAX_DIARY_CONTENT_LENGTH = 10000;
const DEFAULT_PAGE_LIMIT = 50;
const MAX_PAGE_LIMIT = 50;

function parsePagination(query) {
  const rawPage = Number.parseInt(query?.page, 10);
  const rawLimit = Number.parseInt(query?.limit, 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, MAX_PAGE_LIMIT)
      : DEFAULT_PAGE_LIMIT;
  return { page, limit, skip: (page - 1) * limit };
}

const createDiaryEntry = async (req, res) => {
  const userId = req.userId;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const rawTitle = req.body?.title;
  const rawContent = req.body?.content;

  if (
    rawTitle !== undefined &&
    rawTitle !== null &&
    typeof rawTitle !== "string"
  ) {
    return res.status(400).json({ error: "Title must be a string" });
  }
  if (typeof rawContent !== "string") {
    return res.status(400).json({ error: "Content is required" });
  }

  const title = (rawTitle || "").trim() || "Untitled";
  const content = rawContent.trim();

  if (title.length > MAX_DIARY_TITLE_LENGTH) {
    return res.status(400).json({
      error: `Title must be at most ${MAX_DIARY_TITLE_LENGTH} characters`,
    });
  }
  if (!content) {
    return res.status(400).json({ error: "Content is required" });
  }
  if (content.length > MAX_DIARY_CONTENT_LENGTH) {
    return res.status(400).json({
      error: `Content must be at most ${MAX_DIARY_CONTENT_LENGTH} characters`,
    });
  }

  try {
    const savedEntry = await Diary.create({ userId, title, content });
    console.log(`📔 [Diary] Entry saved: "${title}"`);

    updateAuraForUser(userId).catch((err) => {
      console.error("❌ [Aura] Background update failed:", err.message);
    });

    res.status(201).json({ diaryEntry: savedEntry });
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: "Invalid diary entry payload" });
    }
    console.error("Error saving diary:", err);
    res.status(500).json({ error: "Failed to save entry" });
  }
};

const getDiaryEntries = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const entries = await Diary.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);
    res.set("X-Page", String(page));
    res.set("X-Limit", String(limit));
    res.status(200).json(entries);
  } catch (error) {
    console.error("Error fetching diaries:", error);
    res.status(500).json({ error: "Failed to fetch entries" });
  }
};

module.exports = {
  createDiaryEntry,
  getDiaryEntries,
  MAX_DIARY_TITLE_LENGTH,
  MAX_DIARY_CONTENT_LENGTH,
  MAX_PAGE_LIMIT,
};
