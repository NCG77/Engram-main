import { clearStoredAuth, getRawStoredToken, sanitizeReturnPath } from "../utils/auth";

const DEFAULT_BACKEND_BASE_URL = "http://localhost:5000";
const DEFAULT_SERVICE_ERROR =
  "We couldn't reach the Engram service right now. Please try again in a moment.";
const DEFAULT_REQUEST_ERROR = "Something went wrong. Please try again.";
const SESSION_EXPIRED_ERROR = "Your session expired. Please sign in again.";

let unauthorizedHandler = null;
let isHandlingUnauthorized = false;

export class ApiError extends Error {
  constructor(
    message,
    { status = null, data = null, isSessionExpired = false, isNetworkError = false } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.isSessionExpired = isSessionExpired;
    this.isNetworkError = isNetworkError;
  }
}

export function getApiBaseUrl() {
  let envUrl;
  try {
    if (typeof import.meta !== "undefined" && import.meta.env) {
      envUrl = import.meta.env.VITE_REACT_APP_BACKEND_BASEURL;
    }
  } catch {
    envUrl = undefined;
  }

  const resolved =
    typeof envUrl === "string" && envUrl.trim().length > 0
      ? envUrl.trim()
      : DEFAULT_BACKEND_BASE_URL;

  return resolved.replace(/\/+$/, "");
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === "function" ? handler : null;
}

export function resetUnauthorizedHandling() {
  isHandlingUnauthorized = false;
}

function getCurrentReturnPath() {
  if (typeof window === "undefined") return null;
  const candidate = `${window.location.pathname}${window.location.search}`;
  return sanitizeReturnPath(candidate);
}

function triggerUnauthorizedRecovery() {
  if (isHandlingUnauthorized) {
    return;
  }
  isHandlingUnauthorized = true;
  clearStoredAuth();

  const returnTo = getCurrentReturnPath();
  if (unauthorizedHandler) {
    unauthorizedHandler({ returnTo });
  } else if (typeof window !== "undefined" && window.location.pathname !== "/auth") {
    window.location.assign("/auth");
  }
}

function isJsonContentType(contentType) {
  if (!contentType) return false;
  const lower = contentType.toLowerCase();
  return lower.includes("application/json") || lower.includes("+json");
}

async function parseJsonSafely(response) {
  if (response.status === 204) {
    return { ok: true, data: null };
  }

  const contentType = response.headers.get("content-type") || "";
  if (!isJsonContentType(contentType)) {
    return { ok: false, data: null };
  }

  try {
    const rawText = await response.text();
    if (!rawText || !rawText.trim()) {
      return { ok: true, data: null };
    }
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, data: null };
  }
}

/**
 * Shared frontend API client.
 * - Resolves VITE_REACT_APP_BACKEND_BASEURL with a safe fallback.
 * - Attaches Authorization bearer header when `auth` is true (default).
 * - Checks content-type before parsing JSON so HTML / 502 responses never throw SyntaxError.
 * - Intercepts HTTP 401 on authenticated requests, deduplicating concurrent cleanups and redirects.
 */
export async function apiRequest(
  path,
  {
    method = "GET",
    body,
    headers = {},
    auth = true,
    fallbackErrorMessage = DEFAULT_REQUEST_ERROR,
    signal,
  } = {},
) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${getApiBaseUrl()}${normalizedPath}`;

  const requestHeaders = { ...headers };
  let serializedBody = body;

  if (body !== undefined && body !== null && !(body instanceof FormData)) {
    if (!requestHeaders["Content-Type"]) {
      requestHeaders["Content-Type"] = "application/json";
    }
    if (typeof body !== "string") {
      serializedBody = JSON.stringify(body);
    }
  }

  if (auth) {
    const token = getRawStoredToken();
    if (token && !requestHeaders.Authorization) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: serializedBody,
      signal,
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(DEFAULT_SERVICE_ERROR, { isNetworkError: true });
  }

  if (response.status === 401 && auth) {
    triggerUnauthorizedRecovery();
    throw new ApiError(SESSION_EXPIRED_ERROR, {
      status: 401,
      isSessionExpired: true,
    });
  }

  const parsed = await parseJsonSafely(response);

  if (!response.ok) {
    if (parsed.ok && parsed.data && typeof parsed.data === "object") {
      const serverMessage =
        (typeof parsed.data.error === "string" && parsed.data.error.trim()) ||
        (typeof parsed.data.message === "string" && parsed.data.message.trim());
      throw new ApiError(serverMessage || fallbackErrorMessage, {
        status: response.status,
        data: parsed.data,
      });
    }

    throw new ApiError(DEFAULT_SERVICE_ERROR, {
      status: response.status,
    });
  }

  if (!parsed.ok) {
    throw new ApiError(DEFAULT_SERVICE_ERROR, {
      status: response.status,
    });
  }

  return parsed.data;
}
