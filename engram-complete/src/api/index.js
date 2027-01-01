
const API_ORIGIN =
  import.meta.env.VITE_REACT_APP_BACKEND_BASEURL || "http://localhost:5000";
const BASE_URL = `${API_ORIGIN}/api/diary`;
const USERS_URL = `${API_ORIGIN}/api/users`;

function getAuthHeader() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function parseErrorMessage(res, fallback) {
  try {
    const err = await res.json();
    return err.error || err.message || fallback;
  } catch {
    return fallback;
  }
}

export const getDiaryEntries = async () => {
  const res = await fetch(`${BASE_URL}`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to fetch diary entries"));
  }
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
    throw new Error(await parseErrorMessage(res, "Failed to create diary entry"));
  }
  return res.json();
};

export const updateDiaryEntry = async (id, { title, content }) => {
  const res = await fetch(`${BASE_URL}/${id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ title, content }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, "Failed to update diary entry"));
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
    throw new Error(await parseErrorMessage(res, "Failed to delete diary entry"));
  }
  return res.json();
};

export const getUserProfile = async () => {
  const res = await fetch(`${USERS_URL}/me`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    const err = new Error(
      await parseErrorMessage(res, "Failed to load account profile"),
    );
    err.status = res.status;
    throw err;
  }
  return res.json();
};

export const exportUserData = async () => {
  const res = await fetch(`${USERS_URL}/me/export`, {
    method: "GET",
    headers: {
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    const err = new Error(
      await parseErrorMessage(res, "Failed to export account data"),
    );
    err.status = res.status;
    throw err;
  }
  return res.json();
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
  if (!res.ok) {
    const err = new Error(
      await parseErrorMessage(res, "Failed to delete account"),
    );
    err.status = res.status;
    throw err;
  }
  return res.json();
};
