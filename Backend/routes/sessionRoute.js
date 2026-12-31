const express = require("express");
const router = express.Router();
const Session = require("../models/Session");
const authMiddleware = require("../middleware/authmiddleware");
const { isValidObjectId } = require("../utils/date");

const ALLOWED_ROLES = new Set(["user", "assistant"]);

function sanitizeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(
      (message) =>
        message &&
        ALLOWED_ROLES.has(message.role) &&
        typeof message.content === "string",
    )
    .map((message) => ({
      role: message.role,
      content: message.content,
    }));
}

router.get("/", authMiddleware, async (req, res) => {
  try {
    const sessions = await Session.find({ userId: req.userId })
      .select("-messages")
      .sort({ updatedAt: -1 })
      .lean();
    res.json({ sessions });
  } catch (err) {
    console.error("Error fetching sessions:", err);
    res.status(500).json({ error: "Failed to fetch chat history." });
  }
});

router.get("/:id", authMiddleware, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    const session = await Session.findOne({
      _id: req.params.id,
      userId: req.userId,
    }).lean();

    if (!session) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    res.json(session);
  } catch (err) {
    console.error("Error fetching session:", err);
    res.status(500).json({ error: "Failed to fetch session." });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  try {
    const { title, messages, tokens } = req.body;

    const newSession = await Session.create({
      userId: req.userId,
      title: title || "New Chat",
      messages: sanitizeMessages(messages),
      tokens: Number(tokens) > 0 ? Number(tokens) : 0,
    });

    res.status(201).json(newSession);
  } catch (err) {
    console.error("Error creating session:", err);
    res.status(500).json({ error: "Failed to create new session." });
  }
});

router.post("/:id/messages", authMiddleware, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    const { messages, tokens } = req.body;
    const sanitized = sanitizeMessages(messages);

    if (sanitized.length === 0) {
      return res
        .status(400)
        .json({ error: "At least one valid message is required." });
    }

    const setUpdate = { updatedAt: new Date() };
    if (tokens !== undefined) {
      setUpdate.tokens = Number(tokens) > 0 ? Number(tokens) : 0;
    }

    const updatedSession = await Session.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      {
        $push: { messages: { $each: sanitized } },
        $set: setUpdate,
      },
      { new: true },
    )
      .select("_id title tokens updatedAt")
      .lean();

    if (!updatedSession) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    res.json({
      _id: updatedSession._id,
      title: updatedSession.title,
      tokens: updatedSession.tokens,
      updatedAt: updatedSession.updatedAt,
    });
  } catch (err) {
    console.error("Error appending session messages:", err);
    res.status(500).json({ error: "Failed to append messages to session." });
  }
});

router.put("/:id", authMiddleware, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "Session not found or unauthorized." });
    }

    const { messages, tokens, title } = req.body;
    const update = {};

    if (messages !== undefined) {
      update.messages = sanitizeMessages(messages);
    }
    if (tokens !== undefined) {
      update.tokens = Number(tokens) > 0 ? Number(tokens) : 0;
    }
    if (title) {
      update.title = title;
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: "No valid fields to update." });
    }

    const includeMessages = req.query.includeMessages === "true";
    let query = Session.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: update },
      { new: true },
    );

    if (!includeMessages) {
      query = query.select("-messages");
    }

    const updatedSession = await query.lean();

    if (!updatedSession) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    res.json(updatedSession);
  } catch (err) {
    console.error("Error updating session:", err);
    res.status(500).json({ error: "Failed to update session." });
  }
});

router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ error: "Session not found or unauthorized." });
    }

    const deletedSession = await Session.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deletedSession) {
      return res.status(404).json({ error: "Session not found or unauthorized." });
    }
    res.json({ message: "Session deleted successfully!" });
  } catch (err) {
    console.error("Error deleting session", err);
    res.status(500).json({ error: "Failed to delete session" });
  }
});

module.exports = router;
