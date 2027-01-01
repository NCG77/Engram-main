import React, { useState, useEffect, useCallback } from "react";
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

const DiaryForm = ({
  onSave,
  selectedEntry,
  onBack,
  isDarkMode,
  formResetCount,
}) => {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [isViewing, setIsViewing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    } else {
      setIsViewing(false);
      setTitle("");
      setContent("");
    }
  }, [selectedEntry]);

  useEffect(() => {
    if (formResetCount > 0 && !selectedEntry) {
      setTitle("");
      setContent("");
    }
  }, [formResetCount, selectedEntry]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const saved = await onSave({ title, content });
      if (saved) {
        setTitle("");
        setContent("");
      }
    } finally {
      setIsSubmitting(false);
    }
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

      <button type="submit" className="submit-button" disabled={isSubmitting}>
        {isSubmitting ? "Saving..." : "Submit Entry"}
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

const DiaryErrorBanner = ({ bannerError, onDismiss, isRetrying }) => {
  if (!bannerError) return null;

  return (
    <div className="diary-error-banner" role="alert">
      <span className="diary-error-message">{bannerError.message}</span>
      <div className="diary-error-actions">
        {bannerError.onRetry && (
          <button
            type="button"
            className="diary-banner-retry-btn"
            onClick={bannerError.onRetry}
            disabled={isRetrying}
          >
            {isRetrying ? "Retrying..." : "Retry"}
          </button>
        )}
        <button
          type="button"
          className="diary-banner-dismiss-btn"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          Dismiss
        </button>
      </div>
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
  const [bannerError, setBannerError] = useState(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [formResetCount, setFormResetCount] = useState(0);

  const apiBaseUrl =
    import.meta.env.VITE_REACT_APP_BACKEND_BASEURL || "http://localhost:5000";

  const loadEntries = useCallback(async () => {
    setIsRetrying(true);
    setBannerError(null);
    try {
      const data = await getDiaryEntries();
      setEntries(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load diary entries", err);
      setBannerError({
        message:
          "Could not load diary entries. Please make sure you're logged in.",
        onRetry: () => loadEntries(),
      });
    } finally {
      setIsRetrying(false);
    }
  }, []);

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

    loadEntries();

    return () => {
      document.body.classList.remove("dark-mode", "light-mode");
      document.body.removeAttribute("data-theme");
      document.body.style.backgroundColor = "";
      document.body.style.color = "";
    };
  }, [loadEntries]);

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

  const syncAuraPersonality = useCallback(async () => {
    setIsRetrying(true);
    setBannerError(null);
    try {
      const token = localStorage.getItem("token");
      const auraRes = await fetch(`${apiBaseUrl}/api/aura/update`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!auraRes.ok) {
        throw new Error(`Aura update failed with status ${auraRes.status}`);
      }
      const auraData = await auraRes.json();
      console.log("Updated aura/personality:", auraData.personality);
    } catch (err) {
      console.error("Failed to update aura", err);
      setBannerError({
        message:
          "Your diary entry was saved, but updating your digital twin failed.",
        onRetry: () => syncAuraPersonality(),
      });
    } finally {
      setIsRetrying(false);
    }
  }, [apiBaseUrl]);

  const handleSaveEntry = async ({ title, content }) => {
    setIsRetrying(true);
    setBannerError(null);
    try {
      const data = await createDiaryEntry({ title, content });
      setEntries((prev) => [data.diaryEntry, ...prev]);
      setSelectedEntry(null);
      setFormResetCount((count) => count + 1);
      if (isMobileView) {
        setIsSidebarVisible(false);
      }
    } catch (err) {
      console.error("Failed to create diary entry", err);
      setBannerError({
        message:
          "Could not save your diary entry. Your draft is still here—please try again.",
        onRetry: () => handleSaveEntry({ title, content }),
      });
      setIsRetrying(false);
      return false;
    }

    await syncAuraPersonality();
    return true;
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
            <DiaryErrorBanner
              bannerError={bannerError}
              onDismiss={() => setBannerError(null)}
              isRetrying={isRetrying}
            />
            <DiaryForm
              onSave={handleSaveEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
              formResetCount={formResetCount}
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
            <DiaryErrorBanner
              bannerError={bannerError}
              onDismiss={() => setBannerError(null)}
              isRetrying={isRetrying}
            />
            <DiaryForm
              onSave={handleSaveEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
              formResetCount={formResetCount}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default DiaryApp;
