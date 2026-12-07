const CSRF_COOKIE_NAME = "csrf_token";
let cachedCsrfToken: string | null = null;
let inflightRefreshPromise: Promise<{ success: boolean; csrfToken?: string } | null> | null = null;

function clearLegacyAuthStorage(): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  } catch {
    // Ignore storage errors in sandboxed contexts
  }
}

async function refreshSessionTokens(): Promise<{ success: boolean; csrfToken?: string } | null> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    try {
      const csrfToken = await resolveCsrfToken();
      const refreshHeaders: Record<string, string> = {
        "Content-Type": "application/json"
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
        return null;
      }

      const refreshData = await refreshResponse.json().catch(() => ({}));
      if (refreshData?.csrfToken) {
        cachedCsrfToken = refreshData.csrfToken;
      }
      return {
        success: true,
        csrfToken: refreshData?.csrfToken
      };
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

async function resolveCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie(CSRF_COOKIE_NAME);
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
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
  }
  return null;
}

// API Fetch utility anchored on HttpOnly cookies + double-submit CSRF header (never persists JWTs in localStorage)
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  clearLegacyAuthStorage();

  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  const options: RequestInit = { ...init };
  const method = (options.method || "GET").toUpperCase();
  const isApiCall = url.startsWith("/api/") || url.includes(window.location.origin + "/api/");

  if (!options.credentials) {
    options.credentials = "include";
  }

  if (isApiCall) {
    const headers = new Headers(options.headers || {});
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
    !url.includes("/api/auth/refresh") &&
    !url.includes("/api/refresh-token")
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
    }
  }

  if (
    url.includes("/login") ||
    url.includes("/register") ||
    url.includes("/refresh") ||
    url.includes("/verify-email") ||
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
