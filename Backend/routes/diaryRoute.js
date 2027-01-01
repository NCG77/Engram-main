const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  createDiaryEntry,
  getDiaryEntries,
  importDiaryEntries,
} = require("../controllers/diaryController");
const authenticateUser = require("../middleware/authmiddleware");

const router = express.Router();

const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many import requests, please try again later" },
});

router.post("/create", authenticateUser, createDiaryEntry);
router.post("/import", authenticateUser, importLimiter, importDiaryEntries);
router.get("/", authenticateUser, getDiaryEntries);

module.exports = router;
