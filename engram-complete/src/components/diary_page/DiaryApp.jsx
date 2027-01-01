import React, { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getDiaryEntries, createDiaryEntry } from "../../api/index";
import {
  DATE_FILTER_OPTIONS,
  STARTER_TEMPLATES,
  normalizeTags,
  getEntryTags,
  extractUniqueTags,
  filterDiaryEntries,
  hasCustomUnsavedText,
  loadDiaryDraft,
  saveDiaryDraft,
  clearDiaryDraft,
} from "./diaryUtils";
import "./DiaryApp.css";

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

const SearchIcon = ({ size = 16 }) => (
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
    <circle cx="11" cy="11" r="8" />
    <path d="M21 21l-4.35-4.35" />
  </svg>
);

const formatDateTime = (dateStr) => {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.getDate().toString().padStart(2, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const year = date.getFullYear();
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${day}-${month}-${year} ${hours}:${minutes}`;
};

const ThemeToggle = ({ isDarkMode, toggleTheme }) => {
  return (
    <button
      type="button"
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
      type="button"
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
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [isTagInputOpen, setIsTagInputOpen] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState(null);
  const [pendingTemplate, setPendingTemplate] = useState(null);
  const [draftStatus, setDraftStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isViewing, setIsViewing] = useState(false);

  const isHydratingRef = useRef(true);
  const tagInputRef = useRef(null);

  useEffect(() => {
    if (selectedEntry) {
      setIsViewing(true);
      setPendingTemplate(null);
    } else {
      isHydratingRef.current = true;
      setIsViewing(false);
      const savedDraft = loadDiaryDraft();
      if (savedDraft) {
        setTitle(savedDraft.title);
        setContent(savedDraft.content);
        setTags(savedDraft.tags);
        setActiveTemplateId(savedDraft.templateId);
        setDraftStatus("Draft saved locally");
      } else {
        setTitle("");
        setContent("");
        setTags([]);
        setActiveTemplateId(null);
        setDraftStatus("");
      }
      setTagInput("");
      setIsTagInputOpen(false);
      setPendingTemplate(null);
    }
  }, [selectedEntry]);

  useEffect(() => {
    if (isViewing) return undefined;

    if (isHydratingRef.current) {
      isHydratingRef.current = false;
      return undefined;
    }

    const hasDraftContent =
      title.trim().length > 0 ||
      content.trim().length > 0 ||
      tags.length > 0;

    if (!hasDraftContent) {
      clearDiaryDraft();
      setDraftStatus("");
      return undefined;
    }

    setDraftStatus("Saving draft...");
    const timer = setTimeout(() => {
      const saved = saveDiaryDraft({
        title,
        content,
        tags,
        templateId: activeTemplateId,
      });
      setDraftStatus(saved ? "Draft saved locally" : "");
    }, 450);

    return () => clearTimeout(timer);
  }, [title, content, tags, activeTemplateId, isViewing]);

  useEffect(() => {
    if (isTagInputOpen && tagInputRef.current) {
      tagInputRef.current.focus();
    }
  }, [isTagInputOpen]);

  const commitTagInput = (rawValue) => {
    const parsed = normalizeTags(rawValue);
    if (parsed.length > 0) {
      setTags((prev) => normalizeTags([...prev, ...parsed]));
    }
    setTagInput("");
  };

  const handleTagInputKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (tagInput.trim()) {
        commitTagInput(tagInput);
      }
    } else if (e.key === "Escape") {
      setTagInput("");
      setIsTagInputOpen(false);
    } else if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleTagInputBlur = () => {
    if (tagInput.trim()) {
      commitTagInput(tagInput);
    }
    setIsTagInputOpen(false);
  };

  const handleRemoveTag = (tagToRemove) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const applyTemplate = (template) => {
    setTitle(template.title);
    setContent(template.content);
    setActiveTemplateId(template.id);
    if (tags.length === 0 && template.suggestedTags?.length) {
      setTags(normalizeTags(template.suggestedTags));
    }
    setPendingTemplate(null);
  };

  const handleTemplateClick = (template) => {
    if (hasCustomUnsavedText(title, content)) {
      setPendingTemplate(template);
      return;
    }
    applyTemplate(template);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim() || isSubmitting) return;

    const finalTags = tagInput.trim()
      ? normalizeTags([...tags, ...normalizeTags(tagInput)])
      : normalizeTags(tags);

    setIsSubmitting(true);
    try {
      const ok = await onSave({
        title: title.trim() || "Untitled",
        content: content.trim(),
        tags: finalTags,
      });
      if (ok !== false) {
        clearDiaryDraft();
        isHydratingRef.current = true;
        setTitle("");
        setContent("");
        setTags([]);
        setTagInput("");
        setIsTagInputOpen(false);
        setActiveTemplateId(null);
        setPendingTemplate(null);
        setDraftStatus("");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isViewing && selectedEntry) {
    const entryTags = getEntryTags(selectedEntry);

    return (
      <div
        className={`journal-display ${isDarkMode ? "dark-mode" : "light-mode"}`}
      >
        <button
          type="button"
          onClick={onBack}
          className="back-button"
        >
          <ArrowLeft size={16} />
          <span>New Entry</span>
        </button>

        <h1 className="entry-title">{selectedEntry.title || "Untitled"}</h1>

        <div className="entry-date">
          {formatDateTime(selectedEntry.createdAt)}
        </div>

        {entryTags.length > 0 && (
          <div className="entry-read-tags" aria-label="Entry tags">
            {entryTags.map((tag) => (
              <span key={tag} className="entry-tag-pill">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="entry-content">{selectedEntry.content}</div>
      </div>
    );
  }

  return (
    <form
      className={`diary-form ${isDarkMode ? "dark-mode" : "light-mode"}`}
      onSubmit={handleSubmit}
    >
      <div
        className="template-chips-row"
        role="group"
        aria-label="Starter templates"
      >
        {STARTER_TEMPLATES.map((template) => {
          const isActive = activeTemplateId === template.id;
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => handleTemplateClick(template)}
              className={`template-chip ${isActive ? "active" : ""}`}
              aria-pressed={isActive}
            >
              {template.label}
            </button>
          );
        })}
      </div>

      {pendingTemplate && (
        <div
          className="template-confirm-banner"
          role="alertdialog"
          aria-label="Confirm template replacement"
        >
          <span className="template-confirm-text">
            Replace your current draft with &ldquo;{pendingTemplate.label}&rdquo;?
          </span>
          <div className="template-confirm-actions">
            <button
              type="button"
              className="template-confirm-btn primary"
              onClick={() => applyTemplate(pendingTemplate)}
            >
              Replace draft
            </button>
            <button
              type="button"
              className="template-confirm-btn secondary"
              onClick={() => setPendingTemplate(null)}
            >
              Keep writing
            </button>
          </div>
        </div>
      )}

      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Entry title..."
        className="diary-title-input"
        aria-label="Entry title"
      />

      <div className="composer-tags-row" aria-label="Entry tags">
        {tags.map((tag) => (
          <span key={tag} className="composer-tag-pill">
            <span>{tag}</span>
            <button
              type="button"
              className="remove-tag-btn"
              onClick={() => handleRemoveTag(tag)}
              aria-label={`Remove ${tag} tag`}
            >
              ×
            </button>
          </span>
        ))}

        {isTagInputOpen ? (
          <input
            ref={tagInputRef}
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={handleTagInputKeyDown}
            onBlur={handleTagInputBlur}
            placeholder="tag1, tag2 (Enter)"
            className="composer-tag-input"
            aria-label="Add tags"
          />
        ) : (
          <button
            type="button"
            className="add-tag-btn"
            onClick={() => setIsTagInputOpen(true)}
          >
            + Add tag
          </button>
        )}
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Write your diary entry here..."
        className="diary-content-input"
        aria-label="Diary entry content"
        required
      />

      <div className="diary-form-footer">
        <span
          className="draft-status-text"
          role="status"
          aria-live="polite"
        >
          {draftStatus}
        </span>

        <button
          type="submit"
          className="submit-button"
          disabled={isSubmitting || !content.trim()}
        >
          {isSubmitting ? "Saving..." : "Submit Entry"}
        </button>
      </div>
    </form>
  );
};

const DiarySidebar = ({
  entries,
  selectedEntryId,
  onSelectEntry,
  isDarkMode,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [dateRange, setDateRange] = useState("all");
  const [selectedTags, setSelectedTags] = useState([]);

  const availableTags = useMemo(() => extractUniqueTags(entries), [entries]);

  const filteredEntries = useMemo(
    () =>
      filterDiaryEntries(entries, {
        searchQuery,
        dateRange,
        selectedTags,
      }),
    [entries, searchQuery, dateRange, selectedTags],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    dateRange !== "all" ||
    selectedTags.length > 0;

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const resetFilters = () => {
    setSearchQuery("");
    setDateRange("all");
    setSelectedTags([]);
  };

  const countLabel = `${filteredEntries.length} matching ${
    filteredEntries.length === 1 ? "entry" : "entries"
  }`;

  return (
    <div
      className={`diary-entries-list ${isDarkMode ? "dark-mode" : "light-mode"}`}
    >
      <div className="sidebar-header">
        <h1 className="entries-title">My Diary Entries</h1>

        <div className="sidebar-search-wrapper">
          <span className="sidebar-search-icon">
            <SearchIcon size={15} />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search entries or tags..."
            className="sidebar-search-input"
            aria-label="Search entries or tags"
          />
          {searchQuery && (
            <button
              type="button"
              className="sidebar-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        <div className="sidebar-filters">
          <div
            className="filter-chip-row"
            role="group"
            aria-label="Date range filters"
          >
            {DATE_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateRange(opt.id)}
                className={`filter-chip ${dateRange === opt.id ? "active" : ""}`}
                aria-label={opt.ariaLabel}
                aria-pressed={dateRange === opt.id}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {availableTags.length > 0 && (
            <div
              className="filter-chip-row tag-filter-row"
              role="group"
              aria-label="Tag filters"
            >
              {availableTags.map((tag) => {
                const isSelected = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`filter-chip ${isSelected ? "active" : ""}`}
                    aria-pressed={isSelected}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="sidebar-count-bar">
          <span className="sidebar-count-text">{countLabel}</span>
          {hasActiveFilters && (
            <button
              type="button"
              className="sidebar-reset-link"
              onClick={resetFilters}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="sidebar-entries-scroll">
        {entries.length === 0 ? (
          <div className="sidebar-empty-state">
            <p className="no-entries-message">No entries yet. Start writing!</p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="sidebar-empty-state">
            <p className="no-entries-message">
              No entries match your current filters.
            </p>
            <button
              type="button"
              className="reset-filters-button"
              onClick={resetFilters}
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredEntries.map((entry) => {
            const entryTags = getEntryTags(entry);
            const isSelected = selectedEntryId && entry._id === selectedEntryId;
            return (
              <button
                key={entry._id}
                type="button"
                className={`journal-entry ${isSelected ? "selected" : ""}`}
                onClick={() => onSelectEntry(entry)}
              >
                <h3 className="entry-item-title">
                  {entry.title || "Untitled"}
                </h3>
                <p className="entry-item-date">
                  {formatDateTime(entry.createdAt)}
                </p>
                {entryTags.length > 0 && (
                  <div className="entry-item-tags">
                    {entryTags.map((tag) => (
                      <span key={tag} className="entry-tag-pill">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })
        )}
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

    let isMounted = true;

    (async () => {
      try {
        const data = await getDiaryEntries();
        if (isMounted && Array.isArray(data)) {
          setEntries(data);
        }
      } catch (err) {
        console.error("Failed to load diary entries", err);
      }
    })();

    return () => {
      isMounted = false;
      document.body.classList.remove("dark-mode", "light-mode");
      document.body.removeAttribute("data-theme");
      document.body.style.backgroundColor = "";
      document.body.style.color = "";
    };
  }, []);

  const toggleTheme = () => {
    setIsDarkMode((prev) => {
      const next = !prev;
      localStorage.setItem("diary-theme", next ? "dark" : "light");
      return next;
    });
  };

  const toggleSidebar = () => {
    setIsSidebarVisible((prev) => !prev);
  };

  const handleSaveEntry = async ({ title, content, tags = [] }) => {
    try {
      const token = localStorage.getItem("token");
      const data = await createDiaryEntry({ title, content, tags });
      if (data?.diaryEntry) {
        setEntries((prev) => [data.diaryEntry, ...prev]);
      }
      setSelectedEntry(null);
      if (isMobileView) {
        setIsSidebarVisible(false);
      }

      fetch(
        `${import.meta.env.VITE_REACT_APP_BACKEND_BASEURL}/api/aura/update`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((auraData) => {
          if (auraData?.personality) {
            console.log("Updated aura/personality:", auraData.personality);
          }
        })
        .catch((err) => {
          console.error("Failed to update aura", err);
        });

      return true;
    } catch (err) {
      console.error("Failed to create entry", err);
      alert("Something went wrong. Please try again.");
      return false;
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
        type="button"
        className="page-back-button"
        onClick={() => navigate("/new_page")}
        title="Back to Workspace"
        aria-label="Back to Workspace"
      >
        <ArrowLeft size={15} />
        <span className="back-btn-text">Workspace</span>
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
          <aside
            className={`diary-sidebar ${isSidebarVisible ? "visible" : "hidden"}`}
          >
            <DiarySidebar
              entries={entries}
              selectedEntryId={selectedEntry?._id || null}
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
            />
          </aside>

          <main
            className={`diary-main-content ${!isSidebarVisible ? "visible" : "hidden"}`}
          >
            <DiaryForm
              onSave={handleSaveEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
            />
          </main>
        </>
      ) : (
        <>
          <aside className="diary-sidebar">
            <DiarySidebar
              entries={entries}
              selectedEntryId={selectedEntry?._id || null}
              onSelectEntry={handleSelectEntry}
              isDarkMode={isDarkMode}
            />
          </aside>

          <main className="diary-main-content">
            <DiaryForm
              onSave={handleSaveEntry}
              selectedEntry={selectedEntry}
              onBack={handleBack}
              isDarkMode={isDarkMode}
            />
          </main>
        </>
      )}
    </div>
  );
};

export default DiaryApp;
