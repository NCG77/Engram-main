const express = require("express");
const {
  createDiaryEntry,
  getDiaryEntries,
} = require("../controllers/diaryController");
const authenticateUser = require("../middleware/authmiddleware");
const { expensiveApiLimiter } = require("../middleware/rateLimiter");

const router = express.Router();

router.post("/create", authenticateUser, expensiveApiLimiter, createDiaryEntry);
router.get("/", authenticateUser, getDiaryEntries);

module.exports = router;
