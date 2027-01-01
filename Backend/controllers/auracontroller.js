const Aura = require("../models/Aura");
const Diary = require("../models/diary");
const {
  updateAuraForUser,
  isAuraSyncing,
} = require("../services/auraService");

const getAura = async (req, res) => {
  try {
    const aura = await Aura.findOne({ userId: req.userId });
    if (aura && aura.personality) {
      const auraObj =
        typeof aura.toObject === "function" ? aura.toObject() : aura;
      return res.status(200).json({ ...auraObj, status: "ready" });
    }

    const syncing = isAuraSyncing(req.userId);
    const diaryCount = await Diary.countDocuments({ userId: req.userId });

    if (syncing) {
      return res.status(200).json({
        status: "syncing",
        diaryCount,
        personality: null,
      });
    }

    if (diaryCount === 0) {
      return res.status(200).json({
        status: "needs_diary",
        diaryCount: 0,
        personality: null,
      });
    }

    updateAuraForUser(req.userId).catch((err) => {
      console.error("❌ [Aura] Background update failed:", err.message);
    });

    return res.status(200).json({
      status: "syncing",
      diaryCount,
      personality: null,
    });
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

module.exports = { getAura, updateAura };
