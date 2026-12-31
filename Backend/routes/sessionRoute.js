const express = require("express");
const router = express.Router();
const Session = require("../models/Session");
const authMiddleware = require("../middleware/authmiddleware");
const { isValidObjectId } = require("../utils/date");

const ALLOWED_ROLES = new Set(["user", "assistant"]);
const MAX_SESSION_TITLE_LENGTH = 200;
const MAX_SESSION_MESSAGES = 100;
const MAX_MESSAGE_CONTENT_LENGTH = 4000;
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

function validateAndSanitizeMessages(messages) {
  if (!Array.isArray(messages)) {
    return { error: "Messages must be an array." };
  }
  if (messages.length > MAX_SESSION_MESSAGES) {
    return {
      error: `Session cannot exceed ${MAX_SESSION_MESSAGES} messages.`,
    };
  }

  const sanitized = [];
  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    if (
      typeof message.content === "string" &&
      message.content.length > MAX_MESSAGE_CONTENT_LENGTH
    ) {
      return {
        error: `Each message content must be at most ${MAX_MESSAGE_CONTENT_LENGTH} characters.`,
      };
    }
    if (ALLOWED_ROLES.has(message.role) && typeof message.content === "string") {
      sanitized.push({
        role: message.role,
        content: message.content,
      });
    }
  }
  return { messages: sanitized };
}

function validateTitle(title) {
  if (typeof title !== "string") {
    return { error: "Session title must be a string." };
  }
  const trimmed = title.trim();
  if (trimmed.length > MAX_SESSION_TITLE_LENGTH) {
    return {
      error: `Session title must be at most ${MAX_SESSION_TITLE_LENGTH} characters.`,
    };
  }
  return { title: trimmed };
}

router.get("/", authMiddleware, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const sessions = await Session.find({ userId: req.userId })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit);
    res.json({ sessions, page, limit });
  } catch (err) {
    console.error("Error fetching sessions:", err);
    res.status(500).json({ error: "Failed to fetch chat history." });
  }
});

router.post("/", authMiddleware, async (req, res) => {
  try {
    const { title, messages, tokens } = req.body;

    let validatedTitle = "New Chat";
    if (title !== undefined && title !== null) {
      const titleResult = validateTitle(title);
      if (titleResult.error) {
        return res.status(400).json({ error: titleResult.error });
      }
      validatedTitle = titleResult.title || "New Chat";
    }

    let validatedMessages = [];
    if (messages !== undefined && messages !== null) {
      const messagesResult = validateAndSanitizeMessages(messages);
      if (messagesResult.error) {
        return res.status(400).json({ error: messagesResult.error });
      }
      validatedMessages = messagesResult.messages;
    }

    const newSession = await Session.create({
      userId: req.userId,
      title: validatedTitle,
      messages: validatedMessages,
      tokens: Number(tokens) > 0 ? Number(tokens) : 0,
    });

    res.status(201).json(newSession);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: "Invalid session payload." });
    }
    console.error("Error creating session:", err);
    res.status(500).json({ error: "Failed to create new session." });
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
      const messagesResult = validateAndSanitizeMessages(messages);
      if (messagesResult.error) {
        return res.status(400).json({ error: messagesResult.error });
      }
      update.messages = messagesResult.messages;
    }
    if (tokens !== undefined) {
      update.tokens = Number(tokens) > 0 ? Number(tokens) : 0;
    }
    if (title !== undefined) {
      const titleResult = validateTitle(title);
      if (titleResult.error) {
        return res.status(400).json({ error: titleResult.error });
      }
      if (titleResult.title) {
        update.title = titleResult.title;
      }
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ error: "No valid fields to update." });
    }

    const updatedSession = await Session.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: update },
      { new: true, runValidators: true },
    );

    if (!updatedSession) {
      return res
        .status(404)
        .json({ error: "Session not found or unauthorized." });
    }

    res.json(updatedSession);
  } catch (err) {
    if (err.name === "ValidationError") {
      return res.status(400).json({ error: "Invalid session payload." });
    }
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
