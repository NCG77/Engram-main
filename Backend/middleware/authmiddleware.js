const jwt = require("jsonwebtoken");
const User = require("../models/User");

const authenticateUser = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized: No token provided" });
  }

  const token = authHeader.split(" ")[1];
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error("JWT_SECRET is not configured");
    return res.status(500).json({ message: "Server misconfiguration" });
  }

  try {
    const decoded = jwt.verify(token, secret, { algorithms: ["HS256"] });
    if (
      !decoded?.id ||
      typeof decoded.tokenVersion !== "number" ||
      !Number.isFinite(decoded.tokenVersion)
    ) {
      return res.status(401).json({ message: "Invalid token" });
    }

    const user = await User.findById(decoded.id).select("tokenVersion").lean();
    if (!user) {
      return res.status(401).json({ message: "Invalid token" });
    }

    const currentVersion = user.tokenVersion ?? 0;
    if (decoded.tokenVersion !== currentVersion) {
      return res.status(401).json({ message: "Invalid token" });
    }

    req.userId = decoded.id;
    next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid token" });
  }
};

module.exports = authenticateUser;
