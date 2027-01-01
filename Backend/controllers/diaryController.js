const Diary = require("../models/diary");
const { updateAuraForUser } = require("../services/auraService");
const {
  ImportValidationError,
  parseJournalImport,
  buildEntryFingerprint,
} = require("../utils/dataPortability");

const createDiaryEntry = async (req, res) => {
  const userId = req.userId;
  const title = String(req.body.title || "").trim() || "Untitled";
  const content = String(req.body.content || "").trim();

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!content) {
    return res.status(400).json({ error: "Content is required" });
  }

  try {
    const savedEntry = await Diary.create({ userId, title, content });
    console.log(`📔 [Diary] Entry saved: "${title}"`);

    updateAuraForUser(userId).catch((err) => {
      console.error("❌ [Aura] Background update failed:", err.message);
    });

    res.status(201).json({ diaryEntry: savedEntry });
  } catch (err) {
    console.error("Error saving diary:", err);
    res.status(500).json({ error: "Failed to save entry" });
  }
};

const getDiaryEntries = async (req, res) => {
  try {
    const entries = await Diary.find({ userId: req.userId }).sort({
      createdAt: -1,
    });
    res.status(200).json(entries);
  } catch (error) {
    console.error("Error fetching diaries:", error);
    res.status(500).json({ error: "Failed to fetch entries" });
  }
};

const importDiaryEntries = async (req, res) => {
  const userId = req.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { entries: parsedEntries, detectedFormat } = parseJournalImport({
      content: req.body?.content,
      format: req.body?.format,
      entries: req.body?.entries,
      filename: req.body?.filename,
    });

    const existingEntries = await Diary.find({ userId })
      .select("title content createdAt")
      .lean();

    const exactFingerprints = new Set();
    const contentFingerprints = new Set();
    for (const existing of existingEntries) {
      exactFingerprints.add(buildEntryFingerprint(existing, true));
      contentFingerprints.add(buildEntryFingerprint(existing, false));
    }

    const docsToInsert = [];
    let skippedCount = 0;

    for (const entry of parsedEntries) {
      const hasTimestamp = Boolean(entry.createdAt);
      const key = buildEntryFingerprint(entry, hasTimestamp);

      if (hasTimestamp) {
        if (exactFingerprints.has(key)) {
          skippedCount += 1;
          continue;
        }
        exactFingerprints.add(key);
        contentFingerprints.add(buildEntryFingerprint(entry, false));
      } else {
        if (contentFingerprints.has(key)) {
          skippedCount += 1;
          continue;
        }
        contentFingerprints.add(key);
      }

      const doc = {
        userId,
        title: entry.title || "Untitled",
        content: entry.content,
      };
      if (entry.createdAt) {
        doc.createdAt = entry.createdAt;
        doc.updatedAt = entry.createdAt;
      }
      docsToInsert.push(doc);
    }

    if (docsToInsert.length > 0) {
      await Diary.insertMany(docsToInsert, { ordered: true });
      updateAuraForUser(userId).catch((err) => {
        console.error("❌ [Aura] Background update after import failed:", err.message);
      });
    }

    const importedCount = docsToInsert.length;
    return res.status(200).json({
      format: detectedFormat,
      totalParsed: parsedEntries.length,
      importedCount,
      skippedCount,
      message:
        importedCount > 0
          ? `Imported ${importedCount} ${importedCount === 1 ? "entry" : "entries"}${skippedCount > 0 ? ` (${skippedCount} ${skippedCount === 1 ? "duplicate" : "duplicates"} skipped)` : ""}.`
          : `No new entries imported (${skippedCount} ${skippedCount === 1 ? "duplicate" : "duplicates"} skipped).`,
    });
  } catch (err) {
    if (err instanceof ImportValidationError) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    console.error("Error importing diaries:", err);
    return res.status(500).json({ error: "Failed to import diary entries" });
  }
};

module.exports = {
  createDiaryEntry,
  getDiaryEntries,
  importDiaryEntries,
};
