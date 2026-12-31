import React from "react";
import { useLocation } from "react-router-dom";
import usePageTitle from "../../hooks/usePageTitle";

const ROUTE_TITLES = {
  "/": "Engram — Store Your Digital Self Online",
  "/auth": "Sign In | Engram",
  "/forgot-password": "Forgot Password | Engram",
  "/reset-password": "Reset Password | Engram",
  "/new_page": "Workspace | Engram",
  "/chat": "Chat | Engram",
  "/diary": "Diary | Engram",
  "/privacy-policy": "Privacy Policy | Engram",
  "/terms-of-service": "Terms of Service | Engram",
};

const RouteA11yShell = ({ children }) => {
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  const pageTitle =
    ROUTE_TITLES[normalizedPath] || "Engram — Store Your Digital Self Online";

  usePageTitle(pageTitle);

  const handleSkipToMain = (event) => {
    const mainTarget = document.getElementById("main-content");
    if (mainTarget) {
      event.preventDefault();
      mainTarget.focus();
      if (typeof mainTarget.scrollIntoView === "function") {
        mainTarget.scrollIntoView({ block: "nearest" });
      }
    }
  };

  return (
    <>
      <a
        href="#main-content"
        className="skip-to-main-link"
        onClick={handleSkipToMain}
      >
        Skip to main content
      </a>
      {children}
    </>
  );
};

export default RouteA11yShell;
