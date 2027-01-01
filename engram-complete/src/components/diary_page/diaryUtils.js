const DRAFT_KEY_PREFIX = "engram-diary-draft:";
const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 32;

export const DATE_FILTER_OPTIONS = [
  { id: "all", label: "All", ariaLabel: "Show all entries" },
  { id: "7d", label: "7d", ariaLabel: "Show entries from the last 7 days" },
  { id: "30d", label: "30d", ariaLabel: "Show entries from the last 30 days" },
];

export const STARTER_TEMPLATES = [
  {
    id: "daily-reflection",
    label: "Daily Reflection",
    title: "Daily Reflection",
    content:
      "What stood out today?\n\n\nWhat drained or gave me energy?\n\n\nOne intention for tomorrow:\n",
    suggestedTags: ["reflection"],
  },
  {
    id: "gratitude",
    label: "Gratitude",
    title: "Gratitude Log",
    content:
      "Three things I am grateful for today:\n1. \n2. \n3. \n\nSomeone or something that made today better:\n",
    suggestedTags: ["gratitude"],
  },
  {
    id: "brain-dump",
    label: "Brain Dump",
    title: "Brain Dump",
    content:
      "What is on my mind right now?\n\n\nOpen loops to park:\n- \n\nNext smallest step:\n",
    suggestedTags: ["notes"],
  },
  {
    id: "weekly-review",
    label: "Weekly Review",
    title: "Weekly Review",
    content:
      "Biggest wins this week:\n- \n\nWhat challenged me or slowed me down?\n\n\nTop priorities for next week:\n1. \n2. \n3. \n",
    suggestedTags: ["weekly-review"],
  },
];

export function normalizeTags(rawTags) {
  if (!rawTags) return [];
  const list = Array.isArray(rawTags)
    ? rawTags
    : typeof rawTags === "string"
      ? rawTags.split(",")
      : [];

  const seen = new Set();
  const result = [];

  for (const item of list) {
    if (typeof item !== "string") continue;
    const cleaned = item
      .trim()
      .toLowerCase()
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .slice(0, MAX_TAG_LENGTH)
      .trim();
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= MAX_TAGS) break;
  }

  return result;
}

export function getEntryTags(entry) {
  if (!entry || !Array.isArray(entry.tags)) return [];
  return normalizeTags(entry.tags);
}

export function extractUniqueTags(entries) {
  if (!Array.isArray(entries)) return [];
  const counts = new Map();

  for (const entry of entries) {
    const tags = getEntryTags(entry);
    for (const tag of tags) {
      counts.set(tag, (counts.get(tag) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag]) => tag);
}

export function filterDiaryEntries(
  entries,
  { searchQuery = "", dateRange = "all", selectedTags = [], now = Date.now() } = {},
) {
  if (!Array.isArray(entries)) return [];

  const normalizedQuery = String(searchQuery || "").trim().toLowerCase();
  const normalizedSelectedTags = normalizeTags(selectedTags);

  let cutoffMs = null;
  if (dateRange === "7d") {
    cutoffMs = now - 7 * 24 * 60 * 60 * 1000;
  } else if (dateRange === "30d") {
    cutoffMs = now - 30 * 24 * 60 * 60 * 1000;
  }

  return entries.filter((entry) => {
    if (!entry) return false;

    if (cutoffMs !== null) {
      const createdMs = entry.createdAt ? new Date(entry.createdAt).getTime() : NaN;
      if (Number.isNaN(createdMs) || createdMs < cutoffMs) {
        return false;
      }
    }

    const entryTags = getEntryTags(entry);

    if (normalizedSelectedTags.length > 0) {
      const tagSet = new Set(entryTags);
      for (const selectedTag of normalizedSelectedTags) {
        if (!tagSet.has(selectedTag)) {
          return false;
        }
      }
    }

    if (normalizedQuery) {
      const title = String(entry.title || "").toLowerCase();
      const content = String(entry.content || "").toLowerCase();
      const matchesTitle = title.includes(normalizedQuery);
      const matchesContent = content.includes(normalizedQuery);
      const matchesTags = entryTags.some((tag) => tag.includes(normalizedQuery));
      if (!matchesTitle && !matchesContent && !matchesTags) {
        return false;
      }
    }

    return true;
  });
}

export function hasCustomUnsavedText(title, content) {
  const trimmedTitle = String(title || "").trim();
  const trimmedContent = String(content || "").trim();

  if (!trimmedTitle && !trimmedContent) {
    return false;
  }

  const matchesUnmodifiedTemplate = STARTER_TEMPLATES.some(
    (tpl) =>
      trimmedTitle === tpl.title.trim() &&
      trimmedContent === tpl.content.trim(),
  );

  return !matchesUnmodifiedTemplate;
}

function decodeUserIdFromToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const decoded =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(decoded);
    return payload?.id || payload?.userId || payload?.sub || null;
  } catch {
    return null;
  }
}

export function getActiveUserDraftKey(storage = globalThis?.localStorage) {
  if (!storage) return `${DRAFT_KEY_PREFIX}anonymous`;
  try {
    const token = storage.getItem("token");
    const userId = decodeUserIdFromToken(token);
    if (userId) {
      return `${DRAFT_KEY_PREFIX}${userId}`;
    }
    const userName = storage.getItem("userName");
    if (userName) {
      return `${DRAFT_KEY_PREFIX}user:${userName.trim().toLowerCase()}`;
    }
  } catch {
    // Ignore storage access errors
  }
  return `${DRAFT_KEY_PREFIX}anonymous`;
}

export function loadDiaryDraft(storage = globalThis?.localStorage) {
  if (!storage) return null;
  try {
    const key = getActiveUserDraftKey(storage);
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const title = typeof parsed.title === "string" ? parsed.title : "";
    const content = typeof parsed.content === "string" ? parsed.content : "";
    const tags = normalizeTags(parsed.tags);
    const templateId =
      typeof parsed.templateId === "string" ? parsed.templateId : null;

    if (!title.trim() && !content.trim() && tags.length === 0) {
      return null;
    }

    return {
      title,
      content,
      tags,
      templateId,
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
}

export function saveDiaryDraft(draft, storage = globalThis?.localStorage) {
  if (!storage) return false;
  try {
    const key = getActiveUserDraftKey(storage);
    const title = typeof draft?.title === "string" ? draft.title : "";
    const content = typeof draft?.content === "string" ? draft.content : "";
    const tags = normalizeTags(draft?.tags);
    const templateId =
      typeof draft?.templateId === "string" ? draft.templateId : null;

    if (!title.trim() && !content.trim() && tags.length === 0) {
      storage.removeItem(key);
      return false;
    }

    storage.setItem(
      key,
      JSON.stringify({
        title,
        content,
        tags,
        templateId,
        updatedAt: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export function clearDiaryDraft(storage = globalThis?.localStorage) {
  if (!storage) return;
  try {
    const key = getActiveUserDraftKey(storage);
    storage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

export function clearAllDiaryDrafts(storage = globalThis?.localStorage) {
  if (!storage) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && k.startsWith(DRAFT_KEY_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}
