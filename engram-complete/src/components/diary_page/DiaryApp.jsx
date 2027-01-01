import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  getDiaryEntries,
  createDiaryEntry,
  updateDiaryEntry,
  deleteDiaryEntry,
} from "../../api/index";

const Moon = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
  </svg>
);

const Sun = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

const ArrowLeft = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M19 12H5" />
    <path d="M12 19l-7-7 7-7" />
  </svg>
);

const Menu = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12h18" />
    <path d="M3 6h18" />
    <path d="M3 18h18" />
  </svg>
);

const X = ({ size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 6L6 18" />
    <path d="M6 6l12 12" />
  </svg>
);

const Pencil = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    <path d="m15 5 4 4" />
  </svg>
);

const Trash = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <line x1="10" x2="10" y1="11" y2="17" />
    <line x1="14" x2="14" y1="11" y2="17" />
  </svg>
);
import "./DiaryApp.css";

const ThemeToggle = ({ isDarkMode, toggleTheme }) => {
  return (
    <button
      onClick={toggleTheme}
      className="theme-toggle"
      aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
};

const MobileSidebarToggle = ({ isSidebarVisible, toggleSidebar }) => {
  return (
    <button
      onClick={toggleSidebar}
      className="mobile-sidebar-toggle"
      aria-label={isSidebarVisible ? "Hide entries" : "Show entries"}
    >
      {isSidebarVisible ? <X size={18} /> : <Menu size={18} />}
    </button>
  );
};

const DiaryForm = ({
  onSave,
  onUpdate,
  onDelete,
  selectedEntry,
  onBack,
  isDarkMode,
}) => {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isViewing, setIsViewing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const formatDateTime = (dateStr) => {
    const date = new Date(dateStr);
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return `${day}-${month}-${year} ${hours}:${minutes}`;
  };

  useEffect(() => {
    if (selectedEntry) {
      setTitle(selectedEntry.title || "");
      setContent(selectedEntry.content || "");
      setIsViewing(true);
      setIsEditing(false);
      setIsConfirmingDelete(false);
      setErrorMessage("");
    } else {
      setIsViewing(false);
      setIsEditing(false);
      setIsConfirmingDelete(false);
      setTitle("");
      setContent("");
      setErrorMessage("");
    }
  }, [selectedEntry]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage("");
    try {
      await onSave({ title, content });
      setTitle("");
      setContent("");
    } catch (err) {
      setErrorMessage(
        err?.message || "Failed to save diary entry. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBackClick = () => {
    setIsEditing(false);
    setIsConfirmingDelete(false);
    setErrorMessage("");
    onBack();
  };

  const handleStartEdit = () => {
    if (!selectedEntry) return;
    setTitle(selectedEntry.title || "");
    setContent(selectedEntry.content || "");
    setIsEditing(true);
    setIsConfirmingDelete(false);
    setErrorMessage("");
  };

  const handleCancelEdit = () => {
    if (selectedEntry) {
      setTitle(selectedEntry.title || "");
      setContent(selectedEntry.content || "");
    }
    setIsEditing(false);
    setErrorMessage("");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!selectedEntry || isSavingEdit) return;
    if (!content.trim()) {
      setErrorMessage("Entry content cannot be empty.");
      return;
    }
    setIsSavingEdit(true);
    setErrorMessage("");
    try {
      await onUpdate(selectedEntry._id, { title, content });
      setIsEditing(false);
      setIsConfirmingDelete(false);
    } catch (err) {
      setErrorMessage(
        err?.message || "Failed to update diary entry. Please try again.",
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleRequestDelete = () => {
    setIsConfirmingDelete(true);
    setErrorMessage("");
  };

  const handleCancelDelete = () => {
    setIsConfirmingDelete(false);
  };

  const handleConfirmDelete = async () => {
    if (!selectedEntry || isDeleting) return;
    setIsDeleting(true);
    setErrorMessage("");
    try {
      await onDelete(selectedEntry._id);
    } catch (err) {
      setErrorMessage(
        err?.message || "Failed to delete diary entry. Please try again.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  if (isViewing && selectedEntry) {
    const deleteConfirmBar = isConfirmingDelete && (
      <div className="delete-confirm-bar" role="alert">
        <span className="delete-confirm-text">
          Permanently delete this entry? This action cannot be undone.
        </span>
        <div className="delete-confirm-actions">
          <button
            type="button"
            className="cancel-button"
            onClick={handleCancelDelete}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="confirm-delete-button"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting..." : "Confirm Delete"}
          </button>
        </div>
      </div>
    );

    if (isEditing) {
      return (
        <div
          className={`journal-display ${isDarkMode ? "dark-mode" : "light-mode"}`}
        >
          <form className="diary-inline-edit-form" onSubmit={handleSaveEdit}>
            <div className="entry-actions-bar">
              <button
                type="button"
                onClick={handleBackClick}
                className="back-button"
                disabled={isSavingEdit || isDeleting}
              >
                <ArrowLeft size={16} />
                <span>Back</span>
              </button>

              <div className="entry-actions-group">
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="cancel-button"
                  disabled={isSavingEdit || isDeleting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="save-changes-button"
                  disabled={isSavingEdit || isDeleting}
                >
                  {isSavingEdit ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={handleRequestDelete}
                  className="delete-button"
                  disabled={isSavingEdit || isDeleting}
                >
                  <Trash size={15} />
                  <span>Delete</span>
                </button>
              </div>
            </div>

            {deleteConfirmBar}

            {errorMessage && (
              <div className="inline-error-message" role="alert">
                {errorMessage}
              </div>
            )}

            <div className="inline-edit-header-field">
              <input
                type="text"
                aria-label="Entry title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter your title here..."
                className="inline-edit-title-input"
                disabled={isSavingEdit || isDeleting}
              />
              <div className="entry-date inline-edit-date">
                {formatDateTime(selectedEntry.createdAt)}
              </div>
            </div>

            <textarea
              aria-label="Entry content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your diary entry here..."
              className="inline-edit-content-input"
              rows={14}
              disabled={isSavingEdit || isDeleting}
              required
            />
          </form>
        </div>
      );
    }

    return (
      <div
        className={`journal-display ${isDarkMode ? "dark-mode" : "light-mode"}`}
      >
        <div className="entry-actions-bar">
          <button
            type="button"
            onClick={handleBackClick}
            className="back-button"
            disabled={isDeleting}
          >
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <div className="entry-actions-group">
            <button
              type="button"
              onClick={handleStartEdit}
              className="edit-button"
              disabled={isDeleting}
            >
              <Pencil size={15} />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={handleRequestDelete}
              className="delete-button"
              disabled={isDeleting}
            >
              <Trash size={15} />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {deleteConfirmBar}

        {errorMessage && (
          <div className="inline-error-message" role="alert">
            {errorMessage}
          </div>
        )}

        <h1 className="entry-title">{selectedEntry.title || "Untitled"}</h1>

        <div className="entry-date">
          {formatDateTime(selectedEntry.createdAt)}
        </div>

        <div className="entry-content">{selectedEntry.content}</div>
      </div>
    );
  }

  return (
    <form
      className={`diary-form ${isDarkMode ? "dark-mode" : "light-mode"}`}
      onSubmit={handleSubmit}
    >
      {errorMessage && (
        <div className="inline-error-message" role="alert">
          {errorMessage}
        </div>
      )}

      <input
        type="text"
        aria-label="Entry title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Enter your title here..."
        className="diary-title-input"
        disabled={isSubmitting}
      />

      <textarea
        aria-label="Entry content"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Write your diary entry here..."
        className="diary-content-input"
        disabled={isSubmitting}
        required
      />

      <button
        type="submit"
        className="submit-button"
        disabled={isSubmitting}
      >
        {isSubmitting ? "Saving..." : "Submit Entry"}
      </button>
    </form>
  );
};

const DiarySidebar = ({
  entries,
  selectedEntryId,
  onSelectEntry,
  isDarkMode,
  loadError,
}) => {
  const formatDateTime = (dateStr) => {
    const date = new Date(dateStr);
    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    const hours = date.getHours().toString().padStart(2, "0");
    const minutes = date.getMinutes().toString().padStart(2, "0");
    return `${day}-${month}-${year} ${hours}:${minutes}`;
  };

  return (
    <div
      className={`diary-entries-list ${isDarkMode ? "dark-mode" : "light-mode"}`}
    >
      <h1 className="entries-title">My Diary Entries</h1>

      {loadError && (
        <p className="inline-error-message sidebar-error" role="alert">
          {loadError}
        </p>
      )}

      {entries.length === 0 && !loadError ? (
        <p className="no-entries-message">No entries yet. Start writing!</p>
      ) : (
        entries.map((entry) => (
          <div
            key={entry._id}
            className={`journal-entry ${selectedEntryId === entry._id ? "active" : ""}`}
            onClick={() => onSelectEntry(entry)}
          >
            <h3 className="entry-item-title">{entry.title || "Untitled"}</h3>
            <p className="entry-item-date">{formatDateTime(entry.createdAt)}</p>
          </div>
        ))
      )}
    </div>
  );
};

const DiaryApp = () => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState([]);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isSidebarVisible, setIsSidebarVisible] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);

  useEffect(() => {
    const checkMobileView = () => {
      const isMobile = window.innerWidth <= 768;
      setIsMobileView(isMobile);
      if (!isMobile) {
        setIsSidebarVisible(false);
      }
    };

    checkMobileView();
    window.addEventListener("resize", checkMobileView);
    return () => window.removeEventListener("resize", checkMobileView);
  }, []);

  useEffect(() => {
    const savedTheme = localStorage.getItem("diary-theme");
    if (savedTheme === "light") {
      setIsDarkMode(false);
    } else {
      setIsDarkMode(true);
    }

    let cancelled = false;

    (async () => {
      try {
        const data = await getDiaryEntries();
        if (!cancelled) {
          setEntries(Array.isArray(data) ? data : []);
          setLoadError("");
        }
      } catch (err) {
        console.error("Failed to load diary entries", err);
        if (!cancelled) {
          setLoadError(
            "Could not load diary entries. Please make sure you're logged in.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      document.body.classList.remove("dark-mode", "light-mode");
      document.body.removeAttribute("data-theme");
      document.body.style.backgroundColor = "";
      document.body.style.color = "";
    };
  }, []);

  const toggleTheme = () => {
    setIsDarkMode(!isDarkMode);
    if (isDarkMode) {
      localStorage.setItem("diary-theme", "light");
    } else {
      localStorage.setItem("diary-theme", "dark");
    }
  };

  const toggleSidebar = () => {
    setIsSidebarVisible(!isSidebarVisible);
  };

  const handleSaveEntry = async ({ title, content }) => {
    const token = localStorage.getItem("token");
    const data = await createDiaryEntry({ title, content });
    setEntries((prev) => [data.diaryEntry, ...prev]);
    setSelectedEntry(null);
    if (isMobileView) {
      setIsSidebarVisible(false);
    }

    fetch(`${import.meta.env.VITE_REACT_APP_BACKEND_BASEURL}/api/aura/update`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((auraData) => {
        if (auraData?.personality) {
          console.log("Updated aura/personality:", auraData.personality);
        }
      })
      .catch((err) => {
        console.error("Background aura update failed", err);
      });
  };

  const handleUpdateEntry = async (id, { title, content }) => {
    const data = await updateDiaryEntry(id, { title, content });
    const updated = data.diaryEntry;
    setEntries((prev) =>
      prev.map((entry) => (entry._id === id ? updated : entry)),
    );
    setSelectedEntry(updated);
  };

  const handleDeleteEntry = async (id) => {
    await deleteDiaryEntry(id);
    setEntries((prev) => prev.filter((entry) => entry._id !== id));
    setSelectedEntry(null);
    if (isMobileView) {
      setIsSidebarVisible(false);
    }
  };

  const handleSelectEntry = (entry) => {
    setSelectedEntry(entry);
    if (isMobileView) {
      setIsSidebarVisible(false);
    }
  };

  const handleBack = () => {
    setSelectedEntry(null);
  };

  return (
    <div
      className={`diary-app-container ${isDarkMode ? "dark-mode" : "light-mode"} ${isMobileView ? "mobile-view" : ""}`}
    >
      <button
        className="page-back-button"
        onClick={() => navigate("/new_page")}
        title="Back to Workspace"
        aria-label="Back to Workspace"
      >
        <ArrowLeft size={16} /> <span className="back-btn-text">Workspace</span>
      </button>
      <ThemeToggle isDarkMode={isDarkMode} toggleTheme={toggleTheme} />

      {isMobileView && (
        <MobileSidebarToggle
          isSidebarVisible={isSidebarVisible}
          toggleSidebar={toggleSidebar}
        />
      )}

      {isMobileView ? (
        <>
          <div
            className={`diary-sidebar ${isSidebarVisible ? "visible" : "hidden"}`}
          >
            <DiarySidebar
              entries={entries}
              selectedEntryId={selectedEntry?._id}
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
              loadError={loadError}
            />
          </div>

          <div
            className={`diary-main-content ${!isSidebarVisible ? "visible" : "hidden"}`}
          >
            <DiaryForm
              onSave={handleSaveEntry}
              onUpdate={handleUpdateEntry}
              onDelete={handleDeleteEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
            />
          </div>
        </>
      ) : (
        <>
          <div className="diary-sidebar">
            <DiarySidebar
              entries={entries}
              selectedEntryId={selectedEntry?._id}
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
              loadError={loadError}
            />
          </div>

          <div className="diary-main-content">
            <DiaryForm
              onSave={handleSaveEntry}
              onUpdate={handleUpdateEntry}
              onDelete={handleDeleteEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default DiaryApp;
