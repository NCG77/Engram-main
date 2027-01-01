
const BASE_URL = `${import.meta.env.VITE_REACT_APP_BACKEND_BASEURL}/api/diary`;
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
export const createDiaryEntry = async ({ title, content, tags = [] }) => {
  const res = await fetch(`${BASE_URL}/create`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
    },
    body: JSON.stringify({ title, content, tags }),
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
