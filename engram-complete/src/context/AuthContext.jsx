import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  resetUnauthorizedHandling,
  setUnauthorizedHandler,
} from "../api/client";
import {
  clearStoredAuth,
  getRawStoredToken,
  getStoredUserName,
  isTokenValid,
  sanitizeReturnPath,
  storeAuth,
} from "../utils/auth";

const AuthContext = createContext(null);

function readInitialAuthState() {
  const rawToken = getRawStoredToken();
  if (!rawToken) {
    return { token: null, userName: "", expiredOnBoot: false };
  }
  if (!isTokenValid(rawToken)) {
    clearStoredAuth();
    return { token: null, userName: "", expiredOnBoot: true };
  }
  return {
    token: rawToken,
    userName: getStoredUserName(),
    expiredOnBoot: false,
  };
}

export const AuthProvider = ({ children }) => {
  const initialStateRef = useRef(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = readInitialAuthState();
  }

  const [token, setToken] = useState(initialStateRef.current.token);
  const [userName, setUserName] = useState(initialStateRef.current.userName);
  const [expiredOnBoot, setExpiredOnBoot] = useState(
    initialStateRef.current.expiredOnBoot,
  );

  const navigate = useNavigate();
  const location = useLocation();
  const locationRef = useRef(location);
  locationRef.current = location;

  const clearExpiredOnBoot = useCallback(() => {
    setExpiredOnBoot(false);
  }, []);

  const login = useCallback(({ token: nextToken, userName: nextUserName }) => {
    if (!nextToken || !isTokenValid(nextToken)) {
      clearStoredAuth();
      setToken(null);
      setUserName("");
      return false;
    }
    storeAuth({ token: nextToken, userName: nextUserName || "" });
    setExpiredOnBoot(false);
    resetUnauthorizedHandling();
    setToken(nextToken);
    setUserName(nextUserName || "");
    return true;
  }, []);

  const logout = useCallback(() => {
    clearStoredAuth();
    setExpiredOnBoot(false);
    resetUnauthorizedHandling();
    setToken(null);
    setUserName("");
  }, []);

  const expireSession = useCallback(
    ({ returnTo } = {}) => {
      clearStoredAuth();
      setExpiredOnBoot(false);
      setToken(null);
      setUserName("");

      const currentPath = `${locationRef.current.pathname}${locationRef.current.search}`;
      const safeReturnTo = sanitizeReturnPath(returnTo ?? currentPath);

      const nextState = { reason: "session-expired" };
      if (safeReturnTo) {
        nextState.from = safeReturnTo;
      }

      navigate("/auth", { replace: true, state: nextState });
    },
    [navigate],
  );

  const checkSession = useCallback(() => {
    const currentToken = token || getRawStoredToken();
    if (!currentToken) {
      return { valid: false, expired: expiredOnBoot };
    }
    if (!isTokenValid(currentToken)) {
      clearStoredAuth();
      setToken(null);
      setUserName("");
      return { valid: false, expired: true };
    }
    return { valid: true, expired: false };
  }, [token, expiredOnBoot]);

  useEffect(() => {
    setUnauthorizedHandler(({ returnTo }) => {
      expireSession({ returnTo });
    });
    return () => {
      setUnauthorizedHandler(null);
    };
  }, [expireSession]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== "token" && event.key !== "userName" && event.key !== null) {
        return;
      }
      const nextRaw = getRawStoredToken();
      if (!nextRaw || !isTokenValid(nextRaw)) {
        if (nextRaw) clearStoredAuth();
        setToken(null);
        setUserName("");
      } else {
        resetUnauthorizedHandling();
        setToken(nextRaw);
        setUserName(getStoredUserName());
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const isAuthenticated = Boolean(token && isTokenValid(token));

  const value = useMemo(
    () => ({
      token: isAuthenticated ? token : null,
      userName: isAuthenticated ? userName : "",
      isAuthenticated,
      expiredOnBoot,
      clearExpiredOnBoot,
      login,
      logout,
      expireSession,
      checkSession,
    }),
    [
      token,
      userName,
      isAuthenticated,
      expiredOnBoot,
      clearExpiredOnBoot,
      login,
      logout,
      expireSession,
      checkSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
