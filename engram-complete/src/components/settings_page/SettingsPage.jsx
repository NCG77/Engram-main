import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  getCurrentUser,
  exportUserData,
  importDiaryJournal,
  deleteUserAccount,
} from "../../api/index";
import { previewJournalFile } from "../../utils/journalImportParser";
import "./SettingsPage.css";

const ArrowLeftIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M19 12H5" />
    <path d="M12 19l-7-7 7-7" />
  </svg>
);

const UserIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const DownloadIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const UploadIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const UploadFileIcon = () => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <polyline points="15 14 12 11 9 14" />
    <line x1="12" y1="11" x2="12" y2="17" />
  </svg>
);

const WarningIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
    <line x1="12" y1="9" x2="12" y2="13" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

function getInitials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "E";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatJoinDate(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

const NAV_ITEMS = [
  { id: "account-profile", label: "Account Profile", icon: UserIcon },
  { id: "export-data", label: "Export Data", icon: DownloadIcon },
  { id: "import-journal", label: "Import Journal", icon: UploadIcon },
  { id: "danger-zone", label: "Danger Zone", icon: WarningIcon },
];

const SettingsPage = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [activeSection, setActiveSection] = useState("export-data");
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  // Export state
  const [exportingFormat, setExportingFormat] = useState(null);
  const [exportFeedback, setExportFeedback] = useState("");
  const [exportError, setExportError] = useState("");

  // Import state
  const [isDragging, setIsDragging] = useState(false);
  const [pendingImport, setPendingImport] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState("");

  // Danger Zone state
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const displayName = profile?.name || localStorage.getItem("userName") || "Account";

  const loadProfile = async () => {
    setProfileLoading(true);
    setProfileError("");
    try {
      const data = await getCurrentUser();
      setProfile(data);
      if (data?.name) {
        localStorage.setItem("userName", data.name);
      }
    } catch (err) {
      if (err.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("userName");
        navigate("/", { replace: true });
        return;
      }
      setProfileError(err.message || "Unable to load account details.");
    } finally {
      setProfileLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
  }, []);

  const handleSignOut = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userName");
    navigate("/", { replace: true });
  };

  const handleExport = async (format) => {
    setExportingFormat(format);
    setExportError("");
    setExportFeedback(`Preparing ${format.toUpperCase()} archive...`);
    try {
      const { blob, filename } = await exportUserData(format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportFeedback(`Downloaded ${filename}`);
    } catch (err) {
      setExportFeedback("");
      setExportError(err.message || "Export failed. Please try again.");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleFilesSelected = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setImportError("");
    setImportResult(null);

    const files = Array.from(fileList);
    try {
      const prepared = [];
      let totalEntries = 0;

      for (const file of files) {
        const text = await file.text();
        const preview = previewJournalFile({
          content: text,
          filename: file.name,
        });
        if (!preview.ok) {
          setPendingImport(null);
          setImportError(`${file.name}: ${preview.error}`);
          return;
        }
        totalEntries += preview.entryCount;
        prepared.push({
          filename: file.name,
          content: text,
          format: preview.format,
          entryCount: preview.entryCount,
        });
      }

      setPendingImport({
        files: prepared,
        totalEntries,
      });
    } catch {
      setPendingImport(null);
      setImportError(
        "Could not read the selected file. Please upload a valid Day One .json or plain-text (.txt, .md) file.",
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || pendingImport.files.length === 0) return;
    setImporting(true);
    setImportError("");
    setImportResult(null);

    let totalImported = 0;
    let totalSkipped = 0;
    let totalParsed = 0;

    try {
      for (const file of pendingImport.files) {
        const res = await importDiaryJournal({
          content: file.content,
          format: file.format,
          filename: file.filename,
        });
        totalImported += Number(res.importedCount) || 0;
        totalSkipped += Number(res.skippedCount) || 0;
        totalParsed += Number(res.totalParsed) || 0;
      }

      setImportResult({
        importedCount: totalImported,
        skippedCount: totalSkipped,
        totalParsed,
      });
      setPendingImport(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      // Refresh profile counts so Export summary stays accurate
      loadProfile();
    } catch (err) {
      setImportError(
        err.message ||
          "Import failed. Please verify the file is a valid Day One JSON export or plain-text journal.",
      );
    } finally {
      setImporting(false);
    }
  };

  const handleClearImport = () => {
    setPendingImport(null);
    setImportError("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError("");
    if (!deletePassword.trim()) {
      setDeleteError("Please enter your current password to confirm permanent deletion.");
      return;
    }

    setDeleting(true);
    try {
      await deleteUserAccount(deletePassword);
      localStorage.removeItem("token");
      localStorage.removeItem("userName");
      localStorage.removeItem("userId");
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError(err.message || "Could not delete account. Please check your password.");
      setDeleting(false);
    }
  };

  const diaryCount = profile?.stats?.diaryEntries ?? 0;
  const sessionCount = profile?.stats?.chatSessions ?? 0;
  const hasOcean = profile?.stats?.hasOceanProfile ?? false;

  const archiveSummaryText = profile
    ? `Includes ${diaryCount} diary ${diaryCount === 1 ? "entry" : "entries"}, ${sessionCount} chat ${sessionCount === 1 ? "session" : "sessions"}, and ${hasOcean ? "your OCEAN profile" : "OCEAN profile when available"}.`
    : "Includes all diary entries, chat sessions, OCEAN profile, reviews, and accuracy summaries.";

  return (
    <div className="settings-page">
      {/* Top Navigation */}
      <header className="settings-topbar">
        <div className="settings-topbar-inner">
          <Link to="/new_page" className="settings-logo" title="Engram Workspace">
            Engram
          </Link>

          <div className="settings-topbar-actions">
            <Link to="/new_page" className="settings-back-link">
              <ArrowLeftIcon />
              <span>Back to Hub</span>
            </Link>

            <div className="settings-user-pill">
              <span className="settings-avatar-sm" aria-hidden="true">
                {getInitials(displayName)}
              </span>
              <span>{displayName}</span>
            </div>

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

      {/* Main Content */}
      <main className="settings-main">
        <div className="settings-layout">
          {/* Left Anchor Rail */}
          <aside className="settings-sidebar">
            <div className="settings-sidebar-profile">
              <span className="settings-avatar-md" aria-hidden="true">
                {getInitials(displayName)}
              </span>
              <div className="settings-sidebar-identity">
                <span className="settings-sidebar-name">{displayName}</span>
                <span className="settings-sidebar-role">Account Settings</span>
              </div>
            </div>

            <nav aria-label="Settings Navigation" className="settings-nav">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const isActive = activeSection === id;
                return (
                  <a
                    key={id}
                    href={`#${id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={`settings-nav-item ${isActive ? "active" : ""}`}
                    onClick={() => setActiveSection(id)}
                  >
                    <Icon />
                    <span>{label}</span>
                  </a>
                );
              })}
            </nav>
          </aside>

          {/* Right Main Column */}
          <section className="settings-content">
            <header className="settings-header">
              <h1 className="settings-title">Account &amp; Data Settings</h1>
              <p className="settings-subtitle">
                Manage your personal archive, migrate journals, or permanently erase your Engram identity.
              </p>
            </header>

            {/* Card 0: Account Profile */}
            <article className="settings-card" id="account-profile">
              <div className="settings-card-header">
                <h2 className="settings-card-title">Account Profile</h2>
                <p className="settings-card-desc">
                  Your Engram identity details associated with this private archive.
                </p>
              </div>

              {profileError ? (
                <div className="settings-banner error" role="alert">
                  <span>{profileError}</span>
                </div>
              ) : (
                <div className="profile-summary-grid">
                  <div className="profile-field">
                    <span className="profile-field-label">Name</span>
                    <span className="profile-field-value">
                      {profileLoading ? "Loading..." : profile?.name || "—"}
                    </span>
                  </div>
                  <div className="profile-field">
                    <span className="profile-field-label">Email</span>
                    <span className="profile-field-value">
                      {profileLoading ? "Loading..." : profile?.email || "—"}
                    </span>
                  </div>
                  <div className="profile-field">
                    <span className="profile-field-label">Member Since</span>
                    <span className="profile-field-value">
                      {profileLoading ? "Loading..." : formatJoinDate(profile?.createdAt)}
                    </span>
                  </div>
                </div>
              )}
            </article>

            {/* Card 1: Export Your Data */}
            <article className="settings-card" id="export-data">
              <div className="settings-card-header">
                <h2 className="settings-card-title">Export Your Data</h2>
                <p className="settings-card-desc">
                  Download a complete, portable archive of your Diary entries, Replica chat transcripts, and OCEAN profile.
                </p>
              </div>

              <div className="settings-btn-row">
                <button
                  type="button"
                  className="settings-btn-primary"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport("json")}
                >
                  {exportingFormat === "json" ? "Preparing JSON..." : "Download JSON"}
                </button>
                <button
                  type="button"
                  className="settings-btn-outline"
                  disabled={Boolean(exportingFormat)}
                  onClick={() => handleExport("markdown")}
                >
                  {exportingFormat === "markdown"
                    ? "Preparing Markdown..."
                    : "Download Markdown"}
                </button>
              </div>

              {exportError && (
                <div className="settings-banner error" role="alert">
                  <span>{exportError}</span>
                </div>
              )}

              <p className="settings-helper-text" id="export-status">
                {exportFeedback || archiveSummaryText}
              </p>
            </article>

            {/* Card 2: Import Journal */}
            <article className="settings-card" id="import-journal">
              <div className="settings-card-header">
                <h2 className="settings-card-title">Import Journal</h2>
                <p className="settings-card-desc">
                  Bring your existing reflections into Engram without losing chronology.
                </p>
              </div>

              <div
                className={`settings-dropzone ${isDragging ? "dragging" : ""}`}
                id="dropzone"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilesSelected(e.dataTransfer.files);
                }}
              >
                <span className="settings-dropzone-icon">
                  <UploadFileIcon />
                </span>
                <p className="settings-dropzone-text">
                  Drop Day One JSON or plain-text (.txt, .md) files here
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.txt,.md"
                  multiple
                  className="settings-file-input"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                <button
                  type="button"
                  className="settings-btn-outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={importing}
                >
                  Browse Files
                </button>
              </div>

              {pendingImport && (
                <div className="settings-preview-box">
                  <p className="settings-preview-summary">
                    Ready to import {pendingImport.totalEntries}{" "}
                    {pendingImport.totalEntries === 1 ? "entry" : "entries"} from{" "}
                    {pendingImport.files.map((f) => f.filename).join(", ")}
                  </p>
                  <p className="settings-preview-meta">
                    Detected format:{" "}
                    {pendingImport.files
                      .map((f) => (f.format === "dayone" ? "Day One JSON" : "Plain Text / Markdown"))
                      .filter((v, i, arr) => arr.indexOf(v) === i)
                      .join(", ")}
                    . Original creation dates will be preserved and duplicates skipped.
                  </p>
                  <div className="settings-btn-row">
                    <button
                      type="button"
                      className="settings-btn-primary"
                      onClick={handleConfirmImport}
                      disabled={importing}
                    >
                      {importing ? "Importing..." : "Confirm Import"}
                    </button>
                    <button
                      type="button"
                      className="settings-btn-outline"
                      onClick={handleClearImport}
                      disabled={importing}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {importError && (
                <div className="settings-banner error" role="alert">
                  <span>{importError}</span>
                </div>
              )}

              {importResult && (
                <div className="settings-banner success" role="status">
                  <span>
                    Imported {importResult.importedCount}{" "}
                    {importResult.importedCount === 1 ? "entry" : "entries"}
                    {importResult.skippedCount > 0
                      ? ` (${importResult.skippedCount} ${importResult.skippedCount === 1 ? "duplicate" : "duplicates"} skipped)`
                      : ""}
                    .
                  </span>
                  <Link to="/diary" className="settings-inline-link">
                    View in Diary →
                  </Link>
                </div>
              )}

              <p className="settings-helper-text" id="import-helper">
                Original entry dates are preserved and duplicates are skipped.
              </p>
            </article>

            {/* Card 3: Danger Zone */}
            <article className="settings-card-danger" id="danger-zone">
              <div className="settings-card-header">
                <h2 className="settings-card-title-danger">Permanent Account Purge</h2>
                <p className="settings-card-desc">
                  All diaries, chats, and OCEAN persona data are irrevocably erased. This action cannot be undone.
                </p>
              </div>

              <form className="settings-purge-form" onSubmit={handleDeleteAccount}>
                <input
                  type="password"
                  aria-label="Confirm your password"
                  placeholder="Confirm your password"
                  className="settings-password-input"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    if (deleteError) setDeleteError("");
                  }}
                  autoComplete="current-password"
                  disabled={deleting}
                />
                <button
                  type="submit"
                  className="settings-btn-danger"
                  disabled={deleting}
                >
                  {deleting ? "Deleting..." : "Delete Account Permanently"}
                </button>
              </form>

              {deleteError && (
                <div className="settings-banner error" role="alert">
                  <span>{deleteError}</span>
                </div>
              )}
            </article>
          </section>
        </div>
      </main>
    </div>
  );
};

export default SettingsPage;
