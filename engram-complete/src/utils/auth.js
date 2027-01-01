const TOKEN_STORAGE_KEY = "token";
const USER_NAME_STORAGE_KEY = "userName";

const DISALLOWED_RETURN_PREFIXES = [
  "/auth",
  "/forgot-password",
  "/reset-password",
];

const ROUTE_LABELS = {
  "/diary": "Diary",
  "/chat": "Chat",
  "/new_page": "Workspace",
};

/**
 * Safely decodes the payload segment of a JWT without verifying signature.
 * Returns null if the token is missing or malformed.
 */
export function decodeJwtPayload(token) {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const jsonStr = new TextDecoder().decode(bytes);
    const payload = JSON.parse(jsonStr);
    return payload && typeof payload === "object" ? payload : null;
  } catch {
    return null;
  }
}

/**
 * Returns true if the token is a structurally valid JWT whose `exp` claim is in the future.
 */
export function isTokenValid(token) {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") {
    return false;
  }
  return payload.exp * 1000 > Date.now();
}

export function clearStoredAuth() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_NAME_STORAGE_KEY);
  } catch {
    // Ignore storage access failures in restricted browser environments.
  }
}

export function getRawStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredUserName() {
  try {
    return localStorage.getItem(USER_NAME_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function storeAuth({ token, userName }) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
    if (typeof userName === "string") {
      localStorage.setItem(USER_NAME_STORAGE_KEY, userName);
    }
  } catch {
    // Ignore storage access failures.
  }
}

/**
 * Reads the stored token and validates its expiry.
 * Clears stale credentials immediately if an invalid or expired token is present.
 */
export function getValidStoredToken() {
  const raw = getRawStoredToken();
  if (!raw) return null;
  if (!isTokenValid(raw)) {
    clearStoredAuth();
    return null;
  }
  return raw;
}

/**
 * Validates that a return path is a safe internal app path starting with a single "/".
 * Rejects protocol-relative URLs ("//..."), backslash paths ("/\..."), external URLs,
 * control characters, and auth-flow paths.
 */
export function sanitizeReturnPath(path) {
  if (typeof path !== "string") return null;
  const trimmed = path.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/[\r\n\0]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed, "https://engram.local");
    if (parsed.origin !== "https://engram.local") return null;
    const normalized = `${parsed.pathname}${parsed.search}`;
    if (
      DISALLOWED_RETURN_PREFIXES.some(
        (prefix) =>
          parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`),
      )
    ) {
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

/**
 * Returns a human-friendly destination label for a sanitized internal route path.
 */
export function getRouteLabel(path) {
  const safePath = sanitizeReturnPath(path);
  if (!safePath) return null;
  const pathname = safePath.split("?")[0];
  return ROUTE_LABELS[pathname] || null;
}
