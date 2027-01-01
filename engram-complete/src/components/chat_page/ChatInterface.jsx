import React, { useState, useRef, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import "./ChatInterface.css";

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
  const [historyError, setHistoryError] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [sidebarNotice, setSidebarNotice] = useState(null);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [accuracy, setAccuracy] = useState({ overallScore: 0 });
  const [showAccuracy, setShowAccuracy] = useState(false);
  const [failedSend, setFailedSend] = useState(null);
  const [unsavedSession, setUnsavedSession] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);

  const messagesEndRef = useRef(null);
  const messagesRef = useRef(messages);
  const activeSessionIdRef = useRef(activeSessionId);
  const isSendingRef = useRef(false);
  const activeRequestControllerRef = useRef(null);
  const saveRequestControllerRef = useRef(null);
  const requestEpochRef = useRef(0);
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

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  const abortActiveRequest = useCallback(() => {
    requestEpochRef.current += 1;
    if (activeRequestControllerRef.current) {
      activeRequestControllerRef.current.abort();
      activeRequestControllerRef.current = null;
    }
    if (saveRequestControllerRef.current) {
      saveRequestControllerRef.current.abort();
      saveRequestControllerRef.current = null;
    }
    isSendingRef.current = false;
    setLoading(false);
  }, []);

  useEffect(() => {
    return () => {
      abortActiveRequest();
    };
  }, [abortActiveRequest]);

  // 2. FETCH CHAT HISTORY FROM MONGODB
  const fetchHistory = useCallback(async () => {
    const token = localStorage.getItem("token");
    if (!token) return;

    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const response = await fetch(`${baseUrl}/api/sessions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error("Failed to load chat history");
      }
      const data = await response.json();
      setChatHistory(data.sessions || []);
    } catch (err) {
      console.error("Failed to load chat history:", err);
      setHistoryError("Couldn't load saved conversations.");
    } finally {
      setHistoryLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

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

  const sanitizeMessagesForSave = (list) =>
    list
      .filter((m) => !m.failed)
      .map((m) => {
        const clean = { ...m };
        delete clean.failed;
        return clean;
      });

  const persistSession = async ({ sessionId, messagesToSave, title, signal }) => {
    const token = localStorage.getItem("token");
    const cleanMessages = sanitizeMessagesForSave(messagesToSave);
    const currentTokens = cleanMessages.length * 12;

    if (!sessionId) {
      const dbResponse = await fetch(`${baseUrl}/api/sessions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          messages: cleanMessages,
          tokens: currentTokens,
        }),
        signal,
      });

      if (!dbResponse.ok) {
        throw new Error("Failed to create session");
      }
      const savedSession = await dbResponse.json();
      return { type: "created", session: savedSession };
    }

    const dbResponse = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: cleanMessages,
        tokens: currentTokens,
      }),
      signal,
    });

    if (!dbResponse.ok) {
      throw new Error("Failed to update session");
    }
    const updatedSession = await dbResponse.json();
    return { type: "updated", session: updatedSession };
  };

  // SEND MESSAGE (UI Update + MongoDB Sync)
  const sendMessage = async (options = {}) => {
    const isRetry = Boolean(options?.isRetry);
    const rawText =
      typeof options?.retryText === "string" ? options.retryText : input;

    if (isSendingRef.current || loading || !personality) return;
    if (rawText.trim() === "") return;

    if (showWelcome) setShowWelcome(false);

    const userText = rawText;
    const userMessage = { role: "user", content: userText };

    const baseMessages = messagesRef.current.filter((m) => !m.failed);
    const historyPayload = baseMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const nextMessagesWithUser = [...baseMessages, userMessage];
    messagesRef.current = nextMessagesWithUser;
    setMessages(nextMessagesWithUser);

    if (!isRetry) {
      setInput("");
    }
    setFailedSend(null);
    setActionNotice(null);
    setError(null);
    isSendingRef.current = true;
    setLoading(true);
    setTimeout(() => scrollToBottom(), 100);

    const requestEpoch = ++requestEpochRef.current;
    const controller = new AbortController();
    activeRequestControllerRef.current = controller;
    const targetSessionId = activeSessionIdRef.current;

    let botMessage = null;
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
          history: historyPayload,
          sessionId: targetSessionId,
        }),
        signal: controller.signal,
      });

      if (requestEpoch !== requestEpochRef.current || controller.signal.aborted) {
        return;
      }

      if (!chatResponse.ok) {
        throw new Error("Chat request failed");
      }

      const chatData = await chatResponse.json();
      if (requestEpoch !== requestEpochRef.current || controller.signal.aborted) {
        return;
      }

      if (chatData.accuracy && typeof chatData.accuracy.overallScore === "number") {
        setAccuracy(chatData.accuracy);
      }
      botMessage = {
        role: "assistant",
        content: chatData.assistantMessage,
        turnScores: chatData.turnScores || null,
      };

      const updatedMessages = [...messagesRef.current, botMessage];
      messagesRef.current = updatedMessages;
      setMessages((prev) => [...prev, botMessage]);
    } catch (err) {
      if (err?.name === "AbortError" || requestEpoch !== requestEpochRef.current) {
        return;
      }
      console.error("Error during chat send:", err);
      const markedMessages = messagesRef.current.map((msg, idx, arr) =>
        idx === arr.length - 1 && msg.role === "user"
          ? { ...msg, failed: true }
          : msg,
      );
      messagesRef.current = markedMessages;
      setMessages(markedMessages);
      setFailedSend({ text: userText });
      return;
    } finally {
      if (requestEpoch === requestEpochRef.current) {
        isSendingRef.current = false;
        setLoading(false);
        activeRequestControllerRef.current = null;
        setTimeout(() => scrollToBottom(), 100);
      }
    }

    // Sync with MongoDB (separate from chat reply so save failure never drops reply)
    if (!botMessage) return;

    const firstUserMsg = messagesRef.current.find((m) => m.role === "user");
    const titleSource = firstUserMsg?.content || userText;
    const title =
      titleSource.substring(0, 22) + (titleSource.length > 22 ? "..." : "");
    const messagesToSave = messagesRef.current;

    const saveController = new AbortController();
    saveRequestControllerRef.current = saveController;

    try {
      const result = await persistSession({
        sessionId: targetSessionId,
        messagesToSave,
        title,
        signal: saveController.signal,
      });

      if (
        requestEpoch !== requestEpochRef.current ||
        saveController.signal.aborted
      ) {
        return;
      }

      setUnsavedSession(null);
      if (result.type === "created") {
        activeSessionIdRef.current = result.session._id;
        setActiveSessionId(result.session._id);
        setChatHistory((prev) => [result.session, ...prev]);
      } else {
        setChatHistory((prev) =>
          prev.map((session) =>
            session._id === targetSessionId ? result.session : session,
          ),
        );
      }
    } catch (err) {
      if (
        err?.name === "AbortError" ||
        requestEpoch !== requestEpochRef.current
      ) {
        return;
      }
      console.error("Error saving chat session:", err);
      setUnsavedSession({
        sessionId: targetSessionId,
        title,
        messages: messagesToSave,
        isSaving: false,
      });
    } finally {
      if (saveRequestControllerRef.current === saveController) {
        saveRequestControllerRef.current = null;
      }
    }
  };

  const retryFailedSend = () => {
    if (!failedSend || isSendingRef.current || loading) return;
    sendMessage({ retryText: failedSend.text, isRetry: true });
  };

  const restoreFailedDraft = () => {
    if (!failedSend) return;
    const draftText = failedSend.text;
    const cleaned = messagesRef.current.filter((m) => !m.failed);
    messagesRef.current = cleaned;
    setMessages(cleaned);
    setInput(draftText);
    setFailedSend(null);
  };

  const dismissFailedSend = () => {
    if (!failedSend) return;
    const draftText = failedSend.text;
    const cleaned = messagesRef.current.filter((m) => !m.failed);
    messagesRef.current = cleaned;
    setMessages(cleaned);
    setInput((prev) => (prev.trim() === "" ? draftText : prev));
    setFailedSend(null);
  };

  const retrySaveSession = async () => {
    if (!unsavedSession || unsavedSession.isSaving) return;

    const saveEpoch = requestEpochRef.current;
    const targetSessionId = activeSessionIdRef.current || unsavedSession.sessionId;
    const messagesToSave =
      messagesRef.current.length > 0
        ? messagesRef.current
        : unsavedSession.messages;
    const title = unsavedSession.title;

    setUnsavedSession((prev) => (prev ? { ...prev, isSaving: true } : null));

    const saveController = new AbortController();
    saveRequestControllerRef.current = saveController;

    try {
      const result = await persistSession({
        sessionId: targetSessionId,
        messagesToSave,
        title,
        signal: saveController.signal,
      });

      if (saveEpoch !== requestEpochRef.current || saveController.signal.aborted) {
        return;
      }

      setUnsavedSession(null);
      if (result.type === "created") {
        activeSessionIdRef.current = result.session._id;
        setActiveSessionId(result.session._id);
        setChatHistory((prev) => [result.session, ...prev]);
      } else {
        setChatHistory((prev) =>
          prev.map((session) =>
            session._id === targetSessionId ? result.session : session,
          ),
        );
      }
    } catch (err) {
      if (err?.name === "AbortError" || saveEpoch !== requestEpochRef.current) {
        return;
      }
      console.error("Failed to retry session save:", err);
      setUnsavedSession((prev) => (prev ? { ...prev, isSaving: false } : null));
    } finally {
      if (saveRequestControllerRef.current === saveController) {
        saveRequestControllerRef.current = null;
      }
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (loading || isSendingRef.current) return;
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

    const sessionAtClick = activeSessionIdRef.current;
    const previousRating = messagesRef.current[index]?.ratedLikeness;
    setActionNotice(null);

    setMessages((prev) => {
      const next = prev.map((message, i) =>
        i === index ? { ...message, ratedLikeness: overallLikeness } : message,
      );
      messagesRef.current = next;
      return next;
    });

    try {
      const response = await fetch(`${baseUrl}/api/reviews`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          overallLikeness,
          sessionId: sessionAtClick,
        }),
      });
      if (!response.ok) {
        throw new Error("Failed to save likeness rating");
      }
      const data = await response.json();
      if (data.accuracy && typeof data.accuracy.overallScore === "number") {
        setAccuracy(data.accuracy);
      }
    } catch (err) {
      console.error("Failed to save likeness rating:", err);
      if (activeSessionIdRef.current === sessionAtClick) {
        setMessages((prev) => {
          const next = prev.map((message, i) =>
            i === index
              ? { ...message, ratedLikeness: previousRating }
              : message,
          );
          messagesRef.current = next;
          return next;
        });
      }
      setActionNotice("Couldn't save your rating. Please try again.");
    }
  };

  // SESSION MANAGEMENT
  const startNewConversation = () => {
    abortActiveRequest();
    messagesRef.current = [];
    activeSessionIdRef.current = null;
    setMessages([]);
    setInput("");
    setShowWelcome(true);
    setError(null);
    setFailedSend(null);
    setUnsavedSession(null);
    setActionNotice(null);
    setCopiedIndex(null);
    setIsSidebarOpen(false);
    setActiveSessionId(null);
  };

  const loadConversation = (sessionToLoad) => {
    abortActiveRequest();
    const loadedMessages = sessionToLoad.messages || [];
    messagesRef.current = loadedMessages;
    activeSessionIdRef.current = sessionToLoad._id;
    setMessages(loadedMessages);
    setActiveSessionId(sessionToLoad._id);
    setShowWelcome(false);
    setFailedSend(null);
    setUnsavedSession(null);
    setActionNotice(null);
    setIsSidebarOpen(false);
  };

  const deleteConversation = async (e, sessionId) => {
    e.stopPropagation();

    const previousHistory = chatHistory;
    const wasActive = activeSessionIdRef.current === sessionId;
    const previousMessages = messagesRef.current;
    const previousShowWelcome = showWelcome;

    setSidebarNotice(null);
    setChatHistory((prev) =>
      prev.filter((session) => session._id !== sessionId),
    );

    if (wasActive) {
      abortActiveRequest();
      messagesRef.current = [];
      activeSessionIdRef.current = null;
      setMessages([]);
      setInput("");
      setShowWelcome(true);
      setActiveSessionId(null);
      setFailedSend(null);
      setUnsavedSession(null);
      setActionNotice(null);
    }

    try {
      const token = localStorage.getItem("token");
      const response = await fetch(`${baseUrl}/api/sessions/${sessionId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        throw new Error("Failed to delete session");
      }
    } catch (err) {
      console.error("Failed to delete session from DB:", err);
      setChatHistory(previousHistory);
      if (wasActive && activeSessionIdRef.current === null) {
        messagesRef.current = previousMessages;
        activeSessionIdRef.current = sessionId;
        setMessages(previousMessages);
        setActiveSessionId(sessionId);
        setShowWelcome(previousShowWelcome);
      }
      setSidebarNotice("Couldn't delete that conversation. Please try again.");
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
          {sidebarNotice && (
            <div className="sidebar-notice" role="alert">
              <div className="sidebar-notice-text">{sidebarNotice}</div>
              <button
                type="button"
                className="sidebar-dismiss-btn"
                onClick={() => setSidebarNotice(null)}
              >
                Dismiss
              </button>
            </div>
          )}

          {historyError && (
            <div className="sidebar-error-card" role="alert">
              <div className="sidebar-error-head">
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="recovery-error-icon"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span>{historyError}</span>
              </div>
              <button
                type="button"
                className="recovery-btn-primary sidebar-retry-btn"
                onClick={fetchHistory}
                disabled={historyLoading}
              >
                {historyLoading ? "Retrying..." : "Retry"}
              </button>
            </div>
          )}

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
                <div className="trait-chips">
                  <span className="chip">
                    O: {personality.Openness?.Description?.substring(0, 10)}...
                  </span>
                  <span className="chip">
                    C:{" "}
                    {personality.Conscientiousness?.Description?.substring(
                      0,
                      10,
                    )}
                    ...
                  </span>
                  <span className="chip">
                    E: {personality.Extraversion?.Description?.substring(0, 10)}
                    ...
                  </span>
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={`message-wrapper ${message.role}${message.failed ? " failed" : ""}`}
              >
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
                    <div className="message-actions">
                      <button
                        className={`action-icon ${message.ratedLikeness >= 7 ? "active-up" : ""}`}
                        title="This sounded like me"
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
                        className={`action-icon ${message.ratedLikeness != null && message.ratedLikeness <= 4 ? "active-down" : ""}`}
                        title="This did not sound like me"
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
                        onClick={() => copyToClipboard(message.content, index)}
                        className="action-icon"
                        title="Copy text"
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
                    </div>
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
          {failedSend && (
            <div className="inline-recovery-bar" role="alert">
              <div className="recovery-bar-content">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="recovery-error-icon"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span className="recovery-bar-text">
                  Couldn&apos;t reach your twin right now. Your message wasn&apos;t lost.
                </span>
              </div>
              <div className="recovery-bar-actions">
                <button
                  type="button"
                  className="recovery-btn-primary"
                  onClick={retryFailedSend}
                  disabled={loading}
                >
                  Retry
                </button>
                <button
                  type="button"
                  className="recovery-btn-secondary"
                  onClick={restoreFailedDraft}
                  disabled={loading}
                >
                  Edit Draft
                </button>
                <button
                  type="button"
                  className="recovery-btn-secondary"
                  onClick={dismissFailedSend}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {unsavedSession && (
            <div className="inline-recovery-bar" role="alert">
              <div className="recovery-bar-content">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="recovery-error-icon"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span className="recovery-bar-text">
                  Couldn&apos;t save this conversation. Your messages are still here.
                </span>
              </div>
              <div className="recovery-bar-actions">
                <button
                  type="button"
                  className="recovery-btn-primary"
                  onClick={retrySaveSession}
                  disabled={unsavedSession.isSaving}
                >
                  {unsavedSession.isSaving ? "Saving..." : "Retry Save"}
                </button>
                <button
                  type="button"
                  className="recovery-btn-secondary"
                  onClick={() => setUnsavedSession(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {actionNotice && (
            <div className="inline-recovery-bar" role="alert">
              <div className="recovery-bar-content">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="recovery-error-icon"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span className="recovery-bar-text">{actionNotice}</span>
              </div>
              <div className="recovery-bar-actions">
                <button
                  type="button"
                  className="recovery-btn-secondary"
                  onClick={() => setActionNotice(null)}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          <div className={`input-box ${loading ? "is-sending" : ""}`}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                loading ? "Waiting for reply..." : "Enter a message..."
              }
              rows="1"
              onKeyDown={handleKeyPress}
            />
            <div className="input-controls">
              {loading && (
                <span className="sending-status-label" aria-live="polite">
                  Sending...
                </span>
              )}
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={!input.trim() || loading}
                aria-label={loading ? "Sending message" : "Send message"}
                aria-busy={loading}
                className={`send-btn ${!input.trim() || loading ? "disabled" : ""}`}
              >
                {loading ? (
                  <span className="send-spinner" aria-hidden="true" />
                ) : (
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
                )}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ChatInterface;
