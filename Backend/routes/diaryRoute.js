const express = require("express");
const {
  createDiaryEntry,
  getDiaryEntries,
  updateDiaryEntry,
  deleteDiaryEntry,
} = require("../controllers/diaryController");
const authenticateUser = require("../middleware/authmiddleware");

const router = express.Router();

router.post("/create", authenticateUser, createDiaryEntry);
router.get("/", authenticateUser, getDiaryEntries);
router.put("/:id", authenticateUser, updateDiaryEntry);
router.delete("/:id", authenticateUser, deleteDiaryEntry);

module.exports = router;
