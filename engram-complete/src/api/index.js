
const BASE_URL = `${import.meta.env.VITE_REACT_APP_BACKEND_BASEURL}/api/diary`;
function getAuthHeader() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}
async function parseErrorMessage(res, fallbackMessage) {
  try {
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (data && typeof data === "object") {
        return data.error || data.message || fallbackMessage;
      }
      return fallbackMessage;
    }
    const text = (await res.text()).trim();
    if (text && !text.startsWith("<")) {
      return text;
    }
  } catch {
    // Fall back to default message if error body cannot be parsed
  }
  return fallbackMessage;
}

export const getDiaryEntries = async () => {
  const res = await fetch(`${BASE_URL}`, {
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
  });
  if (!res.ok) {
    const message = await parseErrorMessage(
      res,
      "Failed to fetch diary entries",
    );
    throw new Error(message);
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
    const message = await parseErrorMessage(
      res,
      "Failed to create diary entry",
    );
    throw new Error(message);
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
    const message = await parseErrorMessage(
      res,
      "Failed to delete diary entry",
    );
    throw new Error(message);
  }
  return res.json();
};
