
import { apiRequest } from "./client";

export const getDiaryEntries = async () => {
  return apiRequest("/api/diary", {
    fallbackErrorMessage: "Could not load your diary entries. Please try again.",
  });
};

export const createDiaryEntry = async ({ title, content }) => {
  return apiRequest("/api/diary/create", {
    method: "POST",
    body: { title, content },
    fallbackErrorMessage: "Could not save your diary entry. Please try again.",
  });
};

export const deleteDiaryEntry = async (id) => {
  return apiRequest(`/api/diary/${id}`, {
    method: "DELETE",
    fallbackErrorMessage: "Could not delete this diary entry. Please try again.",
  });
};

export const updateAura = async () => {
  return apiRequest("/api/aura/update", {
    method: "POST",
    fallbackErrorMessage: "Could not refresh your digital twin right now.",
  });
};
