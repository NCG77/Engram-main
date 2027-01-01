const Diary = require("../models/diary");
const Aura = require("../models/Aura");
const { updateAuraForUser } = require("../services/auraService");
const { isValidObjectId } = require("../utils/date");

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

const updateDiaryEntry = async (req, res) => {
  const userId = req.userId;
  const { id } = req.params;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!isValidObjectId(id)) {
    return res.status(404).json({ error: "Diary entry not found" });
  }

  const title = String(req.body?.title || "").trim() || "Untitled";
  const content = String(req.body?.content || "").trim();

  if (!content) {
    return res.status(400).json({ error: "Content is required" });
  }

  try {
    const updatedEntry = await Diary.findOneAndUpdate(
      { _id: id, userId },
      { $set: { title, content } },
      { new: true },
    );

    if (!updatedEntry) {
      return res.status(404).json({ error: "Diary entry not found" });
    }

    updateAuraForUser(userId).catch((err) => {
      console.error("❌ [Aura] Background update failed:", err.message);
    });

    res.status(200).json({ diaryEntry: updatedEntry });
  } catch (err) {
    console.error("Error updating diary:", err);
    res.status(500).json({ error: "Failed to update entry" });
  }
};

const deleteDiaryEntry = async (req, res) => {
  const userId = req.userId;
  const { id } = req.params;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  if (!isValidObjectId(id)) {
    return res.status(404).json({ error: "Diary entry not found" });
  }

  try {
    const deletedEntry = await Diary.findOneAndDelete({ _id: id, userId });

    if (!deletedEntry) {
      return res.status(404).json({ error: "Diary entry not found" });
    }

    const remainingCount = await Diary.countDocuments({ userId });
    if (remainingCount === 0) {
      await Aura.deleteOne({ userId });
    } else {
      updateAuraForUser(userId).catch((err) => {
        console.error("❌ [Aura] Background update failed:", err.message);
      });
    }

    res.status(200).json({
      message: "Diary entry deleted successfully",
      deletedId: id,
    });
  } catch (err) {
    console.error("Error deleting diary:", err);
    res.status(500).json({ error: "Failed to delete entry" });
  }
};

module.exports = {
  createDiaryEntry,
  getDiaryEntries,
  updateDiaryEntry,
  deleteDiaryEntry,
};
