import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getUserProfile,
  exportUserData,
  deleteUserAccount,
} from "../../api/index";
import "./AccountSettings.css";

const SECTIONS = [
  { id: "profile", label: "Profile" },
  { id: "data-export", label: "Data Export" },
  { id: "danger-zone", label: "Danger Zone" },
];

const AccountSettings = () => {
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState("profile");
  const [profile, setProfile] = useState({
    name: localStorage.getItem("userName") || "",
    email: "",
    stats: null,
  });
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState("");

  const [exportStatus, setExportStatus] = useState("idle"); // idle | loading | done | error
  const [exportError, setExportError] = useState("");

  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadProfile = async () => {
      setLoadingProfile(true);
      setProfileError("");
      try {
        const data = await getUserProfile();
        if (cancelled) return;
        setProfile({
          name: data.name || localStorage.getItem("userName") || "",
          email: data.email || "",
          stats: data.stats || null,
        });
        if (data.name) {
          localStorage.setItem("userName", data.name);
        }
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) {
          localStorage.removeItem("token");
          localStorage.removeItem("userName");
          navigate("/", { replace: true });
          return;
        }
        setProfileError(err.message || "Could not load account details.");
      } finally {
        if (!cancelled) {
          setLoadingProfile(false);
        }
      }
    };

    loadProfile();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const handleSignOut = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userName");
    navigate("/", { replace: true });
  };

  const handleAnchorClick = (e, id) => {
    e.preventDefault();
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleExport = async () => {
    if (exportStatus === "loading") return;
    setExportStatus("loading");
    setExportError("");

    try {
      const archive = await exportUserData();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(archive, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `engram-data-export-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      setExportStatus("done");
      setTimeout(() => {
        setExportStatus((current) => (current === "done" ? "idle" : current));
      }, 2500);
    } catch (err) {
      setExportStatus("error");
      setExportError(err.message || "Could not download data archive.");
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError("");

    if (!password) {
      setDeleteError("Please enter your current password.");
      return;
    }
    if (confirmText.trim() !== "DELETE") {
      setDeleteError('Please type "DELETE" to confirm permanent account removal.');
      return;
    }

    setDeleting(true);
    try {
      await deleteUserAccount(password);
      localStorage.clear();
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError(err.message || "Failed to delete account.");
    } finally {
      setDeleting(false);
    }
  };

  const diaryCount = profile.stats?.diaryCount;
  const sessionCount = profile.stats?.sessionCount;
  const hasAura = profile.stats?.hasAura;

  const summaryText = profile.stats
    ? `${diaryCount} ${diaryCount === 1 ? "Diary Entry" : "Diary Entries"} · ${sessionCount} ${sessionCount === 1 ? "Replica Conversation" : "Replica Conversations"} · OCEAN Persona ${hasAura ? "Active" : "Pending"}`
    : loadingProfile
      ? "Loading account summary..."
      : "Account summary unavailable";

  const exportButtonLabel =
    exportStatus === "loading"
      ? "Preparing Archive..."
      : exportStatus === "done"
        ? "Archive Downloaded"
        : "Download Data Archive";

  return (
    <div className="settings-page">
      <header className="settings-header">
        <div className="settings-header-inner">
          <div className="settings-header-left">
            <Link to="/new_page" className="settings-brand">
              ENGRAM
            </Link>
            <Link to="/new_page" className="settings-back-link">
              <svg
                width="16"
                height="16"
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
              <span>Back to Workspace</span>
            </Link>
          </div>

          <div className="settings-header-right">
            {profile.name && (
              <div className="settings-user-pill">
                <span className="settings-user-dot" aria-hidden="true" />
                <span className="settings-user-name">{profile.name}</span>
              </div>
            )}
            <button
              type="button"
              className="settings-signout-btn"
              onClick={handleSignOut}
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="settings-main">
        <div className="settings-title-block">
          <h1 className="settings-title">Account Settings</h1>
          <p className="settings-subtitle">
            Manage your identity, archive your personal data, or permanently
            close your account.
          </p>
        </div>

        <div className="settings-layout">
          <aside className="settings-rail">
            <nav aria-label="Account sections" className="settings-nav">
              {SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className={`settings-anchor-link ${
                    activeSection === section.id ? "active" : ""
                  }`}
                  onClick={(e) => handleAnchorClick(e, section.id)}
                >
                  {section.label}
                </a>
              ))}
            </nav>
          </aside>

          <div className="settings-cards">
            {/* 1. Profile Summary Card */}
            <section className="settings-card" id="profile">
              <h2 className="settings-card-title">Account Profile</h2>

              {profileError && (
                <div className="settings-alert error" role="alert">
                  {profileError}
                </div>
              )}

              <div className="settings-profile-grid">
                <div>
                  <p className="settings-field-label">Name</p>
                  <p className="settings-field-value">
                    {loadingProfile && !profile.name ? "Loading..." : profile.name || "—"}
                  </p>
                </div>
                <div>
                  <p className="settings-field-label">Email</p>
                  <p className="settings-field-value">
                    {loadingProfile && !profile.email ? "Loading..." : profile.email || "—"}
                  </p>
                </div>
              </div>

              <p className="settings-profile-summary">{summaryText}</p>
            </section>

            {/* 2. Data Export Card */}
            <section className="settings-card" id="data-export">
              <h2 className="settings-card-title">Data Export</h2>
              <p className="settings-card-desc">
                Download a complete JSON archive of your diary entries, Replica
                chat transcripts, OCEAN personality profile, and evaluations.
              </p>

              {exportError && (
                <div className="settings-alert error" role="alert">
                  {exportError}
                </div>
              )}

              <button
                type="button"
                className="settings-primary-btn"
                onClick={handleExport}
                disabled={exportStatus === "loading"}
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
                  aria-hidden="true"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>{exportButtonLabel}</span>
              </button>
            </section>

            {/* 3. Danger Zone Card */}
            <section className="settings-card settings-card-danger" id="danger-zone">
              <h2 className="settings-card-title danger">Danger Zone</h2>
              <p className="settings-card-desc">
                Deleting your account permanently erases all diaries, chats, and
                persona data. This action cannot be undone.
              </p>

              <form className="settings-danger-form" onSubmit={handleDeleteAccount}>
                <div className="settings-input-group">
                  <label className="sr-only" htmlFor="current-password">
                    Current password
                  </label>
                  <input
                    id="current-password"
                    type="password"
                    className="settings-input"
                    placeholder="Current password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={deleting}
                  />
                </div>

                <div className="settings-input-group">
                  <label className="sr-only" htmlFor="confirm-delete">
                    Type DELETE to confirm
                  </label>
                  <input
                    id="confirm-delete"
                    type="text"
                    className="settings-input"
                    placeholder="Type DELETE to confirm"
                    autoComplete="off"
                    value={confirmText}
                    onChange={(e) => setConfirmText(e.target.value)}
                    disabled={deleting}
                  />
                </div>

                {deleteError && (
                  <div className="settings-alert error" role="alert">
                    {deleteError}
                  </div>
                )}

                <div className="settings-danger-actions">
                  <button
                    type="submit"
                    className="settings-danger-btn"
                    disabled={deleting}
                  >
                    {deleting ? "Deleting Account..." : "Delete Account"}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};

export default AccountSettings;
