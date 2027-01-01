export const MAX_IMPORT_BYTES = 900 * 1024; // 900 KB
export const MAX_IMPORT_ENTRIES = 500;

function parseValidDate(raw) {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function previewJournalFile({ content, filename = "" }) {
  if (typeof content !== "string" || !content.trim()) {
    return {
      ok: false,
      error:
        'This file is empty. Please upload a Day One JSON export (.json with an "entries" array) or a plain-text/Markdown file (.txt, .md).',
    };
  }

  const byteSize = new TextEncoder().encode(content).length;
  if (byteSize > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      error:
        "File exceeds the 900 KB upload limit. Please split your journal into smaller files.",
    };
  }

  if (content.includes("\u0000")) {
    return {
      ok: false,
      error:
        "Unsupported binary file. Expected a UTF-8 Day One JSON export (.json) or plain-text journal (.txt, .md).",
    };
  }

  const isJsonFile = /\.json$/i.test(filename);
  const trimmed = content.trim();

  if (isJsonFile || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (isJsonFile) {
        return {
          ok: false,
          error:
            'Invalid JSON syntax. Expected a Day One JSON export object with an "entries" array (e.g. { "entries": [{ "text": "...", "creationDate": "..." }] }).',
        };
      }
      // Fall through to plain text if not explicitly a .json file
      parsed = null;
    }

    if (parsed !== null) {
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {
          ok: false,
          error:
            'Invalid Day One JSON format. Expected a JSON object containing an "entries" array.',
        };
      }
      if (!Array.isArray(parsed.entries) || parsed.entries.length === 0) {
        return {
          ok: false,
          error:
            'Day One JSON must include a non-empty "entries" array where each item has a "text" field.',
        };
      }
      if (parsed.entries.length > MAX_IMPORT_ENTRIES) {
        return {
          ok: false,
          error: `Import exceeds the maximum of ${MAX_IMPORT_ENTRIES} entries per upload (found ${parsed.entries.length}).`,
        };
      }

      for (let i = 0; i < parsed.entries.length; i++) {
        const item = parsed.entries[i];
        const text =
          item && typeof item === "object"
            ? typeof item.text === "string"
              ? item.text
              : typeof item.content === "string"
                ? item.content
                : ""
            : "";
        if (!text.trim()) {
          return {
            ok: false,
            error: `Entry #${i + 1} is missing text content. Each Day One entry must include a non-empty "text" field.`,
          };
        }
      }

      const datedCount = parsed.entries.filter((item) =>
        Boolean(parseValidDate(item.creationDate || item.createdAt || item.date)),
      ).length;

      return {
        ok: true,
        format: "dayone",
        entryCount: parsed.entries.length,
        datedCount,
        byteSize,
      };
    }
  }

  // Plain-text / Markdown parsing preview
  const normalized = content.replace(/\r\n/g, "\n").trim();
  const sections = normalized
    .split(/\n\s*---+\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sections.length === 0) {
    return {
      ok: false,
      error: "No journal entries found in the selected text file.",
    };
  }
  if (sections.length > MAX_IMPORT_ENTRIES) {
    return {
      ok: false,
      error: `Import exceeds the maximum of ${MAX_IMPORT_ENTRIES} entries per upload (found ${sections.length}).`,
    };
  }

  return {
    ok: true,
    format: "text",
    entryCount: sections.length,
    datedCount: 0,
    byteSize,
  };
}
