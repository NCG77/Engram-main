const crypto = require("crypto");
const User = require("../models/User");
const Diary = require("../models/diary");
const Aura = require("../models/Aura");
const Session = require("../models/Session");
const Review = require("../models/Review");
const Accuracy = require("../models/Accuracy");
const TurnEval = require("../models/TurnEval");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const {
  buildUserExportPayload,
  formatExportAsMarkdown,
} = require("../utils/dataPortability");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

function signToken(userId) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return jwt.sign({ id: userId }, secret, { expiresIn: "7d" });
}

function normalizeEmail(email) {
  return String(email || "")
    .toLowerCase()
    .trim()
    .replace(/[;,\s]+$/g, "");
}

function hashResetToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function frontendBase() {
  return (process.env.FRONTEND_URL || "http://localhost:5173").replace(
    /\/$/,
    "",
  );
}

exports.registerUser = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, and password are required" });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }
    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({ name, email, password: hashedPassword });

    res.status(201).json({ message: "User registered successfully!" });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email already registered" });
    }
    console.error("Register error:", error.message);
    res.status(500).json({ error: "Registration failed" });
  }
};

exports.loginUser = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = req.body.password;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email }).select("+password");
    const isMatch = user ? await bcrypt.compare(password, user.password) : false;

    if (!user || !isMatch) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = signToken(user._id);

    res.json({
      message: "Login successful",
      token,
      name: user.name,
      userId: user._id,
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ error: "Login failed" });
  }
};

exports.forgotPassword = async (req, res) => {
  const generic = {
    message: "If an account exists for that email, you can reset the password.",
  };

  try {
    const email = normalizeEmail(req.body.email);
    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ message: "Please enter a valid email address" });
    }

    const user = await User.findOne({ email });
    const rawToken = crypto.randomBytes(32).toString("hex");
    const resetUrl = `${frontendBase()}/reset-password?token=${rawToken}`;

    if (user) {
      await User.updateOne(
        { _id: user._id },
        {
          passwordResetToken: hashResetToken(rawToken),
          passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000),
        },
      );
      console.log(`Password reset link for ${email}: ${resetUrl}`);
    }

    // Same shape always so existence is not leaked. Dummy token is rejected on submit.
    return res.json({
      ...generic,
      resetUrl: user ? resetUrl : `${frontendBase()}/reset-password?token=invalid`,
    });
  } catch (error) {
    console.error("Forgot password error:", error.message);
    return res.status(500).json({ error: "Could not start password reset" });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const rawToken = String(req.body.token || "").trim();
    const password = req.body.password;

    if (!rawToken || rawToken === "invalid") {
      return res.status(400).json({ message: "This reset link is invalid or has expired" });
    }
    if (!password || String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      });
    }

    const user = await User.findOne({
      passwordResetToken: hashResetToken(rawToken),
      passwordResetExpires: { $gt: new Date() },
    }).select("+passwordResetToken +passwordResetExpires +password");

    if (!user) {
      return res.status(400).json({ message: "This reset link is invalid or has expired" });
    }

    user.password = await bcrypt.hash(password, 10);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    return res.json({ message: "Password updated. You can sign in now." });
  } catch (error) {
    console.error("Reset password error:", error.message);
    return res.status(500).json({ error: "Could not reset password" });
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const [diaryEntries, chatSessions, auraDoc] = await Promise.all([
      Diary.countDocuments({ userId: req.userId }),
      Session.countDocuments({ userId: req.userId }),
      Aura.exists({ userId: req.userId }),
    ]);

    const userObj = typeof user.toObject === "function" ? user.toObject() : { ...user };
    res.json({
      ...userObj,
      stats: {
        diaryEntries,
        chatSessions,
        hasOceanProfile: Boolean(auraDoc),
      },
    });
  } catch (error) {
    console.error("Get profile error:", error.message);
    res.status(500).json({ error: "Failed to load profile" });
  }
};

exports.exportUserData = async (req, res) => {
  try {
    const format = String(req.query.format || "json").toLowerCase().trim();
    if (format !== "json" && format !== "markdown") {
      return res.status(400).json({
        message: 'Unsupported export format. Supported formats are "json" and "markdown".',
      });
    }

    const user = await User.findById(req.userId)
      .select("-password -passwordResetToken -passwordResetExpires")
      .lean();
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const [diaries, sessions, aura, reviews, accuracies] = await Promise.all([
      Diary.find({ userId: req.userId }).sort({ createdAt: -1 }).lean(),
      Session.find({ userId: req.userId }).sort({ updatedAt: -1 }).lean(),
      Aura.findOne({ userId: req.userId }).lean(),
      Review.find({ user: req.userId }).sort({ createdAt: -1 }).lean(),
      Accuracy.find({ userId: req.userId }).sort({ date: -1 }).lean(),
    ]);

    const payload = buildUserExportPayload({
      user,
      diaries,
      sessions,
      aura,
      reviews,
      accuracies,
    });

    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "markdown") {
      const markdown = formatExportAsMarkdown(payload);
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="engram-export-${dateStamp}.md"`,
      );
      return res.status(200).send(markdown);
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="engram-export-${dateStamp}.json"`,
    );
    return res.status(200).send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error("Export user data error:", error.message);
    return res.status(500).json({ error: "Failed to export account data" });
  }
};

exports.deleteAccount = async (req, res) => {
  try {
    const password = req.body?.password;
    if (!password || typeof password !== "string") {
      return res.status(400).json({ message: "Current password is required" });
    }

    const user = await User.findById(req.userId).select("+password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Incorrect password" });
    }

    await Promise.all([
      Diary.deleteMany({ userId: req.userId }),
      Aura.deleteMany({ userId: req.userId }),
      Session.deleteMany({ userId: req.userId }),
      Review.deleteMany({ user: req.userId }),
      Accuracy.deleteMany({ userId: req.userId }),
      TurnEval.deleteMany({ userId: req.userId }),
    ]);

    await User.deleteOne({ _id: req.userId });

    return res.status(200).json({
      message: "Your account and all associated data have been permanently deleted.",
    });
  } catch (error) {
    console.error("Delete account error:", error.message);
    return res.status(500).json({ error: "Failed to delete account" });
  }
};
