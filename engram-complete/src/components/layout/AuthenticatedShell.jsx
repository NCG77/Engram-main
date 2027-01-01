import { useState, useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import "./AuthenticatedShell.css";

const NAV_ITEMS = [
  { label: "Workspace", to: "/workspace" },
  { label: "Diary", to: "/diary" },
  { label: "AI Companion", to: "/chat" },
];

const getInitialTheme = () => {
  const saved =
    localStorage.getItem("engram-theme") || localStorage.getItem("diary-theme");
  return saved !== "light";
};

const AuthenticatedShell = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isDarkMode, setIsDarkMode] = useState(getInitialTheme);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [userName, setUserName] = useState(() => localStorage.getItem("userName") || "");
  const accountMenuRef = useRef(null);

  const isFixedViewportRoute =
    location.pathname.startsWith("/diary") || location.pathname.startsWith("/chat");

  useEffect(() => {
    const storedName = localStorage.getItem("userName") || "";
    setUserName(storedName);
    setIsAccountOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const themeValue = isDarkMode ? "dark" : "light";
    localStorage.setItem("engram-theme", themeValue);
    localStorage.setItem("diary-theme", themeValue);
    document.body.setAttribute("data-theme", themeValue);
    document.body.classList.toggle("dark-mode", isDarkMode);
    document.body.classList.toggle("light-mode", !isDarkMode);

    return () => {
      document.body.removeAttribute("data-theme");
      document.body.classList.remove("dark-mode", "light-mode");
    };
  }, [isDarkMode]);

  useEffect(() => {
    if (!isAccountOpen) return;

    const handleClickOutside = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setIsAccountOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsAccountOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isAccountOpen]);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleSignOut = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("userName");
    setIsAccountOpen(false);
    navigate("/");
  };

  const handleMenuNavigate = (path) => {
    setIsAccountOpen(false);
    navigate(path);
  };

  return (
    <div
      className={`auth-shell ${isDarkMode ? "dark-mode" : "light-mode"} ${
        isFixedViewportRoute ? "auth-shell-fixed" : "auth-shell-scroll"
      }`}
      data-theme={isDarkMode ? "dark" : "light"}
    >
      <header className="auth-shell-header">
        <div className="auth-shell-bar">
          <Link to="/workspace" className="auth-shell-brand" title="Engram Workspace">
            <svg
              className="auth-shell-brand-icon"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="18" height="18" rx="4" />
              <path d="M8 9h8M8 12h6M8 15h4" strokeLinecap="round" />
            </svg>
            <span className="auth-shell-brand-text">Engram</span>
          </Link>

          <nav
            aria-label="Primary Navigation"
            className="auth-shell-switcher auth-shell-switcher-desktop"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `auth-shell-tab ${isActive ? "active" : ""}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="auth-shell-actions">
            <button
              type="button"
              className="auth-shell-theme-btn"
              onClick={toggleTheme}
              aria-label={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDarkMode ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                </svg>
              )}
            </button>

            <div className="auth-shell-account" ref={accountMenuRef}>
              <button
                type="button"
                id="account-menu-button"
                className={`auth-shell-account-btn ${isAccountOpen ? "open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={isAccountOpen}
                onClick={() => setIsAccountOpen((prev) => !prev)}
              >
                <span className="auth-shell-account-name">{userName || "Account"}</span>
                <svg
                  className={`auth-shell-chevron ${isAccountOpen ? "rotated" : ""}`}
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
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {isAccountOpen && (
                <div
                  id="account-dropdown"
                  className="auth-shell-dropdown"
                  role="menu"
                  aria-labelledby="account-menu-button"
                >
                  <button
                    type="button"
                    className="auth-shell-menu-item"
                    role="menuitem"
                    onClick={() => handleMenuNavigate("/#faq")}
                  >
                    FAQ
                  </button>
                  <button
                    type="button"
                    className="auth-shell-menu-item"
                    role="menuitem"
                    onClick={() => handleMenuNavigate("/privacy-policy")}
                  >
                    Privacy Policy
                  </button>
                  <button
                    type="button"
                    className="auth-shell-menu-item"
                    role="menuitem"
                    onClick={() => handleMenuNavigate("/terms-of-service")}
                  >
                    Terms of Service
                  </button>
                  <div className="auth-shell-menu-divider" role="separator" />
                  <button
                    type="button"
                    className="auth-shell-menu-item auth-shell-menu-signout"
                    role="menuitem"
                    onClick={handleSignOut}
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <nav
          aria-label="Mobile Primary Navigation"
          className="auth-shell-mobile-nav"
        >
          <div className="auth-shell-switcher auth-shell-switcher-mobile">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `auth-shell-tab ${isActive ? "active" : ""}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      <div className="auth-shell-body">
        <Outlet context={{ isDarkMode, toggleTheme }} />
      </div>
    </div>
  );
};

export default AuthenticatedShell;
