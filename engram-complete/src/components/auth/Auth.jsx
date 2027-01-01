import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { getRouteLabel, sanitizeReturnPath } from "../../utils/auth";
import "./styles.css";

const Auth = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, clearExpiredOnBoot } = useAuth();

  const returnTo = sanitizeReturnPath(location.state?.from);
  const returnLabel = getRouteLabel(returnTo);
  const isSessionExpiredRedirect = location.state?.reason === "session-expired";

  const [signIn, toggle] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [showSessionExpiredNotice, setShowSessionExpiredNotice] = useState(
    isSessionExpiredRedirect,
  );
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSigningUp, setIsSigningUp] = useState(false);

  useEffect(() => {
    clearExpiredOnBoot();
  }, [clearExpiredOnBoot]);

  useEffect(() => {
    if (location.state?.reason === "session-expired") {
      setShowSessionExpiredNotice(true);
      toggle(true);
    }
  }, [location.state]);

  const clearMessage = () => {
    setMessage("");
    setMessageType("");
  };

  const handleModeSwitch = (nextSignIn) => {
    clearMessage();
    setShowSessionExpiredNotice(false);
    toggle(nextSignIn);
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    clearMessage();
    setShowSessionExpiredNotice(false);

    if (!name || !email || !password) {
      setMessage("Please fill out all fields.");
      setMessageType("error");
      return;
    }

    setIsSigningUp(true);

    try {
      await apiRequest("/api/users/register", {
        method: "POST",
        auth: false,
        body: { name, email, password },
        fallbackErrorMessage: "Registration failed. Please try again.",
      });

      setMessage("Registration successful! Please sign in.");
      setMessageType("success");
      toggle(true);
      setName("");
      setEmail("");
      setPassword("");
    } catch (err) {
      console.error("Sign up error:", err);
      setMessage(err.message || "An error occurred during registration.");
      setMessageType("error");
    } finally {
      setIsSigningUp(false);
    }
  };

  const handleSignIn = async (e) => {
    e.preventDefault();
    clearMessage();
    setShowSessionExpiredNotice(false);

    if (!email || !password) {
      setMessage("Please enter both email and password.");
      setMessageType("error");
      return;
    }

    setIsSigningIn(true);

    try {
      const data = await apiRequest("/api/users/login", {
        method: "POST",
        auth: false,
        body: { email, password },
        fallbackErrorMessage: "Login failed. Please check your credentials.",
      });

      const loggedIn = login({ token: data?.token, userName: data?.name });
      if (!loggedIn) {
        setMessage("Unable to start your session. Please try signing in again.");
        setMessageType("error");
        return;
      }

      navigate(returnTo || "/new_page", { replace: true });
    } catch (error) {
      console.error("Error logging in:", error);
      setMessage(error.message || "An error occurred while logging in.");
      setMessageType("error");
    } finally {
      setIsSigningIn(false);
    }
  };

  const sessionExpiredText = returnLabel
    ? `Your session expired. Sign in again to return to ${returnLabel}.`
    : "Your session expired. Sign in again to continue.";

  const returnCaptionText = returnLabel
    ? `You will be taken back to ${returnLabel} after signing in.`
    : "You will be taken back to your previous page after signing in.";

  return (
    <div className="auth-page-wrapper">
      <div className="auth-container">
        <div className={`panel sign-up-container ${!signIn ? "active" : ""}`}>
          <form onSubmit={handleSignUp}>
            {message && <div className={`message-box ${messageType}`}>{message}</div>}
            <h1 className="auth-title">Create Account</h1>
            <div className="input-group">
              <input
                type="text"
                placeholder="Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="input-group">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="input-group">
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className={`auth-btn ${isSigningUp ? "loading" : ""}`}
              disabled={isSigningUp}
              aria-busy={isSigningUp}
            >
              {isSigningUp && <span className="btn-spinner" aria-hidden="true" />}
              {isSigningUp ? "Signing Up..." : "Sign Up"}
            </button>
            <div className="mobile-toggle">
              <p>Already have an account?</p>
              <button
                type="button"
                onClick={() => handleModeSwitch(true)}
                className="toggle-link"
              >
                Sign In
              </button>
            </div>
          </form>
        </div>

        <div className={`panel sign-in-container ${signIn ? "active" : ""}`}>
          <form onSubmit={handleSignIn}>
            {showSessionExpiredNotice && (
              <div className="session-expired-banner" role="status">
                <svg
                  className="session-expired-icon"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
                  />
                </svg>
                <p className="session-expired-text">{sessionExpiredText}</p>
              </div>
            )}
            {message && <div className={`message-box ${messageType}`}>{message}</div>}
            <h1 className="auth-title">Sign In</h1>
            <div className="input-group">
              <input
                type="email"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="input-group">
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Link to="/forgot-password" className="forgot-password">
              Forgot password?
            </Link>
            <button
              type="submit"
              className={`auth-btn ${isSigningIn ? "loading" : ""}`}
              disabled={isSigningIn}
              aria-busy={isSigningIn}
            >
              {isSigningIn && <span className="btn-spinner" aria-hidden="true" />}
              {isSigningIn ? "Signing In..." : "Sign In"}
            </button>
            {returnTo && (
              <p className="return-helper-caption">{returnCaptionText}</p>
            )}
            <div className="mobile-toggle">
              <p>Don't have an account?</p>
              <button
                type="button"
                onClick={() => handleModeSwitch(false)}
                className="toggle-link"
              >
                Sign Up
              </button>
            </div>
          </form>
        </div>

        <div className={`overlay-container ${!signIn ? "right-panel-active" : ""}`}>
          <div className="overlay">
            <div className="overlay-panel overlay-left">
              <h1 className="overlay-title">Hello!</h1>
              <p>Enter your details and start your journey with Engram</p>
              <button
                type="button"
                className="auth-btn ghost"
                onClick={() => handleModeSwitch(true)}
              >
                Sign In
              </button>
            </div>

            <div className="overlay-panel overlay-right">
              <h1 className="overlay-title">Welcome Back</h1>
              <p>Access your Engram account and continue your journey</p>
              <button
                type="button"
                className="auth-btn ghost"
                onClick={() => handleModeSwitch(false)}
              >
                Sign Up
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Auth;