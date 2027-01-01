const express = require("express");
const router = express.Router();
const Accuracy = require("../models/Accuracy");
const authenticateUser = require("../middleware/authmiddleware");
const { defaultAccuracyResponse } = require("../controllers/accuracyservice");

router.get("/", authenticateUser, async (req, res) => {
  try {
    const latest = await Accuracy.findOne({ userId: req.userId }).sort({
      date: -1,
    });
    res.json(latest || defaultAccuracyResponse());
  } catch (err) {
    console.error("Accuracy fetch error:", err);
    res.status(500).json({ error: "Failed to load accuracy" });
  }
});

module.exports = router;
