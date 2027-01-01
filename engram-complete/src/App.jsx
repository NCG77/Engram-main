import React, { Suspense, lazy, useEffect } from "react";
import "./App.css";
import {
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
} from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
import { useAuth } from "./context/AuthContext";
import {
  clearStoredAuth,
  getRawStoredToken,
  isTokenValid,
  sanitizeReturnPath,
} from "./utils/auth";

const Auth = lazy(() => import("./components/auth/Auth"));
const ForgotPassword = lazy(() => import("./components/auth/ForgotPassword"));
const ResetPassword = lazy(() => import("./components/auth/ResetPassword"));
const NewPage = lazy(() => import("./components/new_page/new_page"));
const ChatInterface = lazy(() => import("./components/chat_page/ChatInterface"));
const DiaryApp = lazy(() => import("./components/diary_page/DiaryApp"));
const LandingPage = lazy(() => import("./components/LandingPage/landing"));
const PrivacyPolicy = lazy(() => import("./components/policies/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./components/policies/TermsOfService"));

const PageLoader = () => (
  <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", fontFamily: "var(--font-claude-sans, system-ui, sans-serif)", color: "#111" }}>
    Loading...
  </div>
);

// Route for authenticated users only (/new_page, /chat, /diary)
// Validates JWT expiry; clears stale tokens and redirects to /auth with return intent.
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, expiredOnBoot, logout } = useAuth();
  const location = useLocation();

  const rawToken = getRawStoredToken();
  const hasExpiredToken = Boolean(rawToken && !isTokenValid(rawToken));
  const valid = isAuthenticated && !hasExpiredToken;

  useEffect(() => {
    if (hasExpiredToken) {
      logout();
    }
  }, [hasExpiredToken, logout]);

  if (!valid) {
    if (hasExpiredToken) {
      clearStoredAuth();
    }
    const requestedPath = sanitizeReturnPath(
      `${location.pathname}${location.search}`,
    );
    const navState = {};
    if (requestedPath) {
      navState.from = requestedPath;
    }
    if (hasExpiredToken || expiredOnBoot) {
      navState.reason = "session-expired";
    }
    return <Navigate to="/auth" replace state={navState} />;
  }

  return children;
};

// Route for guests / logged-out users only ("/", "/auth", "/forgot-password")
// If logged in with a valid token: redirects to "/new_page"
const GuestOnlyRoute = ({ children }) => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/new_page" replace /> : children;
};

const App = () => {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="main-app-container">
      <ErrorBoundary
        scope="route"
        resetKey={`${location.pathname}${location.search}`}
        onNavigate={(target) => navigate(target)}
      >
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Landing page: disabled if logged in -> goes to /new_page */}
            <Route
              path="/"
              element={
                <GuestOnlyRoute>
                  <LandingPage />
                </GuestOnlyRoute>
              }
            />
            <Route
              path="/auth"
              element={
                <GuestOnlyRoute>
                  <Auth />
                </GuestOnlyRoute>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <GuestOnlyRoute>
                  <ForgotPassword />
                </GuestOnlyRoute>
              }
            />
            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Workspace & apps: disabled if logged out -> goes to /auth */}
            <Route
              path="/new_page"
              element={
                <ProtectedRoute>
                  <NewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <ChatInterface />
                </ProtectedRoute>
              }
            />
            <Route
              path="/diary"
              element={
                <ProtectedRoute>
                  <DiaryApp />
                </ProtectedRoute>
              }
            />

            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/terms-of-service" element={<TermsOfService />} />

            {/* Catch-all: take user to /new_page if logged in, or / if logged out */}
            <Route
              path="*"
              element={
                <Navigate to={isAuthenticated ? "/new_page" : "/"} replace />
              }
            />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
};

export default App;
