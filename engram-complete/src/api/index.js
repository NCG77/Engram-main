
const API_ORIGIN = (
  import.meta.env.VITE_REACT_APP_BACKEND_BASEURL || "http://localhost:5000"
).replace(/\/$/, "");
const BASE_URL = `${API_ORIGIN}/api/diary`;
const USERS_URL = `${API_ORIGIN}/api/users`;

function getAuthHeader() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export const getDiaryEntries = async () => {
  const res = await fetch(`${BASE_URL}`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) throw new Error("Failed to fetch diary entries");
  return res.json();
};

export const createDiaryEntry = async ({ title, content }) => {
  const res = await fetch(`${BASE_URL}/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ title, content }),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to create diary entry");
  }
  return res.json();
};

export const deleteDiaryEntry = async (id) => {
  const res = await fetch(`${BASE_URL}/${id}`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed to delete diary entry");
  }
  return res.json();
};

export const getCurrentUser = async () => {
  const res = await fetch(`${USERS_URL}/me`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || err.error || "Failed to load account profile");
    error.status = res.status;
    throw error;
  }
  return res.json();
};

export const exportUserData = async (format = "json") => {
  const res = await fetch(
    `${USERS_URL}/export?format=${encodeURIComponent(format)}`,
    {
      method: "GET",
      headers: {
        ...getAuthHeader(),
      },
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || err.error || "Failed to export data");
    error.status = res.status;
    throw error;
  }

  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const ext = format === "markdown" ? "md" : "json";
  const fallbackName = `engram-export-${new Date().toISOString().slice(0, 10)}.${ext}`;
  const filename = match ? match[1] : fallbackName;
  const blob = await res.blob();
  return { blob, filename };
};

export const importDiaryJournal = async ({ content, format = "auto", filename = "" }) => {
  const res = await fetch(`${BASE_URL}/import`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ content, format, filename }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      data.error || data.message || "Failed to import journal entries",
    );
    error.status = res.status;
    throw error;
  }
  return data;
};

export const deleteUserAccount = async (password) => {
  const res = await fetch(`${USERS_URL}/me`, {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      data.message || data.error || "Failed to delete account",
    );
    error.status = res.status;
    throw error;
  }
  return data;
};
