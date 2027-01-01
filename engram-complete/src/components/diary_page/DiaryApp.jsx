import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getDiaryEntries, createDiaryEntry } from "../../api/index";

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

const DiaryForm = ({ onSave, selectedEntry, onBack, isDarkMode }) => {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isViewing, setIsViewing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const isSavingRef = useRef(false);
  const isMountedRef = useRef(true);
  const successTimerRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, []);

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
      setSaveError(null);
      setSaveSuccess(false);
    } else {
      setIsViewing(false);
      setTitle("");
      setContent("");
      setSaveError(null);
    }
  }, [selectedEntry]);

  const submitEntry = async () => {
    if (isSavingRef.current || !content.trim()) return;

    isSavingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }

    try {
      await onSave({ title, content });
      if (!isMountedRef.current) return;
      setTitle("");
      setContent("");
      setSaveSuccess(true);
      successTimerRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          setSaveSuccess(false);
        }
      }, 4000);
    } catch (err) {
      console.error("Failed to save diary entry", err);
      if (!isMountedRef.current) return;
      setSaveError("Could not save your entry. Your draft is still here.");
    } finally {
      isSavingRef.current = false;
      if (isMountedRef.current) {
        setIsSaving(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submitEntry();
  };

  const handleTitleChange = (e) => {
    setTitle(e.target.value);
    if (saveSuccess) setSaveSuccess(false);
  };

  const handleContentChange = (e) => {
    setContent(e.target.value);
    if (saveSuccess) setSaveSuccess(false);
  };

  const handleBackClick = () => {
    onBack();
  };

  if (isViewing && selectedEntry) {
    return (
      <div
        className={`journal-display ${isDarkMode ? "dark-mode" : "light-mode"}`}
      >
        <button onClick={handleBackClick} className="back-button">
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>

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
        onChange={handleTitleChange}
        placeholder="Enter your title here..."
        className="diary-title-input"
        disabled={isSaving}
      />

      <textarea
        value={content}
        onChange={handleContentChange}
        placeholder="Write your diary entry here..."
        className="diary-content-input"
        disabled={isSaving}
        required
      />

      {saveError && (
        <div
          className="diary-status-banner diary-error-banner"
          role="alert"
        >
          <p className="diary-status-text">{saveError}</p>
          <button
            type="button"
            className="banner-retry-button"
            onClick={submitEntry}
            disabled={isSaving}
          >
            Retry
          </button>
        </div>
      )}

      {!saveError && saveSuccess && (
        <div
          className="diary-status-banner diary-success-banner"
          role="status"
          aria-live="polite"
        >
          <p className="diary-status-text">Entry saved.</p>
        </div>
      )}

      <div className="diary-form-actions">
        <button
          type="submit"
          className="submit-button"
          disabled={isSaving}
          aria-busy={isSaving}
        >
          {isSaving ? "Saving..." : "Submit Entry"}
        </button>
      </div>
    </form>
  );
};

const DiarySidebar = ({
  entries,
  onSelectEntry,
  isDarkMode,
  isLoading,
  loadError,
  onRetry,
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

      {isLoading ? (
        <div
          className="sidebar-loading"
          role="status"
          aria-live="polite"
        >
          <span className="sidebar-loading-dot" aria-hidden="true" />
          <span>Loading entries...</span>
        </div>
      ) : (
        <>
          {loadError && (
            <div className="sidebar-error-panel" role="alert">
              <p className="sidebar-error-text">{loadError}</p>
              <button
                type="button"
                className="sidebar-retry-button"
                onClick={onRetry}
              >
                Retry
              </button>
            </div>
          )}

          {!loadError && entries.length === 0 ? (
            <p className="no-entries-message">No entries yet. Start writing!</p>
          ) : (
            entries.map((entry) => (
              <div
                key={entry._id}
                className="journal-entry"
                onClick={() => onSelectEntry(entry)}
              >
                <h3 className="entry-item-title">{entry.title || "Untitled"}</h3>
                <p className="entry-item-date">
                  {formatDateTime(entry.createdAt)}
                </p>
              </div>
            ))
          )}
        </>
      )}
    </div>
  );
};

const DiaryApp = () => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState([]);
  const [isLoadingEntries, setIsLoadingEntries] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadCount, setReloadCount] = useState(0);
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

    return () => {
      document.body.classList.remove("dark-mode", "light-mode");
      document.body.removeAttribute("data-theme");
      document.body.style.backgroundColor = "";
      document.body.style.color = "";
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const loadEntries = async () => {
      setIsLoadingEntries(true);
      setLoadError(null);
      try {
        const data = await getDiaryEntries();
        if (!isCancelled) {
          setEntries(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Failed to load diary entries", err);
        if (!isCancelled) {
          setLoadError(
            "Could not load diary entries. Please check your connection and try again.",
          );
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingEntries(false);
        }
      }
    };

    loadEntries();

    return () => {
      isCancelled = true;
    };
  }, [reloadCount]);

  const handleRetryLoad = () => {
    setReloadCount((prev) => prev + 1);
  };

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
    const data = await createDiaryEntry({ title, content });
    setEntries((prevEntries) => [data.diaryEntry, ...prevEntries]);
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
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
              isLoading={isLoadingEntries}
              loadError={loadError}
              onRetry={handleRetryLoad}
            />
          </div>

          <div
            className={`diary-main-content ${!isSidebarVisible ? "visible" : "hidden"}`}
          >
            <DiaryForm
              onSave={handleSaveEntry}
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
              isLoading={isLoadingEntries}
              loadError={loadError}
              onRetry={handleRetryLoad}
            />
          </div>

          <div className="diary-main-content">
            <DiaryForm
              onSave={handleSaveEntry}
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
