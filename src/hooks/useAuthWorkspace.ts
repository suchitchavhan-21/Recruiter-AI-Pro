import { useState, useCallback, useEffect, useRef } from "react";
import { apiFetch, broadcastAuthEvent, type AuthSyncMessage } from "../lib/api";
import {
  FeedbackReport,
  InterviewSession,
  JobApplication,
  QAHistory,
  SavedSTARStory,
  UserProfile,
  isClientAdminRole
} from "../types";

export const DEFAULT_CANDIDATE_AVATAR = "/assets/avatar-candidate.svg";

export function mapBackendInterview(rec: any): InterviewSession {
  const created = rec.createdAt || new Date().toISOString();
  return {
    id: rec.id,
    timestamp: created,
    company: rec.company || "Target Company",
    role: rec.role || "Software Engineer",
    persona: rec.persona || "mentor",
    analysis: {
      difficulty: rec.difficulty || "Senior",
      skills: [],
      companyTrends: "",
      questions: Array.isArray(rec.questions) ? rec.questions : []
    },
    answers: Array.isArray(rec.answers) ? rec.answers : [],
    evaluation: rec.evaluation || {
      overallRating: "No Hire",
      overallFeedback: "",
      strengths: [],
      improvements: [],
      questionBreakdown: []
    },
    score: typeof rec.score === "number" ? rec.score : 0,
    interviewerCount: rec.interviewerCount || 1
  };
}

export function mapBackendStory(rec: any): SavedSTARStory {
  const created = rec.createdAt || new Date().toISOString();
  return {
    id: rec.id,
    timestamp: created,
    role: rec.role || rec.title || "STAR Story",
    company: rec.company || "Self Drafted Story",
    situation: rec.situation || "",
    task: rec.task || "",
    action: rec.action || "",
    result: rec.result || "",
    expertStory: rec.expertStory || "",
    title: rec.title,
    createdAt: rec.createdAt
  };
}

export function mapBackendApplication(rec: any): JobApplication {
  const companyName = rec.company || "Company";
  return {
    id: rec.id,
    timestamp: rec.appliedAt || rec.createdAt || new Date().toISOString(),
    companyId: companyName.toLowerCase().replace(/[^a-z0-9]+/g, ""),
    companyName,
    roleTitle: rec.role || "Software Engineer",
    roleCategory: rec.roleCategory || "Engineering",
    applicantName: rec.applicantName || "Candidate",
    applicantEmail: rec.applicantEmail || "",
    coverLetter: rec.coverLetter || "",
    status: rec.status || "Submitted",
    appliedSlot: "SQLite Tracked Application",
    screeningFeedback: rec.notes || "",
    matchScore: typeof rec.matchScore === "number" ? rec.matchScore : 0
  };
}

export interface ReplayMeta {
  company?: string;
  role?: string;
  persona?: string;
  interviewerCount?: number;
  timestamp?: string;
}

interface UseAuthWorkspaceOptions {
  showNotification: (message: string, type: "success" | "error" | "info") => void;
  navigateToDashboard: () => void;
  navigateHome: () => void;
  onHydrateReplay: (session: InterviewSession) => void;
  onClearReplay: () => void;
  deepLinkedInterviewId: string | null;
}

/**
 * Manages authenticated candidate identity and persisted SQLite workspace records
 * (interview sessions, STAR stories, and manual job application logs).
 */
export function useAuthWorkspace({
  showNotification,
  navigateToDashboard,
  navigateHome,
  onHydrateReplay,
  onClearReplay,
  deepLinkedInterviewId
}: UseAuthWorkspaceOptions) {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [sessionsHistory, setSessionsHistory] = useState<InterviewSession[]>([]);
  const [savedStarStories, setSavedStarStories] = useState<SavedSTARStory[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const currentUserRef = useRef<UserProfile | null>(null);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);

  const loadWorkspaceData = useCallback(
    async (targetInterviewId?: string | null) => {
      try {
        const [intRes, storyRes, appsRes] = await Promise.all([
          apiFetch("/api/interviews"),
          apiFetch("/api/star-stories"),
          apiFetch("/api/applications")
        ]);

        let mappedSessions: InterviewSession[] = [];
        if (intRes.ok) {
          const intData = await intRes.json();
          if (Array.isArray(intData.interviews)) {
            mappedSessions = intData.interviews.map(mapBackendInterview);
            setSessionsHistory(mappedSessions);
          }
        }

        if (storyRes.ok) {
          const storyData = await storyRes.json();
          if (Array.isArray(storyData.stories)) {
            setSavedStarStories(storyData.stories.map(mapBackendStory));
          }
        }

        if (appsRes.ok) {
          const appsData = await appsRes.json();
          if (Array.isArray(appsData.applications)) {
            setApplications(appsData.applications.map(mapBackendApplication));
          }
        }

        if (targetInterviewId) {
          const matched = mappedSessions.find((s) => s.id === targetInterviewId);
          if (matched) {
            onHydrateReplay(matched);
          } else {
            const singleRes = await apiFetch(`/api/interviews/${encodeURIComponent(targetInterviewId)}`);
            if (singleRes.ok) {
              const singleData = await singleRes.json();
              if (singleData?.interview) {
                onHydrateReplay(mapBackendInterview(singleData.interview));
              }
            }
          }
        }
      } catch (err) {
        console.error("Failed loading workspace data from SQLite:", err);
      }
    },
    [onHydrateReplay]
  );

  const checkActiveAuthSession = useCallback(
    async (targetInterviewId?: string | null) => {
      try {
        const res = await apiFetch("/api/profile");
        if (res.ok) {
          const data = await res.json();
          const userObj = data.user || data;
          if (userObj && (userObj.id || userObj.email || userObj.fullName || userObj.name)) {
            const isAdmin = Boolean(userObj.isAdmin || isClientAdminRole(userObj.role));
            const mappedUser: UserProfile = {
              id: userObj.id,
              name: userObj.fullName || userObj.name || "Candidate",
              fullName: userObj.fullName || userObj.name,
              email: userObj.email || "",
              roleTitle: userObj.roleTitle || (isAdmin ? "Administrator" : "Candidate Engineer"),
              joinedAt: userObj.createdAt || userObj.joinedAt || new Date().toISOString(),
              avatarEmoji: isAdmin ? "🛡️" : "🦊",
              role: userObj.role || "candidate",
              isAdmin,
              permissions: Array.isArray(userObj.permissions) ? userObj.permissions : [],
              mfaEnabled: Boolean(userObj.mfaEnabled),
              profilePhoto: userObj.profilePhoto || DEFAULT_CANDIDATE_AVATAR,
              phoneNumber: userObj.phoneNumber || ""
            };
            setCurrentUser(mappedUser);
            await loadWorkspaceData(targetInterviewId);
            return;
          }
        }
        setCurrentUser(null);
      } catch (err) {
        console.error("Auth session check failed:", err);
        setCurrentUser(null);
      }
    },
    [loadWorkspaceData]
  );

  const handleUpdateCurrentUser = (updated: any) => {
    const userObj = updated.user || updated;
    setCurrentUser((prev: any) => ({
      ...prev,
      ...userObj,
      name: userObj.fullName || userObj.name || prev?.name || "Candidate",
      fullName: userObj.fullName || userObj.name || prev?.fullName || "Candidate",
      phoneNumber: typeof userObj.phoneNumber !== "undefined" ? userObj.phoneNumber : prev?.phoneNumber,
      profilePhoto: userObj.profilePhoto || prev?.profilePhoto || DEFAULT_CANDIDATE_AVATAR
    }));
  };

  const resetWorkspaceClientState = useCallback(() => {
    setCurrentUser(null);
    setSessionsHistory([]);
    setSavedStarStories([]);
    setApplications([]);
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && (key === "recruiter_session_scratchpad" || key.startsWith("recruiter_session_scratchpad_"))) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage cleanup errors in restricted browser contexts
    }
    onClearReplay();
    navigateHome();
  }, [navigateHome, onClearReplay]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSessionInvalidated = () => {
      if (!currentUserRef.current) return;
      resetWorkspaceClientState();
      showNotification("Your session expired or was signed out. Please sign in again.", "info");
    };

    const handleSyncPayload = (payload: AuthSyncMessage | null | undefined) => {
      if (!payload || !payload.type) return;
      if (payload.type === "logout" || payload.type === "session_expired") {
        if (currentUserRef.current) {
          resetWorkspaceClientState();
          showNotification("Signed out from another browser tab.", "info");
        }
        return;
      }
      if (payload.type === "login" && payload.userId) {
        if (!currentUserRef.current || currentUserRef.current.id !== payload.userId) {
          void checkActiveAuthSession(deepLinkedInterviewId);
        }
      }
    };

    const onStorageSync = (event: StorageEvent) => {
      if (event.key === "recruiter_auth_sync" && event.newValue) {
        try {
          handleSyncPayload(JSON.parse(event.newValue) as AuthSyncMessage);
        } catch {
          // Ignore malformed sync payload
        }
      }
    };

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("recruiter_auth_channel");
        channel.onmessage = (e) => handleSyncPayload(e.data as AuthSyncMessage);
      }
    } catch {
      channel = null;
    }

    window.addEventListener("recruiter:session-invalidated", handleSessionInvalidated);
    window.addEventListener("storage", onStorageSync);
    return () => {
      window.removeEventListener("recruiter:session-invalidated", handleSessionInvalidated);
      window.removeEventListener("storage", onStorageSync);
      channel?.close();
    };
  }, [checkActiveAuthSession, deepLinkedInterviewId, resetWorkspaceClientState, showNotification]);

  const handleLogout = async () => {
    try {
      await apiFetch("/api/logout", { method: "POST" });
    } catch (err) {
      console.error("Logout failed:", err);
    } finally {
      broadcastAuthEvent("logout");
      resetWorkspaceClientState();
      showNotification("Session logged out successfully.", "success");
    }
  };

  const handleAccountDeleted = () => {
    broadcastAuthEvent("logout");
    resetWorkspaceClientState();
    showNotification("Your account and workspace data were permanently deleted.", "success");
  };

  const handleDeleteSession = async (id: string) => {
    try {
      const res = await apiFetch(`/api/interviews/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete interview session.");
      }
      setSessionsHistory((prev) => prev.filter((s) => s.id !== id));
      if (deepLinkedInterviewId === id) {
        onClearReplay();
        navigateToDashboard();
      }
      showNotification("Previous mock session deleted.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to delete mock session.", "error");
    }
  };

  const handleClearAllSessions = async () => {
    try {
      const res = await apiFetch("/api/interviews", { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to clear interview history.");
      }
      setSessionsHistory([]);
      onClearReplay();
      showNotification("All previous mock sessions cleared.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to clear interview history.", "error");
    }
  };

  const handleSaveStarStory = async (story: SavedSTARStory): Promise<boolean> => {
    try {
      const res = await apiFetch("/api/star-stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: story.role,
          company: story.company || "Self Drafted Story",
          situation: story.situation,
          task: story.task || "",
          action: story.action || "",
          result: story.result || "",
          expertStory: story.expertStory || "",
          title: story.title || story.role
        })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || "Failed to save STAR story.");
      }
      const data = await res.json();
      const persisted = data?.story ? mapBackendStory(data.story) : story;
      setSavedStarStories((prev) => [persisted, ...prev]);
      return true;
    } catch (err: any) {
      showNotification(err?.message || "Failed to save STAR story.", "error");
      return false;
    }
  };

  const handleDeleteStarStory = async (id: string) => {
    try {
      const res = await apiFetch(`/api/star-stories/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete STAR story.");
      }
      setSavedStarStories((prev) => prev.filter((s) => s.id !== id));
      showNotification("STAR story removed.", "success");
    } catch (err: any) {
      showNotification(err?.message || "Failed to delete STAR story.", "error");
    }
  };

  const handleApplicationPersisted = (newApp: JobApplication) => {
    setApplications((prev) => [newApp, ...prev]);
  };

  const handleApplicationStatusChange = (id: string, status: JobApplication["status"]) => {
    setApplications((prev) => prev.map((app) => (app.id === id ? { ...app, status } : app)));
  };

  const handleApplicationDeleted = (id: string) => {
    setApplications((prev) => prev.filter((app) => app.id !== id));
    showNotification("Tracked application removed.", "success");
  };

  return {
    currentUser,
    setCurrentUser,
    sessionsHistory,
    setSessionsHistory,
    savedStarStories,
    applications,
    checkActiveAuthSession,
    handleUpdateCurrentUser,
    handleLogout,
    handleAccountDeleted,
    handleDeleteSession,
    handleClearAllSessions,
    handleSaveStarStory,
    handleDeleteStarStory,
    handleApplicationPersisted,
    handleApplicationStatusChange,
    handleApplicationDeleted
  };
}
