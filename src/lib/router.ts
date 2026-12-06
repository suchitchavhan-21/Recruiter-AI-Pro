export type AppTab =
  | "home"
  | "interview"
  | "jobs"
  | "dashboard"
  | "study"
  | "profile"
  | "resume"
  | "calibrate"
  | "rag"
  | "admin";

const VALID_TABS = new Set<AppTab>([
  "home",
  "interview",
  "jobs",
  "dashboard",
  "study",
  "profile",
  "resume",
  "calibrate",
  "rag",
  "admin"
]);

export interface ParsedAppRoute {
  tab: AppTab;
  interviewId?: string;
  authMode?: "reset";
  resetToken?: string;
  verifiedEmail?: string;
}

export function parseAppRoute(pathname: string, search: string): ParsedAppRoute {
  const cleanPath = (pathname || "/").replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search || "");

  if (cleanPath === "/reset-password") {
    return {
      tab: "home",
      authMode: "reset",
      resetToken: params.get("token") || ""
    };
  }

  const verifiedEmail =
    params.get("verified") === "true" ? params.get("email") || "" : undefined;

  if (cleanPath.startsWith("/interviews/")) {
    const id = decodeURIComponent(cleanPath.slice("/interviews/".length)).trim();
    if (id) {
      return { tab: "interview", interviewId: id, verifiedEmail };
    }
  }

  const segment = cleanPath.slice(1) as AppTab;
  if (VALID_TABS.has(segment)) {
    return { tab: segment, verifiedEmail };
  }

  return { tab: "home", verifiedEmail };
}

export function routeToPath(tab: AppTab, interviewId?: string): string {
  if (tab === "interview" && interviewId) {
    return `/interviews/${encodeURIComponent(interviewId)}`;
  }
  if (tab === "home") {
    return "/";
  }
  return `/${tab}`;
}
