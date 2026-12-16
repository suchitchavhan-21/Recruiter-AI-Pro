const CSRF_COOKIE_NAME = "csrf_token";
const AUTH_SYNC_CHANNEL = "recruiter_auth_channel";
const AUTH_SYNC_STORAGE_KEY = "recruiter_auth_sync";
const REFRESH_TS_STORAGE_KEY = "recruiter_auth_refresh_ts";
let cachedCsrfToken: string | null = null;
let inflightRefreshPromise: Promise<{ success: boolean; csrfToken?: string } | null> | null = null;

export interface AuthSyncMessage {
  type: "logout" | "login" | "session_expired";
  userId?: string;
  ts: number;
}

export function broadcastAuthEvent(type: AuthSyncMessage["type"], userId?: string): void {
  if (typeof window === "undefined") return;
  const payload: AuthSyncMessage = { type, ...(userId ? { userId } : {}), ts: Date.now() };
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
      channel.postMessage(payload);
      channel.close();
    }
  } catch {
    // Ignore BroadcastChannel restriction in isolated contexts
  }
  try {
    window.localStorage?.setItem(AUTH_SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage quota/private-mode errors
  }
}

export function notifySessionInvalidated(code?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent("recruiter:session-invalidated", { detail: { code: code || "SESSION_EXPIRED" } }));
  } catch {
    // Ignore dispatch errors
  }
}

function clearLegacyAuthStorage(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  } catch {
    // Ignore storage errors in sandboxed contexts
  }
}

async function performSingleRefresh(startedAtMs: number): Promise<{ success: boolean; csrfToken?: string } | null> {
  // Check whether another tab just rotated cookies after our request started
  try {
    const lastRefreshTs = Number(window.localStorage?.getItem(REFRESH_TS_STORAGE_KEY) || "0");
    if (Number.isFinite(lastRefreshTs) && lastRefreshTs >= startedAtMs - 1000) {
      const updatedCsrf = readCookie(CSRF_COOKIE_NAME) || cachedCsrfToken || undefined;
      return { success: true, csrfToken: updatedCsrf };
    }
  } catch {
    // Proceed with direct refresh if localStorage is unavailable
  }

  const csrfToken = await resolveCsrfToken();
  const refreshHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Auth-Transport": "cookie"
  };
  if (csrfToken) {
    refreshHeaders["X-CSRF-Token"] = csrfToken;
  }

  const refreshResponse = await window.fetch("/api/auth/refresh", {
    method: "POST",
    credentials: "include",
    headers: refreshHeaders,
    body: JSON.stringify({})
  });

  if (!refreshResponse.ok) {
    const errBody = await refreshResponse.clone().json().catch(() => ({}));
    notifySessionInvalidated(errBody?.error?.code);
    return null;
  }

  const refreshData = await refreshResponse.json().catch(() => ({}));
  if (refreshData?.csrfToken) {
    cachedCsrfToken = refreshData.csrfToken;
  }
  try {
    window.localStorage?.setItem(REFRESH_TS_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
  return {
    success: true,
    csrfToken: refreshData?.csrfToken
  };
}

async function refreshSessionTokens(): Promise<{ success: boolean; csrfToken?: string } | null> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  const startedAtMs = Date.now();
  inflightRefreshPromise = (async () => {
    try {
      const navLocks = typeof navigator !== "undefined" ? (navigator as any).locks : undefined;
      if (navLocks && typeof navLocks.request === "function") {
        return await navLocks.request("recruiter_auth_refresh", () => performSingleRefresh(startedAtMs));
      }
      return await performSingleRefresh(startedAtMs);
    } catch (err) {
      console.error("Auto token refresh failed:", err);
      return null;
    } finally {
      inflightRefreshPromise = null;
    }
  })();

  return inflightRefreshPromise;
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined" || !document.cookie) return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.substring(prefix.length));
    }
  }
  return null;
}

let inflightCsrfPromise: Promise<string | null> | null = null;

async function resolveCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie(CSRF_COOKIE_NAME);
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  if (inflightCsrfPromise) {
    return inflightCsrfPromise;
  }
  inflightCsrfPromise = (async () => {
    try {
      const res = await window.fetch("/api/csrf-token", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data?.csrfToken) {
          cachedCsrfToken = data.csrfToken;
          return data.csrfToken;
        }
      }
    } catch {
      // Ignore CSRF prefetch error; server will validate if cookies are present
    } finally {
      inflightCsrfPromise = null;
    }
    return null;
  })();
  return inflightCsrfPromise;
}

// API Fetch utility anchored on HttpOnly cookies + double-submit CSRF header (never persists JWTs in localStorage)
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  clearLegacyAuthStorage();

  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const options: RequestInit = { ...init };
  const method = (options.method || "GET").toUpperCase();
  const isApiCall = url.startsWith("/api/") || url.startsWith(window.location.origin + "/api/");

  if (!options.credentials) {
    options.credentials = "include";
  }

  if (isApiCall) {
    const headers = new Headers(options.headers || {});
    if (!headers.has("X-Auth-Transport")) {
      headers.set("X-Auth-Transport", "cookie");
    }
    const isMutating = method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";
    if (isMutating && !headers.has("X-CSRF-Token")) {
      const csrfToken = await resolveCsrfToken();
      if (csrfToken) {
        headers.set("X-CSRF-Token", csrfToken);
      }
    }
    options.headers = headers;
  }

  const response = await window.fetch(input, options);

  let finalResponse = response;
  if (
    response.status === 401 &&
    isApiCall &&
    !url.includes("/api/auth/login") &&
    !url.includes("/api/login") &&
    !url.includes("/api/auth/register") &&
    !url.includes("/api/register") &&
    !url.includes("/api/auth/logout") &&
    !url.includes("/api/logout") &&
    !url.includes("/api/auth/refresh") &&
    !url.includes("/api/refresh-token") &&
    !url.includes("/api/auth/mfa/verify") &&
    !url.includes("/api/admin/me/step-up")
  ) {
    const refreshed = await refreshSessionTokens();
    if (refreshed?.success) {
      const retryInit = { ...options };
      const retryHeaders = new Headers(retryInit.headers || {});
      const updatedCsrf = refreshed.csrfToken || readCookie(CSRF_COOKIE_NAME) || cachedCsrfToken;
      if (updatedCsrf) {
        retryHeaders.set("X-CSRF-Token", updatedCsrf);
      }
      retryInit.headers = retryHeaders;
      finalResponse = await window.fetch(input, retryInit);
      if (finalResponse.status === 401) {
        notifySessionInvalidated("SESSION_REVOKED");
      }
    }
  }

  if (
    url.includes("/login") ||
    url.includes("/register") ||
    url.includes("/refresh") ||
    url.includes("/verify-email") ||
    url.includes("/mfa/verify") ||
    url.includes("/accept-invitation") ||
    url.includes("/csrf-token")
  ) {
    try {
      const clone = finalResponse.clone();
      const data = await clone.json();
      if (data && data.csrfToken) {
        cachedCsrfToken = data.csrfToken;
      }
    } catch {
      // Ignore JSON parsing errors
    }
  }

  if (url.includes("/logout")) {
    clearLegacyAuthStorage();
    cachedCsrfToken = null;
  }

  return finalResponse;
}
