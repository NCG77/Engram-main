import React, { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "./ChatInterface.css";

const OCEAN_TRAITS = [
  { key: "openness", auraKey: "Openness", label: "Openness", short: "O" },
  {
    key: "conscientiousness",
    auraKey: "Conscientiousness",
    label: "Conscientiousness",
    short: "C",
  },
  {
    key: "extraversion",
    auraKey: "Extraversion",
    label: "Extraversion",
    short: "E",
  },
  {
    key: "agreeableness",
    auraKey: "Agreeableness",
    label: "Agreeableness",
    short: "A",
  },
  {
    key: "neuroticism",
    auraKey: "Neuroticism",
    label: "Neuroticism",
    short: "N",
  },
];

const VOICE_CONTEXT_FIELDS = [
  { auraKey: "Relations", label: "Relations" },
  { auraKey: "Other", label: "Other" },
  { auraKey: "Style", label: "Style" },
];

function getTraitDescription(field) {
  if (!field) return "";
  if (typeof field === "string") return field.trim();
  if (typeof field.Description === "string") return field.Description.trim();
  return "";
}

function hasScoreValue(value, explicitlyRated = false) {
  if (value === null || value === undefined) return false;
  const n = Number(value);
  if (Number.isNaN(n)) return false;
  return n > 0 || explicitlyRated;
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

function AccuracyBreakdown({
  accuracy,
  hasSubmittedTraitRating,
  onOpenProfile,
  onRateLatestReply,
  canRateReply,
}) {
  const breakdown = accuracy?.breakdown || {};
  const samples = accuracy?.sampleCounts || {};
  const reviews = Number(samples.reviews) || 0;
  const turns = Number(samples.turns) || 0;
  const overall = Number(accuracy?.overallScore) || 0;
  const hasSignal = reviews > 0 || turns > 0;
  const hasFidelityScore = hasScoreValue(
    breakdown.humanFidelity,
    hasSubmittedTraitRating,
  );

  return (
    <div className="accuracy-breakdown">
      <div className="accuracy-overall">
        <span className={`accuracy-overall-score ${qualityTone(overall)}`}>
          {overall.toFixed(1)}%
        </span>
        <span className="accuracy-overall-label">twin quality</span>
      </div>
      {!hasSignal ? (
        <div className="accuracy-empty-wrap">
          <p className="accuracy-empty">
            Chat a bit and rate replies. Quality shows up after the first answer.
          </p>
          {onOpenProfile && (
            <button
              type="button"
              className="accuracy-inline-action"
              onClick={onOpenProfile}
            >
              View OCEAN profile
            </button>
          )}
        </div>
      ) : (
        <>
          {QUALITY_METRICS.map((metric) => {
            const isUnratedFidelity =
              metric.key === "humanFidelity" && !hasFidelityScore;
            const score = Number(breakdown[metric.key]);
            const width =
              isUnratedFidelity || Number.isNaN(score)
                ? 0
                : Math.max(0, Math.min(100, score));
            const tone = isUnratedFidelity ? "muted" : qualityTone(score);

            return (
              <div key={metric.key} className="quality-metric" title={metric.hint}>
                <div className="quality-metric-head">
                  <span>{metric.label}</span>
                  <span className={tone}>
                    {isUnratedFidelity ? "Unrated" : formatScore(score)}
                  </span>
                </div>
                <div className="quality-bar-track">
                  <div
                    className={`quality-bar-fill ${tone}`}
                    style={{ width: `${width}%` }}
                  />
                </div>
                {isUnratedFidelity && (
                  <div className="accuracy-unrated-actions">
                    <span className="accuracy-unrated-hint">
                      Rate OCEAN traits on a reply to unlock this score.
                    </span>
                    <div className="accuracy-unrated-btns">
                      {onOpenProfile && (
                        <button
                          type="button"
                          className="accuracy-inline-action"
                          onClick={onOpenProfile}
                        >
                          OCEAN profile
                        </button>
                      )}
                      {canRateReply && onRateLatestReply && (
                        <button
                          type="button"
                          className="accuracy-inline-action primary"
                          onClick={onRateLatestReply}
                        >
                          Rate a reply
                        </button>
                      )}
                    </div>
                  </div>
                )}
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

function OceanProfileDrawer({
  isOpen,
  onClose,
  personality,
  accuracy,
  submittedTraits,
}) {
  const breakdown = accuracy?.breakdown || {};

  return (
    <>
      <div
        className={`profile-overlay ${isOpen ? "visible" : ""}`}
        onClick={onClose}
        aria-hidden={!isOpen}
      />
      <aside
        className={`ocean-drawer ${isOpen ? "open" : ""}`}
        aria-label="OCEAN Profile"
        aria-hidden={!isOpen}
      >
        <div className="ocean-drawer-header">
          <h2>OCEAN Profile</h2>
          <button
            type="button"
            className="icon-btn ocean-drawer-close"
            onClick={onClose}
            aria-label="Close OCEAN Profile"
            title="Close OCEAN Profile"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="ocean-drawer-body">
          <div className="ocean-traits-list">
            {OCEAN_TRAITS.map((trait) => {
              const rawScore = breakdown[trait.key];
              const isRated = hasScoreValue(
                rawScore,
                Boolean(submittedTraits?.[trait.key]),
              );
              const numericScore = isRated ? Number(rawScore) : 0;
              const width = isRated
                ? Math.max(0, Math.min(100, numericScore))
                : 0;
              const tone = isRated ? qualityTone(numericScore) : "muted";
              const description =
                getTraitDescription(personality?.[trait.auraKey]) ||
                "No description extracted yet.";

              return (
                <div key={trait.key} className="ocean-trait-item">
                  <div className="ocean-trait-head">
                    <span className="ocean-trait-name">{trait.label}</span>
                    <span className={`ocean-trait-score ${tone}`}>
                      {isRated ? `${Math.round(numericScore)}%` : "Unrated"}
                    </span>
                  </div>
                  <div className="ocean-trait-bar-track">
                    <div
                      className={`ocean-trait-bar-fill ${tone}`}
                      style={{ width: `${width}%` }}
                    />
                  </div>
                  <p className="ocean-trait-desc">{description}</p>
                </div>
              );
            })}
          </div>

          <div className="ocean-voice-section">
            <h3>Voice &amp; Context</h3>
            {VOICE_CONTEXT_FIELDS.map((field) => {
              const description =
                getTraitDescription(personality?.[field.auraKey]) ||
                "No details extracted yet.";
              return (
                <div key={field.auraKey} className="ocean-voice-item">
                  <span className="ocean-voice-label">{field.label}</span>
                  <p className="ocean-voice-desc">{description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </aside>
    </>
  );
}

function TraitRatingCard({
  messageIndex,
  draftRatings,
  onChangeTrait,
  onToggleTrait,
  onCancel,
  onSave,
  saving,
  error,
}) {
  const selectedCount = OCEAN_TRAITS.filter(
    (trait) => draftRatings[trait.key] !== undefined && draftRatings[trait.key] !== null,
  ).length;

  return (
    <div
      className="trait-rating-card"
      role="region"
      aria-label="Rate OCEAN trait match"
    >
      <div className="trait-rating-header">
        <h4>Rate how well the twin matched your traits (0-10)</h4>
        <p className="trait-rating-note">
          0 = did not match, 10 = spot-on match (not trait intensity). Rate any
          or all traits.
        </p>
      </div>

      <div className="trait-rating-list">
        {OCEAN_TRAITS.map((trait) => {
          const value = draftRatings[trait.key];
          const isSelected = value !== undefined && value !== null;
          const sliderId = `trait-slider-${messageIndex}-${trait.key}`;

          return (
            <div
              key={trait.key}
              className={`trait-rating-row ${isSelected ? "selected" : "unselected"}`}
            >
              <label className="trait-rating-label" htmlFor={sliderId}>
                <input
                  type="checkbox"
                  className="trait-rating-check"
                  checked={isSelected}
                  onChange={() => onToggleTrait(trait.key)}
                  aria-label={`Include ${trait.label} rating`}
                />
                <span>{trait.label}</span>
              </label>

              <div className="trait-rating-slider-wrap">
                <input
                  id={sliderId}
                  type="range"
                  min="0"
                  max="10"
                  step="1"
                  className={`trait-slider ${isSelected ? "active" : ""}`}
                  value={isSelected ? value : 5}
                  onChange={(e) =>
                    onChangeTrait(trait.key, Number(e.target.value))
                  }
                  aria-label={`${trait.label} twin match rating from 0 to 10`}
                />
              </div>

              <span className="trait-rating-value">
                {isSelected ? value : "—"}
              </span>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="trait-rating-error" role="alert">
          {error}
        </div>
      )}

      <div className="trait-rating-footer">
        <span className="trait-rating-count">
          {selectedCount === 0
            ? "Adjust any slider to rate"
            : `${selectedCount} of 5 ${selectedCount === 1 ? "trait" : "traits"} selected`}
        </span>
        <div className="trait-rating-actions">
          <button
            type="button"
            className="trait-rating-cancel"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="trait-rating-save"
            onClick={onSave}
            disabled={saving || selectedCount === 0}
          >
            {saving ? "Saving..." : "Save ratings"}
          </button>
        </div>
      </div>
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
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [openRatingIndex, setOpenRatingIndex] = useState(null);
  const [draftRatings, setDraftRatings] = useState({});
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState(null);
  const [submittedTraits, setSubmittedTraits] = useState({});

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
    if (openRatingIndex !== null) {
      scrollToBottom();
    }
  }, [openRatingIndex]);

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

  const toggleTraitRatingCard = (index) => {
    if (openRatingIndex === index) {
      setOpenRatingIndex(null);
      setRatingError(null);
      return;
    }
    const existing = messages[index]?.ratedTraits || {};
    setDraftRatings({ ...existing });
    setRatingError(null);
    setOpenRatingIndex(index);
  };

  const handleTraitSliderChange = (traitKey, value) => {
    setDraftRatings((prev) => ({
      ...prev,
      [traitKey]: value,
    }));
    if (ratingError) setRatingError(null);
  };

  const handleTraitToggle = (traitKey) => {
    setDraftRatings((prev) => {
      const next = { ...prev };
      if (next[traitKey] !== undefined && next[traitKey] !== null) {
        delete next[traitKey];
      } else {
        next[traitKey] = 5;
      }
      return next;
    });
    if (ratingError) setRatingError(null);
  };

  const submitTraitRatings = async (index) => {
    const token = localStorage.getItem("token");
    if (!token) {
      setRatingError("You must be logged in to submit trait ratings.");
      return;
    }

    const ratingsPayload = {};
    for (const trait of OCEAN_TRAITS) {
      const val = draftRatings[trait.key];
      if (val !== undefined && val !== null) {
        ratingsPayload[trait.key] = Number(val);
      }
    }

    if (!Object.keys(ratingsPayload).length) {
      setRatingError("Adjust at least one OCEAN trait slider before saving.");
      return;
    }

    setSubmittingRating(true);
    setRatingError(null);

    try {
      const response = await fetch(`${baseUrl}/api/reviews`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ratings: ratingsPayload,
          sessionId: activeSessionId,
        }),
      });

      let data = null;
      try {
        data = await response.json();
      } catch (e) {
        data = null;
      }

      if (!response.ok) {
        throw new Error(
          data?.error || "Could not save trait ratings. Please try again.",
        );
      }

      if (data?.accuracy && typeof data.accuracy.overallScore === "number") {
        setAccuracy(data.accuracy);
      }

      setSubmittedTraits((prev) => {
        const next = { ...prev };
        Object.keys(ratingsPayload).forEach((k) => {
          next[k] = true;
        });
        return next;
      });

      setMessages((prev) =>
        prev.map((message, i) =>
          i === index
            ? {
                ...message,
                ratedTraits: {
                  ...(message.ratedTraits || {}),
                  ...ratingsPayload,
                },
              }
            : message,
        ),
      );

      setOpenRatingIndex(null);
      setDraftRatings({});
      setRatingError(null);
    } catch (err) {
      console.error("Failed to save trait ratings:", err);
      setRatingError(
        err.message || "Could not save trait ratings. Please try again.",
      );
    } finally {
      setSubmittingRating(false);
    }
  };

  const openLatestAssistantRating = () => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === "assistant") {
        const existing = messages[i]?.ratedTraits || {};
        setDraftRatings({ ...existing });
        setRatingError(null);
        setOpenRatingIndex(i);
        setShowAccuracy(false);
        return;
      }
    }
  };

  // SESSION MANAGEMENT
  const startNewConversation = () => {
    setMessages([]);
    setInput("");
    setShowWelcome(true);
    setError(null);
    setCopiedIndex(null);
    setIsSidebarOpen(false);
    setActiveSessionId(null);
    setOpenRatingIndex(null);
    setDraftRatings({});
    setRatingError(null);
  };

  const loadConversation = (sessionToLoad) => {
    setMessages(sessionToLoad.messages || []);
    setActiveSessionId(sessionToLoad._id);
    setShowWelcome(false);
    setIsSidebarOpen(false);
    setOpenRatingIndex(null);
    setDraftRatings({});
    setRatingError(null);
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
                  <AccuracyBreakdown
                    accuracy={accuracy}
                    hasSubmittedTraitRating={
                      Object.keys(submittedTraits).length > 0
                    }
                    onOpenProfile={() => {
                      setShowAccuracy(false);
                      setIsProfileOpen(true);
                    }}
                    canRateReply={messages.some((m) => m.role === "assistant")}
                    onRateLatestReply={openLatestAssistantRating}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              className={`profile-toggle-btn ${isProfileOpen ? "active" : ""}`}
              onClick={() => setIsProfileOpen((open) => !open)}
              aria-expanded={isProfileOpen}
              title="Inspect your full OCEAN personality profile"
            >
              <span>Profile</span>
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
                <button
                  type="button"
                  className="ocean-overview-bar"
                  onClick={() => setIsProfileOpen(true)}
                  aria-label="Open full OCEAN Profile"
                >
                  <div className="ocean-overview-traits">
                    {OCEAN_TRAITS.map((trait) => {
                      const rawScore = accuracy?.breakdown?.[trait.key];
                      const isRated = hasScoreValue(
                        rawScore,
                        Boolean(submittedTraits[trait.key]),
                      );
                      return (
                        <span key={trait.key} className="ocean-overview-pill">
                          <span className="ocean-overview-short">
                            {trait.short}
                          </span>
                          <span className="ocean-overview-name">
                            {trait.label}
                          </span>
                          {isRated && (
                            <span
                              className={`ocean-overview-score ${qualityTone(rawScore)}`}
                            >
                              {Math.round(Number(rawScore))}%
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                  <span className="ocean-overview-cta">
                    View full OCEAN profile →
                  </span>
                </button>
              </div>
            )}

            {messages.map((message, index) => (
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

                  {message.role === "assistant" && message.turnScores && (
                    <div className="reply-quality">
                      <span
                        className={`quality-pill ${
                          message.turnScores.memoriesUsed
                            ? qualityTone(message.turnScores.memoryGrounding)
                            : "muted"
                        }`}
                        title="How much this reply used matching diary memories"
                      >
                        Memory{" "}
                        {message.turnScores.memoriesUsed
                          ? `${Number(message.turnScores.memoryGrounding).toFixed(0)}%`
                          : "none"}
                      </span>
                      <span
                        className={`quality-pill ${qualityTone(message.turnScores.inCharacter)}`}
                        title="Whether the reply stayed in character"
                      >
                        Character{" "}
                        {Number(message.turnScores.inCharacter).toFixed(0)}%
                      </span>
                    </div>
                  )}

                  {message.role === "assistant" && (
                    <>
                      <div className="message-actions">
                        <button
                          type="button"
                          className={`action-icon ${message.ratedLikeness >= 7 ? "active-up" : ""}`}
                          title="This sounded like me"
                          aria-label="This sounded like me"
                          onClick={() => rateLikeness(9, index)}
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
                            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3z"></path>
                            <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`action-icon ${message.ratedLikeness != null && message.ratedLikeness <= 4 ? "active-down" : ""}`}
                          title="This did not sound like me"
                          aria-label="This did not sound like me"
                          onClick={() => rateLikeness(2, index)}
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
                            <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3z"></path>
                            <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"></path>
                          </svg>
                        </button>
                        <button
                          type="button"
                          className={`rate-traits-btn ${openRatingIndex === index ? "open" : ""} ${message.ratedTraits ? "saved" : ""}`}
                          onClick={() => toggleTraitRatingCard(index)}
                          aria-expanded={openRatingIndex === index}
                          title="Rate how well this reply matched your OCEAN traits"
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
                              ? `Traits rated (${Object.keys(message.ratedTraits).length})`
                              : "Rate traits"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(message.content, index)}
                          className="action-icon"
                          title="Copy text"
                          aria-label="Copy text"
                        >
                          {copiedIndex === index ? (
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
                              <polyline points="20 6 9 17 4 12"></polyline>
                            </svg>
                          ) : (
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
                      </div>

                      {openRatingIndex === index && (
                        <TraitRatingCard
                          messageIndex={index}
                          draftRatings={draftRatings}
                          onChangeTrait={handleTraitSliderChange}
                          onToggleTrait={handleTraitToggle}
                          onCancel={() => {
                            setOpenRatingIndex(null);
                            setRatingError(null);
                          }}
                          onSave={() => submitTraitRatings(index)}
                          saving={submittingRating}
                          error={ratingError}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            ))}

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

      <OceanProfileDrawer
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        personality={personality}
        accuracy={accuracy}
        submittedTraits={submittedTraits}
      />
    </div>
  );
};

export default ChatInterface;
