import React from "react";
import { getValidStoredToken } from "../utils/auth";
import "./ErrorBoundary.css";

function isChunkLoadError(error) {
  if (!error) return false;
  const name = String(error.name || "");
  const message = String(error.message || "");
  return (
    name === "ChunkLoadError" ||
    /Loading chunk [\d]+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message) ||
    /error loading dynamically imported module/i.test(message)
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, isChunkError: false };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      isChunkError: isChunkLoadError(error),
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Engram ErrorBoundary caught an error:", error, errorInfo);
  }

  componentDidUpdate(prevProps) {
    if (
      this.state.hasError &&
      this.props.resetKey !== undefined &&
      this.props.resetKey !== prevProps.resetKey
    ) {
      this.setState({ hasError: false, isChunkError: false });
    }
  }

  handleTryAgain = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  handleNavigateHome = () => {
    const isAuthenticated = Boolean(getValidStoredToken());
    const destination = isAuthenticated ? "/new_page" : "/";

    if (typeof this.props.onNavigate === "function") {
      this.setState({ hasError: false, isChunkError: false }, () => {
        this.props.onNavigate(destination);
      });
    } else {
      window.location.assign(destination);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isAuthenticated = Boolean(getValidStoredToken());
    const backLabel = isAuthenticated ? "Back to Workspace" : "Back to Home";
    const heading = this.state.isChunkError
      ? "This page needs a quick refresh"
      : "Something went wrong";
    const description = this.state.isChunkError
      ? "A newer version of Engram may be available, or this view could not finish loading. Reload to get back on track."
      : "Engram ran into an unexpected display issue on this page. Your saved diary entries and conversations are safe.";

    return (
      <div className="engram-error-page" role="alert">
        <div className="engram-error-card">
          <div className="engram-error-brand">Engram</div>
          <div className="engram-error-icon" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h1 className="engram-error-heading">{heading}</h1>
          <p className="engram-error-description">{description}</p>
          <div className="engram-error-actions">
            <button
              type="button"
              className="engram-error-btn-primary"
              onClick={this.handleTryAgain}
            >
              Try again
            </button>
            <button
              type="button"
              className="engram-error-btn-secondary"
              onClick={this.handleNavigateHome}
            >
              {backLabel}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
