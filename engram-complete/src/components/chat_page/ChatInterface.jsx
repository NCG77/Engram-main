import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./ChatInterface.css";

const OCEAN_TRAITS = [
  { key: "Openness", reviewKey: "openness", label: "Openness" },
  {
    key: "Conscientiousness",
    reviewKey: "conscientiousness",
    label: "Conscientiousness",
  },
  { key: "Extraversion", reviewKey: "extraversion", label: "Extraversion" },
  { key: "Agreeableness", reviewKey: "agreeableness", label: "Agreeableness" },
  { key: "Neuroticism", reviewKey: "neuroticism", label: "Neuroticism" },
];

const EXTENDED_TRAITS = [
  { key: "Relations", label: "Relations" },
  { key: "Other", label: "Other" },
  { key: "Style", label: "Style" },
];

const ALL_TRAIT_KEYS = [
  ...OCEAN_TRAITS.map((trait) => trait.key),
  ...EXTENDED_TRAITS.map((trait) => trait.key),
];

const MAX_TRAIT_DESCRIPTION_LENGTH = 600;

const DEFAULT_OCEAN_RATINGS = {
  openness: 7,
  conscientiousness: 7,
  extraversion: 7,
  agreeableness: 7,
  neuroticism: 7,
};

function formatMemoryDate(dateValue) {
  if (!dateValue) return "";
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return "";
  const nowYear = new Date().getFullYear();
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(parsed.getFullYear() !== nowYear ? { year: "numeric" } : {}),
  });
}

function formatTraitScoreBadge(accuracy, reviewKey) {
  const reviewsCount = Number(accuracy?.sampleCounts?.reviews) || 0;
  if (reviewsCount <= 0) return null;
  const pct = accuracy?.breakdown?.[reviewKey];
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return null;
  }
  const outOfTen = Math.round(Number(pct) / 10);
  return `${Math.max(0, Math.min(10, outOfTen))}/10`;
}

function TraitRatingPopover({
  initialRatings,
  onSubmit,
  onClose,
  submitting,
  error,
}) {
  const [ratings, setRatings] = useState(() => ({
    ...DEFAULT_OCEAN_RATINGS,
    ...(initialRatings || {}),
  }));

  const handleSliderChange = (reviewKey, value) => {
    setRatings((prev) => ({
      ...prev,
      [reviewKey]: Number(value),
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(ratings);
  };

  return (
    <div
      className="trait-rating-popover"
      role="dialog"
      aria-label="Rate OCEAN Fidelity"
    >
      <div className="trait-rating-header">
        <h3>Rate OCEAN Fidelity (0-10)</h3>
        <button
          type="button"
          className="trait-rating-close"
          onClick={onClose}
          aria-label="Close rating popover"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
      <form onSubmit={handleSubmit} className="trait-rating-form">
        <div className="trait-rating-sliders">
          {OCEAN_TRAITS.map((trait) => (
            <label key={trait.reviewKey} className="trait-slider-row">
              <div className="trait-slider-meta">
                <span>{trait.label}</span>
                <span className="trait-slider-value">
                  {ratings[trait.reviewKey]}
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="10"
                step="1"
                value={ratings[trait.reviewKey]}
                onChange={(e) =>
                  handleSliderChange(trait.reviewKey, e.target.value)
                }
                aria-label={`${trait.label} fidelity rating`}
                className="trait-slider-input"
              />
            </label>
          ))}
        </div>
        {error && (
          <p className="trait-rating-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="trait-rating-submit"
          disabled={submitting}
        >
          {submitting ? "Submitting..." : "Submit Ratings"}
        </button>
      </form>
    </div>
  );
}

function PersonaInspectorDrawer({
  isOpen,
  onClose,
  personality,
  accuracy,
  onSaveTrait,
}) {
  const [editingTrait, setEditingTrait] = useState(null);
  const [draftText, setDraftText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingTrait(null);
      setSaveError(null);
    }
  }, [isOpen]);

  const startEdit = (traitKey) => {
    setEditingTrait(traitKey);
    setDraftText(personality?.[traitKey]?.Description || "");
    setSaveError(null);
  };

  const cancelEdit = () => {
    setEditingTrait(null);
    setDraftText("");
    setSaveError(null);
  };

  const handleSave = async (traitKey) => {
    const trimmed = draftText.trim();
    if (trimmed.length > MAX_TRAIT_DESCRIPTION_LENGTH) {
      setSaveError(
        `Description must be at most ${MAX_TRAIT_DESCRIPTION_LENGTH} characters.`,
      );
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSaveTrait(traitKey, trimmed);
      setEditingTrait(null);
      setDraftText("");
    } catch (err) {
      setSaveError(err.message || "Failed to save trait update.");
    } finally {
      setSaving(false);
    }
  };

  const renderTraitCard = (traitKey, label, scoreBadge = null, showHeader = true) => {
    const isEditing = editingTrait === traitKey;
    const description = personality?.[traitKey]?.Description || "";

    return (
      <div
        key={traitKey}
        className={`inspector-card ${isEditing ? "editing" : ""}`}
      >
        {showHeader && (
          <div className="inspector-card-head">
            <span className="inspector-card-title">{label}</span>
            <div className="inspector-card-meta">
              {scoreBadge && (
                <span className="inspector-score-badge">{scoreBadge}</span>
              )}
              {isEditing ? (
                <span className="inspector-editing-tag">Editing</span>
              ) : (
                <button
                  type="button"
                  className="inspector-edit-btn"
                  onClick={() => startEdit(traitKey)}
                  aria-label={`Edit ${label}`}
                >
                  Edit
                </button>
              )}
            </div>
          </div>
        )}

        {isEditing ? (
          <div className="inspector-editor">
            <textarea
              className="inspector-textarea"
              rows={3}
              maxLength={MAX_TRAIT_DESCRIPTION_LENGTH}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              aria-label={`${label} description`}
              disabled={saving}
            />
            {saveError && (
              <p className="inspector-save-error" role="alert">
                {saveError}
              </p>
            )}
            <div className="inspector-editor-footer">
              <span className="inspector-char-count">
                {draftText.length}/{MAX_TRAIT_DESCRIPTION_LENGTH}
              </span>
              <div className="inspector-editor-actions">
                <button
                  type="button"
                  className="inspector-cancel-btn"
                  onClick={cancelEdit}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="inspector-save-btn"
                  onClick={() => handleSave(traitKey)}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <p className="inspector-card-body">
            {description || "No description recorded yet."}
          </p>
        )}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="inspector-overlay"
        onClick={onClose}
        aria-hidden="true"
      ></div>
      <aside
        className="inspector-drawer"
        aria-label="Persona and Memory Inspector"
      >
        <div className="inspector-header">
          <h2>Persona &amp; Memory Inspector</h2>
          <button
            type="button"
            className="icon-btn inspector-close-btn"
            onClick={onClose}
            aria-label="Close inspector"
            title="Close inspector"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>

        <div className="inspector-body">
          <section className="inspector-section">
            <h3 className="inspector-section-title">OCEAN Profile</h3>
            <div className="inspector-card-list">
              {OCEAN_TRAITS.map((trait) =>
                renderTraitCard(
                  trait.key,
                  trait.label,
                  formatTraitScoreBadge(accuracy, trait.reviewKey),
                  true,
                ),
              )}
            </div>
          </section>

          {EXTENDED_TRAITS.map((trait) => {
            const isEditing = editingTrait === trait.key;
            return (
              <section key={trait.key} className="inspector-section">
                <div className="inspector-section-head">
                  <h3 className="inspector-section-title">{trait.label}</h3>
                  {isEditing ? (
                    <span className="inspector-editing-tag">Editing</span>
                  ) : (
                    <button
                      type="button"
                      className="inspector-edit-btn"
                      onClick={() => startEdit(trait.key)}
                      aria-label={`Edit ${trait.label}`}
                    >
                      Edit
                    </button>
                  )}
                </div>
                {renderTraitCard(trait.key, trait.label, null, false)}
              </section>
            );
          })}
        </div>
      </aside>
    </>
  );
}

const QUALITY_METRICS = [
  {
    key: "humanFidelity",
    label: "Personality match",
    hint: "Your trait ratings of how much the twin sounded like you",
  },
  {
    key: "humanLikeness",
    label: "Sounded like you",
    hint: "Thumbs on replies",
  },
  {
    key: "memoryGrounding",
    label: "Memory use",
    hint: "How much replies used your diary",
  },
  {
    key: "inCharacter",
    label: "Stayed in character",
    hint: "Did not slip into chatbot voice",
  },
];

function formatScore(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "—";
  }
  return `${Number(value).toFixed(1)}%`;
}

function qualityTone(value) {
  const n = Number(value);
  if (Number.isNaN(n)) return "muted";
  if (n >= 70) return "good";
  if (n >= 40) return "ok";
  return "low";
}

function AccuracyBreakdown({ accuracy }) {
  const breakdown = accuracy?.breakdown || {};
  const samples = accuracy?.sampleCounts || {};
  const reviews = Number(samples.reviews) || 0;
  const turns = Number(samples.turns) || 0;
  const overall = Number(accuracy?.overallScore) || 0;
  const hasSignal = reviews > 0 || turns > 0;

  return (
    <div className="accuracy-breakdown">
      <div className="accuracy-overall">
        <span className={`accuracy-overall-score ${qualityTone(overall)}`}>
          {overall.toFixed(1)}%
        </span>
        <span className="accuracy-overall-label">twin quality</span>
      </div>
      {!hasSignal ? (
        <p className="accuracy-empty">
          Chat a bit and rate replies. Quality shows up after the first answer.
        </p>
      ) : (
        <>
          {QUALITY_METRICS.map((metric) => {
            const score = Number(breakdown[metric.key]);
            const width = Number.isNaN(score) ? 0 : Math.max(0, Math.min(100, score));
            return (
              <div key={metric.key} className="quality-metric" title={metric.hint}>
                <div className="quality-metric-head">
                  <span>{metric.label}</span>
                  <span className={qualityTone(score)}>{formatScore(score)}</span>
                </div>
                <div className="quality-bar-track">
                  <div
                    className={`quality-bar-fill ${qualityTone(score)}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
              </div>
            );
          })}
          <p className="accuracy-samples">
            From {turns} {turns === 1 ? "reply" : "replies"}
            {reviews > 0
              ? ` and ${reviews} ${reviews === 1 ? "rating" : "ratings"}`
              : ""}
          </p>
        </>
      )}
    </div>
  );
}

const ChatInterface = () => {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [personality, setPersonality] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(true);

  useEffect(() => {
    return () => {
      document.body.removeAttribute("data-theme");
      document.body.classList.remove("dark-mode", "light-mode");
      document.body.style.backgroundColor = "";
      document.body.style.color = "";
    };
  }, []);

  const [showWelcome, setShowWelcome] = useState(true);
  const [error, setError] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [accuracy, setAccuracy] = useState({ overallScore: 0 });
  const [showAccuracy, setShowAccuracy] = useState(false);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);
  const [expandedMemories, setExpandedMemories] = useState({});
  const [openRatingIndex, setOpenRatingIndex] = useState(null);
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [ratingError, setRatingError] = useState(null);

  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  // Safe environment variable access
  const getBaseUrl = () => {
    let url;
    try {
      if (typeof import.meta !== "undefined" && import.meta.env) {
        url = import.meta.env.VITE_REACT_APP_BACKEND_BASEURL;
      }
    } catch (e) {}
    return url || "http://localhost:5000";
  };
  const baseUrl = getBaseUrl();

  // 1. FETCH PERSONALITY
  useEffect(() => {
    const fetchUserPersonality = async () => {
      const token = localStorage.getItem("token");

      if (!token) {
        console.warn("No token found. Redirecting to auth...");
        setError("You are not logged in. Redirecting...");
        setTimeout(() => navigate("/auth"), 1500);
        return;
      }

      try {
        const response = await fetch(`${baseUrl}/api/aura`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        const contentType = response.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") === -1) {
          throw new Error("Server returned HTML. Check backend connection.");
        }

        if (!response.ok) {
          if (response.status === 404) {
            setError(
              "Personality is syncing. This usually takes a moment after your first diary entry.",
            );
          } else if (response.status === 401) {
            setError("Session expired. Please login again.");
            localStorage.removeItem("token");
            setTimeout(() => navigate("/auth"), 1500);
          } else {
            throw new Error("Failed to fetch personality");
          }
          return;
        }

        const data = await response.json();
        if (data && data.personality) {
          setPersonality(data.personality);
          setError(null);
        } else {
          setError("Personality data is empty.");
        }
      } catch (err) {
        console.error("Error loading personality:", err);
        setError("Could not load your digital twin. Server might be down.");
      }
    };

    fetchUserPersonality();
  }, [baseUrl, navigate]);

  useEffect(() => {
    const fetchAccuracy = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;
      try {
        const response = await fetch(`${baseUrl}/api/accuracy`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) return;
        const data = await response.json();
        if (data && typeof data.overallScore === "number") {
          setAccuracy(data);
        }
      } catch (err) {
        console.error("Failed to load accuracy:", err);
      }
    };

    fetchAccuracy();
  }, [baseUrl]);

  // 2. FETCH CHAT HISTORY FROM MONGODB
  useEffect(() => {
    const fetchHistory = async () => {
      const token = localStorage.getItem("token");
      if (!token) return;

      try {
        const response = await fetch(`${baseUrl}/api/sessions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        if (response.ok) {
          setChatHistory(data.sessions || []);
        }
      } catch (err) {
        console.error("Failed to load chat history:", err);
      }
    };

    fetchHistory();
  }, [baseUrl]);

  // Auto-scroll & Theme
  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  useEffect(() => {
    document.body.setAttribute("data-theme", isDarkMode ? "dark" : "light");
  }, [isDarkMode]);

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  };

  // SEND MESSAGE (UI Update + MongoDB Sync)
  const sendMessage = async () => {
    if (showWelcome) setShowWelcome(false);
    if (input.trim() === "" || !personality) return;

    const userText = input;
    const userMessage = { role: "user", content: userText };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setLoading(true);
    setError(null);
    setTimeout(() => scrollToBottom(), 100);

    try {
      const token = localStorage.getItem("token");

      // Get AI Response
      const chatResponse = await fetch(`${baseUrl}/api/chat/send`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userMessage: userText,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          sessionId: activeSessionId,
        }),
      });

      if (!chatResponse.ok) {
        const errorData = await chatResponse.json();
        throw new Error(errorData.error || "Failed to get AI response");
      }

      const chatData = await chatResponse.json();
      if (chatData.accuracy && typeof chatData.accuracy.overallScore === "number") {
        setAccuracy(chatData.accuracy);
      }
      const botMessage = {
        role: "assistant",
        content: chatData.assistantMessage,
        turnScores: chatData.turnScores || null,
        retrievedMemories: Array.isArray(chatData.retrievedMemories)
          ? chatData.retrievedMemories
          : [],
      };
      const updatedMessages = [...messages, userMessage, botMessage];
      setMessages(updatedMessages);

      // Sync with MongoDB
      const currentTokens = updatedMessages.length * 12;

      if (!activeSessionId) {
        // POST: Brand new session
        const title =
          userText.substring(0, 22) + (userText.length > 22 ? "..." : "");
        const dbResponse = await fetch(`${baseUrl}/api/sessions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title,
            messages: updatedMessages,
            tokens: currentTokens,
          }),
        });

        if (dbResponse.ok) {
          const savedSession = await dbResponse.json();
          setActiveSessionId(savedSession._id);
          setChatHistory((prev) => [savedSession, ...prev]);
        }
      } else {
        // PUT: Update existing session
        const dbResponse = await fetch(
          `${baseUrl}/api/sessions/${activeSessionId}`,
          {
            method: "PUT",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messages: updatedMessages,
              tokens: currentTokens,
            }),
          },
        );

        if (dbResponse.ok) {
          const updatedSession = await dbResponse.json();
          setChatHistory((prev) =>
            prev.map((session) =>
              session._id === activeSessionId ? updatedSession : session,
            ),
          );
        }
      }
    } catch (error) {
      console.error("Error during chat or DB save:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `I'm sorry, I'm having trouble connecting to my thoughts right now. (${error.message})`,
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => scrollToBottom(), 100);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const copyToClipboard = async (text, index) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 2000);
    } catch (err) {
      console.error("Failed to copy text: ", err);
    }
  };

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const rateLikeness = async (overallLikeness, index) => {
    const token = localStorage.getItem("token");
    if (!token) return;
    setMessages((prev) =>
      prev.map((message, i) =>
        i === index ? { ...message, ratedLikeness: overallLikeness } : message,
      ),
    );
    try {
      const response = await fetch(`${baseUrl}/api/reviews`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          overallLikeness,
          sessionId: activeSessionId,
        }),
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data.accuracy && typeof data.accuracy.overallScore === "number") {
        setAccuracy(data.accuracy);
      }
    } catch (err) {
      console.error("Failed to save likeness rating:", err);
    }
  };

  const saveTraitEdit = async (traitKey, description) => {
    const token = localStorage.getItem("token");
    if (!token) {
      throw new Error("Session expired. Please login again.");
    }
    const response = await fetch(`${baseUrl}/api/aura`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        personality: {
          [traitKey]: { Description: description },
        },
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "Failed to save personality update.");
    }
    if (data && data.personality) {
      setPersonality(data.personality);
    }
  };

  const toggleMemoryCitations = (index) => {
    setExpandedMemories((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  const submitTraitRatings = async (ratings, index) => {
    const token = localStorage.getItem("token");
    if (!token) {
      setRatingError("Session expired. Please login again.");
      return;
    }
    setRatingSubmitting(true);
    setRatingError(null);
    try {
      const response = await fetch(`${baseUrl}/api/reviews`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ratings,
          sessionId: activeSessionId,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setRatingError(data.error || "Failed to submit trait ratings.");
        return;
      }
      if (data.accuracy && typeof data.accuracy.overallScore === "number") {
        setAccuracy(data.accuracy);
      }
      setMessages((prev) =>
        prev.map((message, i) =>
          i === index ? { ...message, ratedTraits: ratings } : message,
        ),
      );
      setOpenRatingIndex(null);
    } catch (err) {
      console.error("Failed to save trait ratings:", err);
      setRatingError("Network error while saving ratings.");
    } finally {
      setRatingSubmitting(false);
    }
  };

  // SESSION MANAGEMENT
  const startNewConversation = () => {
    setMessages([]);
    setInput("");
    setShowWelcome(true);
    setError(null);
    setCopiedIndex(null);
    setExpandedMemories({});
    setOpenRatingIndex(null);
    setRatingError(null);
    setIsSidebarOpen(false);
    setActiveSessionId(null);
  };

  const loadConversation = (sessionToLoad) => {
    setMessages(sessionToLoad.messages || []);
    setActiveSessionId(sessionToLoad._id);
    setShowWelcome(false);
    setExpandedMemories({});
    setOpenRatingIndex(null);
    setRatingError(null);
    setIsSidebarOpen(false);
  };

  const deleteConversation = async (e, sessionId) => {
    e.stopPropagation();

    setChatHistory((prev) =>
      prev.filter((session) => session._id !== sessionId),
    );

    if (activeSessionId === sessionId) {
      setMessages([]);
      setInput("");
      setShowWelcome(true);
      setActiveSessionId(null);
    }

    try {
      const token = localStorage.getItem("token");
      await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch (err) {
      console.error("Failed to delete session from DB:", err);
    }
  };

  // UI RENDERS
  if (error && !personality) {
    return (
      <div className={`app-container ${isDarkMode ? "dark" : "light"}`}>
        <div className="error-message">
          <h3>Status Update</h3>
          <p>{error}</p>
          <div style={{ display: "flex", gap: "10px", marginTop: "1rem" }}>
            {error.includes("logged in") || error.includes("Session") ? (
              <button
                onClick={() => navigate("/auth")}
                className="action-btn-primary"
              >
                Login
              </button>
            ) : (
              <button
                onClick={() => window.location.reload()}
                className="action-btn-primary"
              >
                Retry Sync
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!personality) {
    return (
      <div className={`app-container ${isDarkMode ? "dark" : "light"}`}>
        <div className="loading-message">Loading personality...</div>
      </div>
    );
  }

  return (
    <div className={`app-container ${isDarkMode ? "dark" : "light"}`}>
      {/* Mobile Sidebar Overlay */}
      <div
        className={`sidebar-overlay ${isSidebarOpen ? "visible" : ""}`}
        onClick={() => setIsSidebarOpen(false)}
      ></div>

      {/* Sidebar */}
      <aside className={`sidebar ${isSidebarOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <button
            className="sidebar-back-btn"
            onClick={() => navigate("/new_page")}
            title="Back to Workspace"
            aria-label="Back to Workspace"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>Workspace</span>
          </button>
          <div className="sidebar-icons">
            <button
              className="mobile-close-btn"
              onClick={() => setIsSidebarOpen(false)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
            <div className="desktop-icons">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M4 6h16M4 12h16M4 18h16"></path>
              </svg>
            </div>
          </div>
        </div>

        <div className="sidebar-content">
          {!activeSessionId && (
            <div className="history-item active">
              <div
                className="history-left"
                style={{
                  display: "flex",
                  gap: "10px",
                  alignItems: "flex-start",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  style={{ marginTop: "2px" }}
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <div className="history-details">
                  <span className="history-title">New Session</span>
                  <span className="history-tokens">
                    {messages.length * 12} Tokens
                  </span>
                </div>
              </div>
            </div>
          )}

          {chatHistory.map((session) => (
            <div
              key={session._id}
              className={`history-item ${activeSessionId === session._id ? "active" : ""}`}
              onClick={() => loadConversation(session)}
            >
              <div
                className="history-left"
                style={{
                  display: "flex",
                  gap: "10px",
                  alignItems: "flex-start",
                }}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  style={{ marginTop: "2px" }}
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                </svg>
                <div className="history-details">
                  <span className="history-title">{session.title}</span>
                  <span className="history-tokens">
                    {session.tokens} Tokens
                  </span>
                </div>
              </div>
              <button
                className="delete-session-btn"
                onClick={(e) => deleteConversation(e, session._id)}
                title="Delete Chat"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          ))}

          <button className="new-chat-btn" onClick={startNewConversation}>
            <span>+ New Conversation</span>
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="main-chat">
        <header className="top-bar">
          <div className="top-bar-left">
            <button
              className="hamburger-btn icon-btn"
              onClick={() => setIsSidebarOpen(true)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
          </div>
          <div
            className="top-bar-center hide-mobile"
            onClick={() => navigate("/new_page")}
            style={{ cursor: "pointer" }}
            title="Engram Workspace"
          >
            <h1>Engram</h1>
          </div>
          <div className="top-bar-right ">
            <div className="twin-quality-wrap">
              <button
                className={`twin-quality-btn ${showAccuracy ? "open" : ""}`}
                onClick={() => setShowAccuracy((open) => !open)}
                title="How well this twin matches you"
              >
                Twin {(Number(accuracy.overallScore) || 0).toFixed(0)}%
              </button>
              {showAccuracy && (
                <div className="twin-quality-panel">
                  <AccuracyBreakdown accuracy={accuracy} />
                </div>
              )}
            </div>
            <button
              type="button"
              className={`persona-btn ${isInspectorOpen ? "active" : ""}`}
              onClick={() => setIsInspectorOpen((open) => !open)}
              aria-expanded={isInspectorOpen}
              title="Inspect and edit persona traits"
            >
              <span>Persona</span>
            </button>
            <button
              className="diary-btn"
              onClick={() => navigate("/diary")}
              title="Head to Diary"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
              </svg>
              <span>Diary</span>
            </button>
            <button
              className="icon-btn"
              onClick={toggleTheme}
              title="Toggle Theme"
            >
              {isDarkMode ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          </div>
        </header>

        <div className="chat-scroll-area">
          <div className="chat-messages">
            {messages.length === 0 && showWelcome && (
              <div className="empty-state">
                <h1 className="welcome-title">Engram</h1>
                <p className="welcome-subtitle">
                  Your personalized minimal AI companion
                </p>
                <div className="persona-summary-bar">
                  <div className="persona-summary-info">
                    <span className="persona-summary-dot" aria-hidden="true" />
                    <span className="persona-summary-text">
                      {
                        ALL_TRAIT_KEYS.filter(
                          (key) => personality?.[key]?.Description?.trim(),
                        ).length
                      }{" "}
                      of {ALL_TRAIT_KEYS.length} persona fields active · OCEAN,
                      Relations, Other &amp; Style
                    </span>
                  </div>
                  <button
                    type="button"
                    className="persona-summary-btn"
                    onClick={() => setIsInspectorOpen(true)}
                  >
                    Inspect &amp; Edit Persona
                  </button>
                </div>
              </div>
            )}

            {messages.map((message, index) => {
              const retrievedMemories = Array.isArray(message.retrievedMemories)
                ? message.retrievedMemories
                : [];
              const hasMemories = retrievedMemories.length > 0;
              const isMemoriesExpanded = Boolean(expandedMemories[index]);
              const isRatingOpen = openRatingIndex === index;

              return (
                <div key={index} className={`message-wrapper ${message.role}`}>
                  <div className="message-card">
                    {message.role === "assistant" && (
                      <div className="message-header">
                        <span className="model-tag">
                          engram/personality-model
                        </span>
                      </div>
                    )}

                    <div className="message-content">{message.content}</div>

                    {message.role === "assistant" &&
                      (message.turnScores || hasMemories) && (
                        <div className="reply-quality">
                          {hasMemories ? (
                            <button
                              type="button"
                              className={`quality-pill quality-pill-btn ${
                                message.turnScores?.memoriesUsed
                                  ? qualityTone(
                                      message.turnScores.memoryGrounding,
                                    )
                                  : "good"
                              } ${isMemoriesExpanded ? "expanded" : ""}`}
                              onClick={() => toggleMemoryCitations(index)}
                              aria-expanded={isMemoriesExpanded}
                              title="View retrieved diary memories for this reply"
                            >
                              <span>
                                Memory{" "}
                                {message.turnScores?.memoriesUsed
                                  ? `${Number(message.turnScores.memoryGrounding).toFixed(0)}%`
                                  : `${retrievedMemories.length}`}
                              </span>
                              <svg
                                className={`memory-chevron ${isMemoriesExpanded ? "open" : ""}`}
                                width="12"
                                height="12"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="6 9 12 15 18 9"></polyline>
                              </svg>
                            </button>
                          ) : (
                            message.turnScores && (
                              <span
                                className={`quality-pill ${
                                  message.turnScores.memoriesUsed
                                    ? qualityTone(
                                        message.turnScores.memoryGrounding,
                                      )
                                    : "muted"
                                }`}
                                title="How much this reply used matching diary memories"
                              >
                                Memory{" "}
                                {message.turnScores.memoriesUsed
                                  ? `${Number(message.turnScores.memoryGrounding).toFixed(0)}%`
                                  : "none"}
                              </span>
                            )
                          )}
                          {message.turnScores && (
                            <span
                              className={`quality-pill ${qualityTone(message.turnScores.inCharacter)}`}
                              title="Whether the reply stayed in character"
                            >
                              Character{" "}
                              {Number(message.turnScores.inCharacter).toFixed(0)}
                              %
                            </span>
                          )}
                        </div>
                      )}

                    {message.role === "assistant" &&
                      hasMemories &&
                      isMemoriesExpanded && (
                        <div
                          className="memory-citations"
                          aria-label="Retrieved memories"
                        >
                          <div className="memory-citations-header">
                            <span>
                              Retrieved Memories ({retrievedMemories.length})
                            </span>
                          </div>
                          <div className="memory-citations-grid">
                            {retrievedMemories.map((memory, memIdx) => {
                              const formattedDate = formatMemoryDate(
                                memory.date,
                              );
                              return (
                                <article
                                  key={memory.id || memIdx}
                                  className="memory-citation-card"
                                >
                                  <div className="memory-citation-title">
                                    {formattedDate ? `${formattedDate} · ` : ""}
                                    {memory.title || "Untitled"}
                                  </div>
                                  <p className="memory-citation-text">
                                    {memory.text}
                                  </p>
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      )}

                    {message.role === "assistant" && (
                      <div className="message-actions">
                        <button
                          type="button"
                          className={`action-icon ${message.ratedLikeness >= 7 ? "active-up" : ""}`}
                          title="This sounded like me"
                          aria-label="Thumbs up"
                          onClick={() => rateLikeness(9, index)}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z"></path>
                            <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`action-icon ${message.ratedLikeness != null && message.ratedLikeness <= 4 ? "active-down" : ""}`}
                          title="This did not sound like me"
                          aria-label="Thumbs down"
                          onClick={() => rateLikeness(2, index)}
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z"></path>
                            <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`rate-traits-btn ${isRatingOpen || message.ratedTraits ? "active" : ""}`}
                          onClick={() => {
                            setRatingError(null);
                            setOpenRatingIndex(isRatingOpen ? null : index);
                          }}
                          aria-expanded={isRatingOpen}
                          title="Rate OCEAN trait fidelity for this reply"
                        >
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <line x1="4" y1="21" x2="4" y2="14"></line>
                            <line x1="4" y1="10" x2="4" y2="3"></line>
                            <line x1="12" y1="21" x2="12" y2="12"></line>
                            <line x1="12" y1="8" x2="12" y2="3"></line>
                            <line x1="20" y1="21" x2="20" y2="16"></line>
                            <line x1="20" y1="12" x2="20" y2="3"></line>
                            <line x1="1" y1="14" x2="7" y2="14"></line>
                            <line x1="9" y1="8" x2="15" y2="8"></line>
                            <line x1="17" y1="16" x2="23" y2="16"></line>
                          </svg>
                          <span>
                            {message.ratedTraits
                              ? "Traits rated"
                              : "Rate traits"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(message.content, index)}
                          className="action-icon"
                          title="Copy text"
                          aria-label="Copy reply"
                        >
                          {copiedIndex === index ? (
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="20 6 9 17 4 12"></polyline>
                            </svg>
                          ) : (
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <rect
                                x="9"
                                y="9"
                                width="13"
                                height="13"
                                rx="2"
                                ry="2"
                              ></rect>
                              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                            </svg>
                          )}
                        </button>

                        {isRatingOpen && (
                          <TraitRatingPopover
                            initialRatings={message.ratedTraits}
                            onSubmit={(ratings) =>
                              submitTraitRatings(ratings, index)
                            }
                            onClose={() => {
                              setOpenRatingIndex(null);
                              setRatingError(null);
                            }}
                            submitting={ratingSubmitting}
                            error={ratingError}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="message-wrapper assistant">
                <div className="message-card">
                  <div className="message-header">
                    <span className="model-tag">
                      engram/personality-model:thinking
                    </span>
                  </div>
                  <div className="thinking-dots">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} className="messages-end" />
          </div>
        </div>

        <div className="floating-input-wrapper">
          <div className="input-box">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Enter a message..."
              rows="1"
              onKeyDown={handleKeyPress}
            />
            <div className="input-controls">
              <button
                onClick={sendMessage}
                disabled={!input.trim() || loading}
                className={`send-btn ${!input.trim() || loading ? "disabled" : ""}`}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <line x1="12" y1="19" x2="12" y2="5"></line>
                  <polyline points="5 12 12 5 19 12"></polyline>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </main>

      <PersonaInspectorDrawer
        isOpen={isInspectorOpen}
        onClose={() => setIsInspectorOpen(false)}
        personality={personality}
        accuracy={accuracy}
        onSaveTrait={saveTraitEdit}
      />
    </div>
  );
};

export default ChatInterface;
