const Session = require("../models/Session");
const { isValidObjectId } = require("./date");

const SESSION_NOT_FOUND_ERROR = "Session not found or unauthorized.";

/**
 * Validates an optional sessionId for ObjectId format and ownership by userId.
 *
 * Returns:
 * - { valid: true, sessionId: undefined } when sessionId is omitted, null, or ""
 * - { valid: true, sessionId } when sessionId is a valid ObjectId owned by userId
 * - { valid: false } when sessionId is malformed, non-string, or not owned by userId
 */
async function validateOwnedSessionId(sessionId, userId) {
  if (sessionId === undefined || sessionId === null || sessionId === "") {
    return { valid: true, sessionId: undefined };
  }

  if (typeof sessionId !== "string" || !isValidObjectId(sessionId) || !userId) {
    return { valid: false };
  }

  const ownedSession = await Session.exists({ _id: sessionId, userId });
  if (!ownedSession) {
    return { valid: false };
  }

  return { valid: true, sessionId };
}

module.exports = {
  SESSION_NOT_FOUND_ERROR,
  validateOwnedSessionId,
};
