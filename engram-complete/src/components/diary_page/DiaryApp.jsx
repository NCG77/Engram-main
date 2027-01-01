import React, { useState, useEffect } from "react";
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [actionError, setActionError] = useState("");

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
      setConfirmingDelete(false);
      setActionError("");
    } else {
      setIsViewing(false);
      setIsEditing(false);
      setConfirmingDelete(false);
      setActionError("");
      setTitle("");
      setContent("");
    }
  }, [selectedEntry]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!content.trim()) return;
    onSave({ title, content });
    setTitle("");
    setContent("");
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEntry || !content.trim() || isMutating) return;
    setActionError("");
    setIsMutating(true);
    try {
      await onUpdate(selectedEntry._id, { title, content });
      setIsEditing(false);
    } catch (err) {
      setActionError(err.message || "Failed to update diary entry.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!selectedEntry || isMutating) return;
    setActionError("");
    setIsMutating(true);
    try {
      await onDelete(selectedEntry._id);
      setConfirmingDelete(false);
    } catch (err) {
      setActionError(err.message || "Failed to delete diary entry.");
    } finally {
      setIsMutating(false);
    }
  };

  const handleCancelEdit = () => {
    setTitle(selectedEntry?.title || "");
    setContent(selectedEntry?.content || "");
    setIsEditing(false);
    setActionError("");
  };

  const handleBackClick = () => {
    setIsEditing(false);
    setConfirmingDelete(false);
    setActionError("");
    onBack();
  };

  if (isViewing && selectedEntry) {
    if (isEditing) {
      return (
        <form
          className={`diary-form ${isDarkMode ? "dark-mode" : "light-mode"}`}
          onSubmit={handleUpdateSubmit}
        >
          <div className="entry-toolbar">
            <button
              type="button"
              onClick={handleCancelEdit}
              className="back-button"
              disabled={isMutating}
            >
              <ArrowLeft size={16} />
              <span>Cancel Edit</span>
            </button>
          </div>

          {actionError && (
            <div className="entry-error-banner" role="alert">
              {actionError}
            </div>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter your title here..."
            className="diary-title-input"
            disabled={isMutating}
          />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your diary entry here..."
            className="diary-content-input"
            required
            disabled={isMutating}
          />

          <div className="entry-edit-actions">
            <button
              type="button"
              className="entry-secondary-btn"
              onClick={handleCancelEdit}
              disabled={isMutating}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="submit-button inline-submit-button"
              disabled={isMutating || !content.trim()}
            >
              {isMutating ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      );
    }

    return (
      <div
        className={`journal-display ${isDarkMode ? "dark-mode" : "light-mode"}`}
      >
        <div className="entry-toolbar">
          <button onClick={handleBackClick} className="back-button">
            <ArrowLeft size={16} />
            <span>Back</span>
          </button>

          <div className="entry-actions">
            <button
              type="button"
              className="entry-action-btn"
              onClick={() => {
                setConfirmingDelete(false);
                setActionError("");
                setIsEditing(true);
              }}
              disabled={isMutating}
            >
              Edit
            </button>
            <button
              type="button"
              className="entry-action-btn danger"
              onClick={() => {
                setActionError("");
                setConfirmingDelete(true);
              }}
              disabled={isMutating}
            >
              Delete
            </button>
          </div>
        </div>

        {confirmingDelete && (
          <div className="entry-delete-confirm" role="alertdialog" aria-label="Confirm diary deletion">
            <span className="entry-delete-confirm-text">
              Delete this diary entry permanently? This cannot be undone.
            </span>
            <div className="entry-delete-confirm-actions">
              <button
                type="button"
                className="entry-secondary-btn"
                onClick={() => setConfirmingDelete(false)}
                disabled={isMutating}
              >
                Cancel
              </button>
              <button
                type="button"
                className="entry-action-btn danger solid"
                onClick={handleConfirmDelete}
                disabled={isMutating}
              >
                {isMutating ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        )}

        {actionError && (
          <div className="entry-error-banner" role="alert">
            {actionError}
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
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Enter your title here..."
        className="diary-title-input"
      />

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Write your diary entry here..."
        className="diary-content-input"
        required
      />

      <button type="submit" className="submit-button">
        Submit Entry
      </button>
    </form>
  );
};

const DiarySidebar = ({ entries, onSelectEntry, isDarkMode }) => {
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

      {entries.length === 0 ? (
        <p className="no-entries-message">No entries yet. Start writing!</p>
      ) : (
        entries.map((entry) => (
          <div
            key={entry._id}
            className="journal-entry"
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
        }
      } catch (err) {
        console.error("Failed to load diary entries", err);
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
    try {
      const token = localStorage.getItem("token");
      const data = await createDiaryEntry({ title, content });
      setEntries([data.diaryEntry, ...entries]);
      setSelectedEntry(null);
      if (isMobileView) {
        setIsSidebarVisible(false);
      }
      const auraRes = await fetch(
        `${import.meta.env.VITE_REACT_APP_BACKEND_BASEURL}/api/aura/update`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      const auraData = await auraRes.json();
      console.log("Updated aura/personality:", auraData.personality);
    } catch (err) {
      console.error("Failed to create entry or update aura", err);
      alert("Something went wrong. Please try again.");
    }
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
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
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
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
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
