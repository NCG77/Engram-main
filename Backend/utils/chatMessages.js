const ALLOWED_CHAT_ROLES = new Set(["user", "assistant"]);

function sanitizeChatMessages(
  messages,
  { dropEmpty = false, maxMessages = null, maxContentLength = null } = {},
) {
  if (!Array.isArray(messages)) return [];

  let filtered = messages.filter(
    (message) =>
      message &&
      ALLOWED_CHAT_ROLES.has(message.role) &&
      typeof message.content === "string" &&
      (!dropEmpty || message.content.trim().length > 0),
  );

  if (typeof maxMessages === "number" && maxMessages >= 0) {
    filtered = maxMessages === 0 ? [] : filtered.slice(-maxMessages);
  }

  return filtered.map((message) => ({
    role: message.role,
    content:
      typeof maxContentLength === "number" && maxContentLength >= 0
        ? message.content.slice(0, maxContentLength)
        : message.content,
  }));
}

module.exports = {
  ALLOWED_CHAT_ROLES,
  sanitizeChatMessages,
};
