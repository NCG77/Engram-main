const MAX_IMPORT_BYTES = 900 * 1024; // 900 KB (safely under Express 1 MB JSON limit)
const MAX_IMPORT_ENTRIES = 500;
const MAX_TITLE_LENGTH = 200;

class ImportValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "ImportValidationError";
    this.status = status;
  }
}

function sanitizeUserForExport(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name || "",
    email: user.email || "",
    joinedAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
  };
}

function sanitizePersonalityForExport(aura) {
  if (!aura || !aura.personality) return null;
  const traits = [
    "Openness",
    "Conscientiousness",
    "Extraversion",
    "Agreeableness",
    "Neuroticism",
    "Relations",
    "Other",
    "Style",
  ];
  const personality = {};
  for (const trait of traits) {
    if (aura.personality[trait]?.Description) {
      personality[trait] = {
        Description: aura.personality[trait].Description,
      };
    }
  }
  return {
    updatedAt: aura.updatedAt ? new Date(aura.updatedAt).toISOString() : null,
    traits: personality,
  };
}

function buildUserExportPayload({
  user,
  diaries = [],
  sessions = [],
  aura = null,
  reviews = [],
  accuracies = [],
  exportedAt = new Date(),
}) {
  return {
    exportedAt: new Date(exportedAt).toISOString(),
    account: sanitizeUserForExport(user),
    personality: sanitizePersonalityForExport(aura),
    diaryEntries: diaries.map((entry) => ({
      id: String(entry._id),
      title: entry.title || "Untitled",
      content: entry.content || "",
      createdAt: entry.createdAt ? new Date(entry.createdAt).toISOString() : null,
      updatedAt: entry.updatedAt ? new Date(entry.updatedAt).toISOString() : null,
    })),
    chatSessions: sessions.map((session) => ({
      id: String(session._id),
      title: session.title || "New Chat",
      tokens: Number(session.tokens) || 0,
      createdAt: session.createdAt ? new Date(session.createdAt).toISOString() : null,
      updatedAt: session.updatedAt ? new Date(session.updatedAt).toISOString() : null,
      messages: (session.messages || []).map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
    })),
    reviews: reviews.map((review) => ({
      id: String(review._id),
      sessionId: review.sessionId ? String(review.sessionId) : null,
      overallLikeness:
        review.overallLikeness !== undefined ? review.overallLikeness : null,
      ratings: review.ratings || {},
      thoughtsFeedback: review.thoughtsFeedback || "",
      comments: review.comments || "",
      createdAt: review.createdAt ? new Date(review.createdAt).toISOString() : null,
    })),
    accuracySummaries: accuracies.map((acc) => ({
      id: String(acc._id),
      date: acc.date ? new Date(acc.date).toISOString() : null,
      overallScore: Number(acc.overallScore) || 0,
      breakdown: acc.breakdown || {},
      sampleCounts: acc.sampleCounts || { reviews: 0, turns: 0 },
      method: acc.method || "composite-v1",
    })),
  };
}

function formatIsoDate(value) {
  if (!value) return "Unknown";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "Unknown" : d.toISOString();
}

function formatExportAsMarkdown(payload) {
  const lines = [];
  lines.push("# Engram Personal Data Export");
  lines.push("");
  lines.push(`- **Exported At:** ${formatIsoDate(payload.exportedAt)}`);
  if (payload.account) {
    lines.push(`- **Name:** ${payload.account.name}`);
    lines.push(`- **Email:** ${payload.account.email}`);
    lines.push(`- **Joined:** ${formatIsoDate(payload.account.joinedAt)}`);
  }
  lines.push("");

  // OCEAN Personality Profile
  lines.push("## OCEAN Personality Profile");
  lines.push("");
  if (payload.personality && Object.keys(payload.personality.traits || {}).length > 0) {
    if (payload.personality.updatedAt) {
      lines.push(`_Last updated: ${formatIsoDate(payload.personality.updatedAt)}_`);
      lines.push("");
    }
    for (const [trait, value] of Object.entries(payload.personality.traits)) {
      lines.push(`- **${trait}:** ${value.Description}`);
    }
  } else {
    lines.push("_No OCEAN personality profile generated yet._");
  }
  lines.push("");

  // Diary Entries
  lines.push(`## Diary Entries (${payload.diaryEntries.length})`);
  lines.push("");
  if (payload.diaryEntries.length === 0) {
    lines.push("_No diary entries._");
    lines.push("");
  } else {
    for (const entry of payload.diaryEntries) {
      lines.push(`### ${entry.title || "Untitled"}`);
      lines.push(`_Date: ${formatIsoDate(entry.createdAt)}_`);
      lines.push("");
      lines.push(entry.content || "");
      lines.push("");
      lines.push("---");
      lines.push("");
    }
  }

  // Chat Sessions
  lines.push(`## Chat Sessions (${payload.chatSessions.length})`);
  lines.push("");
  if (payload.chatSessions.length === 0) {
    lines.push("_No chat sessions._");
    lines.push("");
  } else {
    for (const session of payload.chatSessions) {
      lines.push(`### ${session.title || "New Chat"}`);
      lines.push(
        `_Created: ${formatIsoDate(session.createdAt)} | Tokens: ${session.tokens}_`,
      );
      lines.push("");
      if (!session.messages || session.messages.length === 0) {
        lines.push("_No messages in this session._");
        lines.push("");
      } else {
        for (const msg of session.messages) {
          const speaker = msg.role === "assistant" ? "Replica" : "You";
          lines.push(`**${speaker}:** ${msg.content}`);
          lines.push("");
        }
      }
      lines.push("---");
      lines.push("");
    }
  }

  // Reviews
  lines.push(`## Reviews (${payload.reviews.length})`);
  lines.push("");
  if (payload.reviews.length === 0) {
    lines.push("_No reviews submitted._");
    lines.push("");
  } else {
    for (const review of payload.reviews) {
      lines.push(`### Review (${formatIsoDate(review.createdAt)})`);
      if (review.overallLikeness !== null && review.overallLikeness !== undefined) {
        lines.push(`- **Overall Likeness:** ${review.overallLikeness}/10`);
      }
      const ratingPairs = Object.entries(review.ratings || {}).filter(
        ([, val]) => val !== undefined && val !== null,
      );
      if (ratingPairs.length > 0) {
        lines.push(
          `- **Trait Ratings:** ${ratingPairs
            .map(([k, v]) => `${k}: ${v}/10`)
            .join(", ")}`,
        );
      }
      if (review.thoughtsFeedback) {
        lines.push(`- **Thoughts Feedback:** ${review.thoughtsFeedback}`);
      }
      if (review.comments) {
        lines.push(`- **Comments:** ${review.comments}`);
      }
      lines.push("");
    }
  }

  // Accuracy Summaries
  lines.push(`## Accuracy Summaries (${payload.accuracySummaries.length})`);
  lines.push("");
  if (payload.accuracySummaries.length === 0) {
    lines.push("_No accuracy summaries recorded._");
    lines.push("");
  } else {
    for (const acc of payload.accuracySummaries) {
      lines.push(
        `- **${formatIsoDate(acc.date)}** — Overall: ${acc.overallScore}% (Reviews: ${acc.sampleCounts?.reviews || 0}, Turns: ${acc.sampleCounts?.turns || 0})`,
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

function parseValidDate(raw) {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function deriveTitleAndContent(rawText, fallbackTitle = "Untitled") {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return { title: fallbackTitle, content: "" };
  }

  const lines = normalized.split("\n");
  const firstLine = lines[0].trim();

  // Markdown heading on first line: "# My Title"
  const headingMatch = firstLine.match(/^#{1,6}\s+(.+)$/);
  if (headingMatch) {
    const title = headingMatch[1].trim().slice(0, MAX_TITLE_LENGTH) || fallbackTitle;
    const body = lines.slice(1).join("\n").trim();
    return {
      title,
      content: body || title,
    };
  }

  // If fallbackTitle is explicitly provided (not Untitled), keep it
  if (fallbackTitle && fallbackTitle !== "Untitled") {
    return {
      title: fallbackTitle.slice(0, MAX_TITLE_LENGTH),
      content: normalized,
    };
  }

  // Otherwise derive a concise title from the first line
  const derivedTitle = firstLine.slice(0, 80) || "Untitled";
  return {
    title: derivedTitle,
    content: normalized,
  };
}

function parseDayOneEntries(parsedJson) {
  if (!parsedJson || typeof parsedJson !== "object" || Array.isArray(parsedJson)) {
    throw new ImportValidationError(
      'Invalid Day One JSON format. Expected a JSON object containing an "entries" array (e.g. { "entries": [{ "text": "...", "creationDate": "2024-01-15T10:00:00Z" }] }).',
    );
  }

  if (!Array.isArray(parsedJson.entries) || parsedJson.entries.length === 0) {
    throw new ImportValidationError(
      'Day One JSON must include a non-empty "entries" array with at least one entry containing a "text" field.',
    );
  }

  if (parsedJson.entries.length > MAX_IMPORT_ENTRIES) {
    throw new ImportValidationError(
      `Import exceeds the maximum limit of ${MAX_IMPORT_ENTRIES} entries per upload (received ${parsedJson.entries.length}). Please split your journal into smaller files.`,
    );
  }

  const normalizedEntries = [];
  for (let i = 0; i < parsedJson.entries.length; i++) {
    const item = parsedJson.entries[i];
    if (!item || typeof item !== "object") {
      throw new ImportValidationError(
        `Entry at index ${i} is not a valid object. Each Day One entry must be an object with a "text" string.`,
      );
    }

    const rawText =
      typeof item.text === "string"
        ? item.text
        : typeof item.content === "string"
          ? item.content
          : "";

    if (!rawText.trim()) {
      throw new ImportValidationError(
        `Entry at index ${i} is missing text content. Each Day One entry must contain a non-empty "text" field.`,
      );
    }

    const explicitTitle =
      typeof item.title === "string" && item.title.trim()
        ? item.title.trim().slice(0, MAX_TITLE_LENGTH)
        : null;

    const { title, content } = explicitTitle
      ? { title: explicitTitle, content: rawText.replace(/\r\n/g, "\n").trim() }
      : deriveTitleAndContent(rawText);

    const createdAt = parseValidDate(
      item.creationDate || item.createdAt || item.date,
    );

    normalizedEntries.push({
      title: title || "Untitled",
      content,
      createdAt,
    });
  }

  return normalizedEntries;
}

function parsePlainTextEntries(rawContent, filename = "") {
  const normalized = String(rawContent || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    throw new ImportValidationError(
      "The uploaded plain-text file is empty. Please provide a .txt or .md file with journal text, or a Day One .json export.",
    );
  }

  // Reject binary-looking content (null bytes)
  if (normalized.includes("\u0000")) {
    throw new ImportValidationError(
      "Invalid file content. Expected a UTF-8 Day One JSON export (.json) or plain-text journal (.txt, .md).",
    );
  }

  const baseTitle = filename
    ? String(filename)
        .replace(/\.[^.]+$/, "")
        .trim()
        .slice(0, MAX_TITLE_LENGTH)
    : "";

  // Split multi-entry plain-text / markdown files separated by horizontal rules (---)
  const rawSections = normalized
    .split(/\n\s*---+\s*\n/)
    .map((section) => section.trim())
    .filter(Boolean);

  if (rawSections.length > MAX_IMPORT_ENTRIES) {
    throw new ImportValidationError(
      `Import exceeds the maximum limit of ${MAX_IMPORT_ENTRIES} entries per upload (found ${rawSections.length}). Please split your journal into smaller files.`,
    );
  }

  const entries = [];
  for (const section of rawSections) {
    const lines = section.split("\n");
    let createdAt = null;
    const remainingLines = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!createdAt && i <= 3) {
        const dateMatch = line.match(
          /^(?:_?Date|Created|Timestamp)_?:\s*(.+?)_?$/i,
        );
        if (dateMatch) {
          const parsed = parseValidDate(dateMatch[1].trim());
          if (parsed) {
            createdAt = parsed;
            continue;
          }
        }
      }
      remainingLines.push(line);
    }

    const cleanedText = remainingLines.join("\n").trim();
    if (!cleanedText) continue;

    const fallbackTitle =
      rawSections.length === 1 && baseTitle ? baseTitle : "Untitled";
    const { title, content } = deriveTitleAndContent(cleanedText, fallbackTitle);

    entries.push({
      title: title || "Untitled",
      content,
      createdAt,
    });
  }

  if (entries.length === 0) {
    throw new ImportValidationError(
      "No valid journal entries were found in the uploaded text file.",
    );
  }

  return entries;
}

function parseJournalImport({ content, format = "auto", entries, filename = "" } = {}) {
  // Case 1: Direct Day One JSON object passed as req.body ({ entries: [...] })
  if (entries !== undefined && content === undefined) {
    const byteSize = Buffer.byteLength(JSON.stringify({ entries }), "utf8");
    if (byteSize > MAX_IMPORT_BYTES) {
      throw new ImportValidationError(
        "Import payload exceeds the 900 KB limit. Please upload a smaller file.",
        413,
      );
    }
    return {
      detectedFormat: "dayone",
      entries: parseDayOneEntries({ entries }),
    };
  }

  if (typeof content !== "string" || !content.trim()) {
    throw new ImportValidationError(
      'Import content is required. Upload a Day One JSON export (.json with an "entries" array) or a plain-text/Markdown file (.txt, .md).',
    );
  }

  const byteSize = Buffer.byteLength(content, "utf8");
  if (byteSize > MAX_IMPORT_BYTES) {
    throw new ImportValidationError(
      "Import file exceeds the 900 KB limit. Please upload a smaller file.",
      413,
    );
  }

  const normalizedFormat = String(format || "auto").toLowerCase().trim();
  const isJsonFilename = /\.json$/i.test(String(filename || ""));
  const trimmed = content.trim();

  if (normalizedFormat === "dayone" || normalizedFormat === "json") {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new ImportValidationError(
        'Invalid JSON file. Expected a valid Day One JSON export containing an "entries" array.',
      );
    }
    return {
      detectedFormat: "dayone",
      entries: parseDayOneEntries(parsed),
    };
  }

  if (normalizedFormat === "text" || normalizedFormat === "markdown" || normalizedFormat === "plain") {
    return {
      detectedFormat: "text",
      entries: parsePlainTextEntries(content, filename),
    };
  }

  // Auto-detect format
  if (isJsonFilename || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (isJsonFilename) {
        throw new ImportValidationError(
          'Invalid JSON file. Expected a valid Day One JSON export containing an "entries" array.',
        );
      }
      return {
        detectedFormat: "text",
        entries: parsePlainTextEntries(content, filename),
      };
    }
    return {
      detectedFormat: "dayone",
      entries: parseDayOneEntries(parsed),
    };
  }

  return {
    detectedFormat: "text",
    entries: parsePlainTextEntries(content, filename),
  };
}

function normalizeForFingerprint(value) {
  return String(value || "").replace(/\r\n/g, "\n").trim();
}

function buildEntryFingerprint({ title, content, createdAt }, includeTimestamp = true) {
  const normTitle = normalizeForFingerprint(title || "Untitled");
  const normContent = normalizeForFingerprint(content);
  if (!includeTimestamp) {
    return `${normTitle}\u0001${normContent}`;
  }
  const ts = createdAt ? new Date(createdAt).getTime() : 0;
  return `${normTitle}\u0001${Number.isNaN(ts) ? 0 : ts}\u0001${normContent}`;
}

module.exports = {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_ENTRIES,
  ImportValidationError,
  sanitizeUserForExport,
  buildUserExportPayload,
  formatExportAsMarkdown,
  parseJournalImport,
  buildEntryFingerprint,
};
