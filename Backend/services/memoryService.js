const Diary = require("../models/diary");

const STOPWORDS = new Set(
  `a an the and or but if in on at to for of as is was were be been being it this that these those i you he she we they my your his her our their me him us them not no so than then with from by about into over after before up down out just can will would could should do does did have has had what when where which who how why`.split(
    " ",
  ),
);

const TOP_K = 4;
const DEFAULT_CANDIDATE_WINDOW = 200;
const MEMORY_PROJECTION = "_id title content createdAt";
const MAX_SNIPPET = 420;
const RECENCY_HALF_LIFE_DAYS = 30;
const RELEVANCE_WEIGHT = 0.7;
const RECENCY_WEIGHT = 0.3;

function resolveCandidateWindow(candidateWindow) {
  if (Number.isInteger(candidateWindow) && candidateWindow > 0) {
    return candidateWindow;
  }
  const envWindow = Number.parseInt(process.env.MEMORY_CANDIDATE_WINDOW, 10);
  if (Number.isInteger(envWindow) && envWindow > 0) {
    return envWindow;
  }
  return DEFAULT_CANDIDATE_WINDOW;
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function termFrequency(tokens) {
  const tf = new Map();
  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }
  const length = tokens.length || 1;
  for (const [token, count] of tf) {
    tf.set(token, count / length);
  }
  return tf;
}

function vectorNorm(tf) {
  let sumSq = 0;
  for (const value of tf.values()) {
    sumSq += value * value;
  }
  return Math.sqrt(sumSq);
}

function cosineSimilarity(tfA, tfB, normA = vectorNorm(tfA)) {
  if (!normA) return 0;
  let dot = 0;
  for (const [token, value] of tfA) {
    const bValue = tfB.get(token);
    if (bValue !== undefined) {
      dot += value * bValue;
    }
  }
  if (!dot) return 0;
  let normBSq = 0;
  for (const value of tfB.values()) {
    normBSq += value * value;
  }
  if (!normBSq) return 0;
  return dot / (normA * Math.sqrt(normBSq));
}

function recencyScore(createdAt, now = Date.now()) {
  const ageDays = Math.max(0, (now - new Date(createdAt).getTime()) / 86400000);
  return Math.exp((-Math.LN2 * ageDays) / RECENCY_HALF_LIFE_DAYS);
}

function snippet(text) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= MAX_SNIPPET) return cleaned;
  return `${cleaned.slice(0, MAX_SNIPPET).trim()}…`;
}

function formatMemory(entry, score, relevance, recency) {
  return {
    id: String(entry._id),
    title: entry.title || "Untitled",
    date: entry.createdAt,
    text: snippet(entry.content),
    score,
    relevance,
    recency,
  };
}

function insertTopEntry(top, candidate, limit) {
  if (top.length === limit && candidate.score <= top[top.length - 1].score) {
    return;
  }
  let idx = top.length;
  while (idx > 0 && top[idx - 1].score < candidate.score) {
    idx--;
  }
  top.splice(idx, 0, candidate);
  if (top.length > limit) {
    top.pop();
  }
}

async function retrieveMemories(userId, query, limit = TOP_K, options = {}) {
  if (!Number.isFinite(limit) || limit <= 0) return [];

  const queryTokens = tokenize(query);
  const hasQuery = queryTokens.length > 0;
  const candidateWindow =
    typeof options === "number"
      ? resolveCandidateWindow(options)
      : resolveCandidateWindow(options?.candidateWindow);
  const fetchLimit = hasQuery ? Math.max(limit, candidateWindow) : limit;

  const diaries = await Diary.find({ userId })
    .sort({ createdAt: -1 })
    .select(MEMORY_PROJECTION)
    .limit(fetchLimit)
    .lean();
  if (!diaries.length) return [];

  const now = Date.now();

  if (!hasQuery) {
    const recent = diaries.slice(0, limit).map((entry) => {
      const recency = recencyScore(entry.createdAt, now);
      return formatMemory(entry, recency, 0, recency);
    });
    return recent.sort((a, b) => b.score - a.score);
  }

  const queryTf = termFrequency(queryTokens);
  const queryNorm = vectorNorm(queryTf);
  const top = [];

  for (const entry of diaries) {
    const entryTf = termFrequency(tokenize(`${entry.title} ${entry.content}`));
    const relevance = cosineSimilarity(queryTf, entryTf, queryNorm);
    const recency = recencyScore(entry.createdAt, now);
    const score = RELEVANCE_WEIGHT * relevance + RECENCY_WEIGHT * recency;

    insertTopEntry(top, { entry, score, relevance, recency }, limit);
  }

  return top.map(({ entry, score, relevance, recency }) =>
    formatMemory(entry, score, relevance, recency),
  );
}

module.exports = {
  retrieveMemories,
  tokenize,
  recencyScore,
  DEFAULT_CANDIDATE_WINDOW,
};
