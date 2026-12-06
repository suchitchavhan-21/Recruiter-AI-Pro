const CSRF_COOKIE_NAME = "csrf_token";
let cachedCsrfToken: string | null = null;
let inflightRefreshPromise: Promise<{ accessToken: string; refreshToken?: string; csrfToken?: string } | null> | null = null;

async function refreshSessionTokens(): Promise<{ accessToken: string; refreshToken?: string; csrfToken?: string } | null> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise;
  }

  inflightRefreshPromise = (async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken && !readCookie(CSRF_COOKIE_NAME)) {
      return null;
    }

    try {
      const csrfToken = await resolveCsrfToken();
      const refreshHeaders: Record<string, string> = {
        "Content-Type": "application/json"
      };
      if (refreshToken) {
        refreshHeaders["X-Refresh-Token"] = refreshToken;
      }
      if (csrfToken) {
        refreshHeaders["X-CSRF-Token"] = csrfToken;
      }

      const refreshResponse = await window.fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: refreshHeaders,
        body: JSON.stringify(refreshToken ? { refreshToken } : {})
      });

      if (!refreshResponse.ok) {
        return null;
      }

      const refreshData = await refreshResponse.json();
      if (refreshData?.csrfToken) {
        cachedCsrfToken = refreshData.csrfToken;
      }
      if (refreshData?.accessToken) {
        localStorage.setItem("access_token", refreshData.accessToken);
        if (refreshData.refreshToken) {
          localStorage.setItem("refresh_token", refreshData.refreshToken);
        }
        return refreshData;
      }
      return null;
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

// Enterprise API Fetch Utility with HttpOnly Cookie credentials, CSRF protection, and Bearer Token redundancy
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === "string" ? input : (input instanceof URL ? input.toString() : input.url);
  const options: RequestInit = { ...init };
  const method = (options.method || "GET").toUpperCase();
  const isApiCall = url.startsWith("/api/") || url.includes(window.location.origin + "/api/");

  // 1. Ensure credentials: 'include' for secure cookie transfer across frames
  if (!options.credentials) {
    options.credentials = "include";
  }

  // 2. Inject Bearer token and CSRF token on API requests
  if (isApiCall) {
    const headers = new Headers(options.headers || {});
    const token = localStorage.getItem("access_token");
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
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

  // 3. Execute the actual fetch request
  const response = await window.fetch(input, options);

  // 4. Transparent token refresh interception on 401 Unauthorized (deduplicated across parallel calls)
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
    if (refreshed?.accessToken) {
      const retryInit = { ...options };
      const retryHeaders = new Headers(retryInit.headers || {});
      retryHeaders.set("Authorization", `Bearer ${refreshed.accessToken}`);
      const updatedCsrf = readCookie(CSRF_COOKIE_NAME) || cachedCsrfToken;
      if (updatedCsrf) {
        retryHeaders.set("X-CSRF-Token", updatedCsrf);
      }
      retryInit.headers = retryHeaders;
      finalResponse = await window.fetch(input, retryInit);
    }
  }

  // 5. Post-fetch processing: capture tokens or clear on logout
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
      if (data && data.accessToken) {
        localStorage.setItem("access_token", data.accessToken);
      }
      if (data && data.refreshToken) {
        localStorage.setItem("refresh_token", data.refreshToken);
      }
      if (data && data.csrfToken) {
        cachedCsrfToken = data.csrfToken;
      }
    } catch {
      // Ignore JSON parsing errors
    }
  }

  // Handle logout
  if (url.includes("/logout")) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    cachedCsrfToken = null;
  }

  // Clear tokens only when refresh failed or retried request still fails 401
  if (finalResponse.status === 401 && isApiCall && !url.includes("/login")) {
    localStorage.removeItem("access_token");
    if (url.includes("/refresh")) {
      localStorage.removeItem("refresh_token");
    }
  }

  return finalResponse;
}
