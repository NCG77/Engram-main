const express = require("express");
const authenticateUser = require("../middleware/authmiddleware");
const { expensiveApiLimiter } = require("../middleware/rateLimiter");
const { updateAura, getAura } = require("../controllers/auracontroller");

const router = express.Router();

router.get("/", authenticateUser, getAura);
router.post("/update", authenticateUser, expensiveApiLimiter, updateAura);

module.exports = router;
