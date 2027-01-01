function getBaseUrl() {
  return (
    (typeof import.meta !== "undefined" &&
      import.meta.env?.VITE_REACT_APP_BACKEND_BASEURL) ||
    "http://localhost:5000"
  );
}

function getAuthHeader() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiRequest(
  path,
  { method = "GET", body, auth = false, headers = {} } = {},
) {
  const hasBody = body !== undefined;
  const requestHeaders = {
    ...(hasBody ? { "Content-Type": "application/json" } : {}),
    ...(auth ? getAuthHeader() : {}),
    ...headers,
  };

  const response = await fetch(`${getBaseUrl()}${path}`, {
    method,
    headers: requestHeaders,
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });

  const contentType = response.headers?.get("content-type") || "";
  let data = null;
  if (!contentType || contentType.includes("application/json")) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
    contentType,
  };
}

// Diary
export const getDiaryEntries = async () => {
  const { ok, data } = await apiRequest("/api/diary", { auth: true });
  if (!ok) throw new Error("Failed to fetch diary entries");
  return data;
};

export const createDiaryEntry = async ({ title, content }) => {
  const { ok, data } = await apiRequest("/api/diary/create", {
    method: "POST",
    body: { title, content },
    auth: true,
  });
  if (!ok) {
    throw new Error(data?.error || "Failed to create diary entry");
  }
  return data;
};

export const deleteDiaryEntry = async (id) => {
  const { ok, data } = await apiRequest(`/api/diary/${id}`, {
    method: "DELETE",
    auth: true,
  });
  if (!ok) {
    throw new Error(data?.error || "Failed to delete diary entry");
  }
  return data;
};

// Auth
export const registerUser = ({ name, email, password }) =>
  apiRequest("/api/users/register", {
    method: "POST",
    body: { name, email, password },
  });

export const loginUser = ({ email, password }) =>
  apiRequest("/api/users/login", {
    method: "POST",
    body: { email, password },
  });

export const requestPasswordReset = ({ email }) =>
  apiRequest("/api/users/forgot-password", {
    method: "POST",
    body: { email },
  });

export const resetPassword = ({ token, password }) =>
  apiRequest("/api/users/reset-password", {
    method: "POST",
    body: { token, password },
  });

// Aura & Accuracy
export const getAura = () => apiRequest("/api/aura", { auth: true });

export const updateAura = () =>
  apiRequest("/api/aura/update", { method: "POST", auth: true });

export const getAccuracy = () => apiRequest("/api/accuracy", { auth: true });

// Sessions
export const getSessions = () => apiRequest("/api/sessions", { auth: true });

export const createSession = ({ title, messages, tokens }) =>
  apiRequest("/api/sessions", {
    method: "POST",
    body: { title, messages, tokens },
    auth: true,
  });

export const updateSession = (sessionId, { messages, tokens }) =>
  apiRequest(`/api/sessions/${sessionId}`, {
    method: "PUT",
    body: { messages, tokens },
    auth: true,
  });

export const deleteSession = (sessionId) =>
  apiRequest(`/api/sessions/${sessionId}`, {
    method: "DELETE",
    auth: true,
  });

// Chat & Reviews
export const sendChatMessage = ({ userMessage, history, sessionId }) =>
  apiRequest("/api/chat/send", {
    method: "POST",
    body: { userMessage, history, sessionId },
    auth: true,
  });

export const submitReview = ({ overallLikeness, sessionId }) =>
  apiRequest("/api/reviews", {
    method: "POST",
    body: { overallLikeness, sessionId },
    auth: true,
  });
