import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch } from "../lib/api";
import { UserProfile, UserRole } from "../types";
import {
  hasAdminPermission,
  ReasonModal,
  ReasonPromptState,
  SectionFetchState,
  StepUpModal
} from "./admin/AdminShared";
import {
  AdminNeuralSidebar,
  AdminNeuralTopbar,
  AdminSectionId,
  AlertSummaryItem,
  buildAdminNavItems
} from "./admin/AdminSidebarTopbar";
import {
  AdminOverviewSection,
  AdminOverviewData,
  PlatformHealthSummary,
  SecurityHighlights,
  WorkspaceActivityItem
} from "./admin/AdminOverviewSection";
import { AdminUserDetailUI, AdminUsersSection, AdminUserRow } from "./admin/AdminUsersSection";
import {
  AdminManagersSection,
  AdminRolesSection,
  RoleRecordUI,
  PermissionMetaUI,
  PermissionMatrixEntryUI,
  InvitationRowUI
} from "./admin/AdminRolesSection";
import {
  AdminSecuritySection,
  AdminSessionRowUI,
  SecurityPolicyUI,
  SecurityPostureUI
} from "./admin/AdminSecuritySection";
import { AdminAuditLogsSection, AdminAuditLogRowUI } from "./admin/AdminAuditLogsSection";
import {
  AdminAiSection,
  AdminRagSection,
  AiUsageDataUI,
  RagAdminDataUI,
  RagRetrievalTestResultUI
} from "./admin/AdminAiRagSection";
import {
  AdminInterviewsSection,
  AdminResumesSection,
  AdminSystemMonitoringSection,
  AdminPlatformSettingsSection,
  AdminInterviewMetaUI,
  AdminResumeMetaUI,
  InterviewsSummaryUI,
  ResumesSummaryUI,
  SystemHealthUI
} from "./admin/AdminCandidatesSystemSection";
import { AdminAccountMfaSection, MyAdminSecurityUI } from "./admin/AdminAccountMfaSection";
import { NeuralPathwayCanvas } from "./neural/NeuralPathwayCanvas";
import { NeuralSectionTransition } from "./neural/NeuralPrimitives";

interface AdminPanelProps {
  currentUser: UserProfile;
  onNavigateHome?: () => void;
  onLogout?: () => void;
}

class AdminHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const USERS_PAGE_SIZE = 25;
const AUDIT_PAGE_SIZE = 50;
const SESSIONS_PAGE_SIZE = 25;
const INTERVIEWS_PAGE_SIZE = 25;
const RESUMES_PAGE_SIZE = 25;
const RAG_PAGE_SIZE = 25;

async function readJsonOrThrow(res: Response, fallbackMessage: string): Promise<any> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new AdminHttpError(json?.error?.message || fallbackMessage, res.status);
  }
  return json;
}

function classifyFetchError(err: unknown): { message: string; errorKind: "forbidden" | "network" | "api" } {
  if (err instanceof AdminHttpError) {
    return {
      message: err.message,
      errorKind: err.status === 403 ? "forbidden" : "api"
    };
  }
  const msg = err instanceof Error ? err.message : "Unable to contact administrative backend.";
  const isNetwork = err instanceof TypeError || /network|failed to fetch|load failed|abort/i.test(msg);
  return {
    message: msg,
    errorKind: isNetwork ? "network" : "api"
  };
}

export default function AdminPanel({ currentUser, onNavigateHome, onLogout }: AdminPanelProps) {
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [sectionStates, setSectionStates] = useState<Partial<Record<AdminSectionId, SectionFetchState>>>({});
  const loadedSectionsRef = useRef<Set<AdminSectionId>>(new Set());

  // Step-up state
  const [stepUpToken, setStepUpToken] = useState("");
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpSubmitting, setStepUpSubmitting] = useState(false);
  const [stepUpError, setStepUpError] = useState("");
  const [pendingRetry, setPendingRetry] = useState<((token: string) => Promise<void>) | null>(null);

  // Reason dialog state
  const [reasonPrompt, setReasonPrompt] = useState<ReasonPromptState | null>(null);
  const [reasonSubmitting, setReasonSubmitting] = useState(false);

  // Overview
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [securityHighlights, setSecurityHighlights] = useState<SecurityHighlights | null>(null);
  const [platformHealth, setPlatformHealth] = useState<PlatformHealthSummary | null>(null);
  const [activities, setActivities] = useState<WorkspaceActivityItem[]>([]);

  // Users
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [piiUnmasked, setPiiUnmasked] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [userLastActiveFilter, setUserLastActiveFilter] = useState("");
  const [userSortBy, setUserSortBy] = useState("createdAt:desc");
  const [userDetail, setUserDetail] = useState<AdminUserDetailUI | null>(null);
  const [userDetailLoading, setUserDetailLoading] = useState(false);

  // Administrators & RBAC
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRowUI[]>([]);
  const [roles, setRoles] = useState<RoleRecordUI[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionMetaUI[]>([]);
  const [permissionMatrix, setPermissionMatrix] = useState<PermissionMatrixEntryUI[]>([]);

  // Security & Sessions
  const [sessions, setSessions] = useState<AdminSessionRowUI[]>([]);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionFilter, setSessionFilter] = useState("");
  const [sessionActiveOnly, setSessionActiveOnly] = useState(false);
  const [posture, setPosture] = useState<SecurityPostureUI | null>(null);
  const [securityPolicy, setSecurityPolicy] = useState<SecurityPolicyUI | null>(null);

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRowUI[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditResultFilter, setAuditResultFilter] = useState("");
  const [auditActionFilter, setAuditActionFilter] = useState("");

  // AI & RAG
  const [aiData, setAiData] = useState<AiUsageDataUI | null>(null);
  const [aiDays, setAiDays] = useState(7);
  const [ragData, setRagData] = useState<RagAdminDataUI | null>(null);
  const [ragPage, setRagPage] = useState(1);
  const [retrievalResult, setRetrievalResult] = useState<RagRetrievalTestResultUI | null>(null);
  const [retrievalLoading, setRetrievalLoading] = useState(false);

  // Interviews & Resumes
  const [interviews, setInterviews] = useState<AdminInterviewMetaUI[]>([]);
  const [interviewsTotal, setInterviewsTotal] = useState(0);
  const [interviewsSummary, setInterviewsSummary] = useState<InterviewsSummaryUI | null>(null);
  const [interviewsPage, setInterviewsPage] = useState(1);
  const [interviewsSearch, setInterviewsSearch] = useState("");
  const [interviewsStateFilter, setInterviewsStateFilter] = useState("");

  const [resumes, setResumes] = useState<AdminResumeMetaUI[]>([]);
  const [resumesTotal, setResumesTotal] = useState(0);
  const [resumesSummary, setResumesSummary] = useState<ResumesSummaryUI | null>(null);
  const [resumesPage, setResumesPage] = useState(1);
  const [resumesSearch, setResumesSearch] = useState("");
  const [resumesFormatFilter, setResumesFormatFilter] = useState("");

  const [inspectedContent, setInspectedContent] = useState<{
    type: "interview" | "resume";
    title: string;
    payload: any;
  } | null>(null);

  // System & Platform
  const [systemHealth, setSystemHealth] = useState<SystemHealthUI | null>(null);
  const [platformSettings, setPlatformSettings] = useState<{
    maintenance_mode: boolean;
    allow_registration: boolean;
  } | null>(null);
  const [mySecurity, setMySecurity] = useState<MyAdminSecurityUI | null>(null);

  const navItems = useMemo(
    () => buildAdminNavItems((perm) => hasAdminPermission(currentUser, perm)),
    [currentUser]
  );

  useEffect(() => {
    if (!navItems.some((item) => item.id === activeSection) && navItems.length > 0) {
      setActiveSection(navItems[0].id);
    }
  }, [navItems, activeSection]);

  const activeNavItem = navItems.find((item) => item.id === activeSection) || navItems[0];

  const handleSelectSection = useCallback((next: AdminSectionId) => {
    setActiveSection(next);
    setInspectedContent(null);
    setUserDetail(null);
    setError("");
  }, []);

  const handleGlobalSearch = (val: string) => {
    setGlobalSearch(val);
    setUserSearch(val);
    setUsersPage(1);
    setAuditSearch(val);
    setAuditPage(1);
  };

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}, overrideStepUp?: string): Promise<Response> => {
      const headers = new Headers(init.headers || {});
      const token = overrideStepUp || stepUpToken;
      if (token && !headers.has("X-Admin-Step-Up")) {
        headers.set("X-Admin-Step-Up", token);
      }
      return apiFetch(url, { ...init, headers });
    },
    [stepUpToken]
  );

  const executeWithStepUp = useCallback(
    async (
      actionFn: (overrideToken?: string) => Promise<Response>,
      onSuccess: (data: any) => Promise<void> | void
    ) => {
      setError("");
      setNotice("");
      const res = await actionFn();
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 && data?.error?.code === "STEP_UP_REQUIRED") {
        setStepUpError("");
        setPendingRetry(() => async (freshToken: string) => {
          const retryRes = await actionFn(freshToken);
          const retryData = await retryRes.json().catch(() => ({}));
          if (!retryRes.ok) {
            throw new Error(retryData?.error?.message || "Administrative action failed.");
          }
          await onSuccess(retryData);
        });
        setStepUpOpen(true);
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error?.message || "Administrative request failed.");
      }
      await onSuccess(data);
    },
    []
  );

  const runSectionFetch = useCallback(
    async (sectionId: AdminSectionId, fetcher: () => Promise<void>) => {
      setSectionStates((prev) => ({
        ...prev,
        [sectionId]: {
          loading: true,
          error: "",
          errorKind: null,
          loaded: prev[sectionId]?.loaded ?? false
        }
      }));
      try {
        await fetcher();
        loadedSectionsRef.current.add(sectionId);
        setSectionStates((prev) => ({
          ...prev,
          [sectionId]: {
            loading: false,
            error: "",
            errorKind: null,
            loaded: true
          }
        }));
      } catch (err) {
        const classified = classifyFetchError(err);
        setSectionStates((prev) => ({
          ...prev,
          [sectionId]: {
            loading: false,
            error: classified.message,
            errorKind: classified.errorKind,
            loaded: prev[sectionId]?.loaded ?? false
          }
        }));
      }
    },
    []
  );

  const loadMySecurity = useCallback(
    () =>
      runSectionFetch("my_security", async () => {
        const res = await adminFetch("/api/admin/me/security");
        const json = await readJsonOrThrow(res, "Failed to load administrator security profile.");
        setMySecurity(json.security || null);
      }),
    [adminFetch, runSectionFetch]
  );

  const loadOverviewSection = useCallback(
    () =>
      runSectionFetch("overview", async () => {
        if (!hasAdminPermission(currentUser, "overview:read")) return;
        const [ovRes, actRes] = await Promise.all([
          adminFetch("/api/admin/overview"),
          adminFetch("/api/admin/activities?limit=30&offset=0")
        ]);
        const ovJson = await readJsonOrThrow(ovRes, "Failed to load platform overview.");
        setOverview(ovJson.overview || ovJson.stats || null);
        setSecurityHighlights(ovJson.securityHighlights || null);
        setPlatformHealth(ovJson.platformHealth || null);

        if (actRes.ok) {
          const actJson = await actRes.json().catch(() => ({}));
          setActivities(Array.isArray(actJson.activities) ? actJson.activities : []);
        }
      }),
    [adminFetch, currentUser, runSectionFetch]
  );

  const loadUsersSection = useCallback(
    () =>
      runSectionFetch("users", async () => {
        if (!hasAdminPermission(currentUser, "users:read")) return;
        const [sortField, sortDirection] = userSortBy.includes(":") ? userSortBy.split(":") : [userSortBy, "desc"];
        const params = new URLSearchParams({
          limit: String(USERS_PAGE_SIZE),
          offset: String((usersPage - 1) * USERS_PAGE_SIZE),
          sortBy: sortField || "createdAt",
          sortDir: sortDirection === "asc" ? "asc" : "desc"
        });
        if (userSearch) params.set("search", userSearch);
        if (userRoleFilter) params.set("role", userRoleFilter);
        if (userStatusFilter) params.set("status", userStatusFilter);
        if (userLastActiveFilter) params.set("lastActiveDays", userLastActiveFilter);

        const res = await adminFetch(`/api/admin/users?${params.toString()}`);
        const json = await readJsonOrThrow(res, "Failed to load user directory.");
        setUsers(Array.isArray(json.users) ? json.users : []);
        setUsersTotal(typeof json.total === "number" ? json.total : 0);
        setPiiUnmasked(Boolean(json.piiUnmasked));
      }),
    [
      adminFetch,
      currentUser,
      runSectionFetch,
      usersPage,
      userSearch,
      userRoleFilter,
      userStatusFilter,
      userLastActiveFilter,
      userSortBy
    ]
  );

  const loadAdminsSection = useCallback(
    () =>
      runSectionFetch("admins", async () => {
        const tasks: Array<Promise<void>> = [];
        if (hasAdminPermission(currentUser, "users:read")) {
          tasks.push(
            adminFetch("/api/admin/users?adminsOnly=true&limit=100&offset=0").then(async (res) => {
              const json = await readJsonOrThrow(res, "Failed to load administrator roster.");
              setAdminUsers(Array.isArray(json.users) ? json.users : []);
            })
          );
        }
        if (hasAdminPermission(currentUser, "admin:invite")) {
          tasks.push(
            adminFetch("/api/admin/invitations").then(async (res) => {
              const json = await readJsonOrThrow(res, "Failed to load administrator invitations.");
              setInvitations(Array.isArray(json.invitations) ? json.invitations : []);
            })
          );
        }
        await Promise.all(tasks);
      }),
    [adminFetch, currentUser, runSectionFetch]
  );

  const loadRolesSection = useCallback(
    () =>
      runSectionFetch("roles", async () => {
        if (!hasAdminPermission(currentUser, "roles:read")) return;
        const res = await adminFetch("/api/admin/roles");
        const json = await readJsonOrThrow(res, "Failed to load RBAC role matrix.");
        setRoles(Array.isArray(json.roles) ? json.roles : []);
        setPermissionCatalog(Array.isArray(json.permissionCatalog) ? json.permissionCatalog : []);
        setPermissionMatrix(Array.isArray(json.permissionMatrix) ? json.permissionMatrix : []);
      }),
    [adminFetch, currentUser, runSectionFetch]
  );

  const loadSecuritySection = useCallback(
    () =>
      runSectionFetch("security", async () => {
        const tasks: Array<Promise<void>> = [];
        if (hasAdminPermission(currentUser, "security:read")) {
          tasks.push(
            adminFetch("/api/admin/security").then(async (res) => {
              const json = await readJsonOrThrow(res, "Failed to load security posture.");
              setPosture(json.posture || null);
              setSecurityPolicy(json.policy || null);
            })
          );
        }
        if (hasAdminPermission(currentUser, "sessions:read")) {
          const params = new URLSearchParams({
            limit: String(SESSIONS_PAGE_SIZE),
            offset: String((sessionsPage - 1) * SESSIONS_PAGE_SIZE)
          });
          if (sessionFilter) params.set("search", sessionFilter);
          if (sessionActiveOnly) params.set("activeOnly", "true");
          tasks.push(
            adminFetch(`/api/admin/sessions?${params.toString()}`).then(async (res) => {
              const json = await readJsonOrThrow(res, "Failed to load active sessions.");
              setSessions(Array.isArray(json.sessions) ? json.sessions : []);
              setSessionsTotal(typeof json.total === "number" ? json.total : 0);
            })
          );
        }
        await Promise.all(tasks);
      }),
    [adminFetch, currentUser, runSectionFetch, sessionsPage, sessionFilter, sessionActiveOnly]
  );

  const loadAuditSection = useCallback(
    () =>
      runSectionFetch("audit", async () => {
        if (!hasAdminPermission(currentUser, "audit:read")) return;
        const params = new URLSearchParams({
          limit: String(AUDIT_PAGE_SIZE),
          offset: String((auditPage - 1) * AUDIT_PAGE_SIZE)
        });
        if (auditSearch) params.set("search", auditSearch);
        if (auditResultFilter) params.set("result", auditResultFilter);
        if (auditActionFilter) params.set("action", auditActionFilter);
        const res = await adminFetch(`/api/admin/audit-logs?${params.toString()}`);
        const json = await readJsonOrThrow(res, "Failed to load audit log stream.");
        setAuditLogs(Array.isArray(json.logs) ? json.logs : []);
        setAuditTotal(typeof json.total === "number" ? json.total : 0);
      }),
    [adminFetch, currentUser, runSectionFetch, auditPage, auditSearch, auditResultFilter, auditActionFilter]
  );

  const loadAiSection = useCallback(
    () =>
      runSectionFetch("ai", async () => {
        if (!hasAdminPermission(currentUser, "ai:read")) return;
        const res = await adminFetch(`/api/admin/ai-usage?days=${aiDays}`);
        const json = await readJsonOrThrow(res, "Failed to load AI usage and configuration.");
        setAiData({
          geminiConfigured: Boolean(json.geminiConfigured),
          allowedModels: Array.isArray(json.allowedModels) ? json.allowedModels : undefined,
          config: json.config,
          summary: json.summary
        });
      }),
    [adminFetch, aiDays, currentUser, runSectionFetch]
  );

  const loadRagSection = useCallback(
    () =>
      runSectionFetch("rag", async () => {
        if (!hasAdminPermission(currentUser, "rag:read")) return;
        const params = new URLSearchParams({
          limit: String(RAG_PAGE_SIZE),
          offset: String((ragPage - 1) * RAG_PAGE_SIZE)
        });
        const res = await adminFetch(`/api/admin/rag?${params.toString()}`);
        const json = await readJsonOrThrow(res, "Failed to load RAG corpus and vector status.");
        setRagData({
          pythonService: json.pythonService,
          retrievalMode: json.retrievalMode,
          duplicateTitles: Array.isArray(json.duplicateTitles) ? json.duplicateTitles : undefined,
          corpus: json.corpus
        });
      }),
    [adminFetch, currentUser, ragPage, runSectionFetch]
  );

  const loadInterviewsSection = useCallback(
    () =>
      runSectionFetch("interviews", async () => {
        if (!hasAdminPermission(currentUser, "candidates:metadata_read")) return;
        const params = new URLSearchParams({
          limit: String(INTERVIEWS_PAGE_SIZE),
          offset: String((interviewsPage - 1) * INTERVIEWS_PAGE_SIZE)
        });
        if (interviewsSearch) params.set("search", interviewsSearch);
        if (interviewsStateFilter) params.set("state", interviewsStateFilter);
        const res = await adminFetch(`/api/admin/interviews?${params.toString()}`);
        const json = await readJsonOrThrow(res, "Failed to load interview telemetry.");
        setInterviews(Array.isArray(json.interviews) ? json.interviews : []);
        setInterviewsTotal(typeof json.total === "number" ? json.total : 0);
        setInterviewsSummary(json.summary || null);
      }),
    [adminFetch, currentUser, interviewsPage, interviewsSearch, interviewsStateFilter, runSectionFetch]
  );

  const loadResumesSection = useCallback(
    () =>
      runSectionFetch("resumes", async () => {
        if (!hasAdminPermission(currentUser, "candidates:metadata_read")) return;
        const params = new URLSearchParams({
          limit: String(RESUMES_PAGE_SIZE),
          offset: String((resumesPage - 1) * RESUMES_PAGE_SIZE)
        });
        if (resumesSearch) params.set("search", resumesSearch);
        if (resumesFormatFilter) params.set("format", resumesFormatFilter);
        const res = await adminFetch(`/api/admin/resumes?${params.toString()}`);
        const json = await readJsonOrThrow(res, "Failed to load resume telemetry.");
        setResumes(Array.isArray(json.resumes) ? json.resumes : []);
        setResumesTotal(typeof json.total === "number" ? json.total : 0);
        setResumesSummary(json.summary || null);
      }),
    [adminFetch, currentUser, resumesFormatFilter, resumesPage, resumesSearch, runSectionFetch]
  );

  const loadSystemSection = useCallback(
    () =>
      runSectionFetch("system", async () => {
        if (!hasAdminPermission(currentUser, "system:health_read")) return;
        const res = await adminFetch("/api/admin/system-health");
        const json = await readJsonOrThrow(res, "Failed to load system runtime health.");
        setSystemHealth(json.health || null);
      }),
    [adminFetch, currentUser, runSectionFetch]
  );

  const loadSettingsSection = useCallback(
    () =>
      runSectionFetch("settings", async () => {
        if (!hasAdminPermission(currentUser, "platform:configure")) return;
        const res = await adminFetch("/api/admin/settings");
        const json = await readJsonOrThrow(res, "Failed to load platform settings.");
        setPlatformSettings(json.settings || null);
      }),
    [adminFetch, currentUser, runSectionFetch]
  );

  const loadSectionById = useCallback(
    async (sectionId: AdminSectionId) => {
      switch (sectionId) {
        case "overview":
          return loadOverviewSection();
        case "users":
          return loadUsersSection();
        case "admins":
          return loadAdminsSection();
        case "roles":
          return loadRolesSection();
        case "security":
          return loadSecuritySection();
        case "audit":
          return loadAuditSection();
        case "ai":
          return loadAiSection();
        case "rag":
          return loadRagSection();
        case "interviews":
          return loadInterviewsSection();
        case "resumes":
          return loadResumesSection();
        case "system":
          return loadSystemSection();
        case "settings":
          return loadSettingsSection();
        case "my_security":
          return loadMySecurity();
      }
    },
    [
      loadOverviewSection,
      loadUsersSection,
      loadAdminsSection,
      loadRolesSection,
      loadSecuritySection,
      loadAuditSection,
      loadAiSection,
      loadRagSection,
      loadInterviewsSection,
      loadResumesSection,
      loadSystemSection,
      loadSettingsSection,
      loadMySecurity
    ]
  );

  // Initial security profile load (once on mount)
  useEffect(() => {
    void loadMySecurity();
  }, [loadMySecurity]);

  // Auto-load whichever section is active (and whenever activeSection's loaders change due to filters/page)
  useEffect(() => {
    const needsDebounce =
      (activeSection === "users" && Boolean(userSearch)) ||
      (activeSection === "audit" && Boolean(auditSearch)) ||
      (activeSection === "security" && Boolean(sessionFilter)) ||
      (activeSection === "interviews" && Boolean(interviewsSearch)) ||
      (activeSection === "resumes" && Boolean(resumesSearch));

    if (!needsDebounce) {
      void loadSectionById(activeSection);
      return;
    }
    const timer = window.setTimeout(() => {
      void loadSectionById(activeSection);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [activeSection, loadSectionById, userSearch, auditSearch, sessionFilter, interviewsSearch, resumesSearch]);

  const refreshActiveConsole = useCallback(async () => {
    const tasks: Array<Promise<void>> = [loadSectionById(activeSection)];
    if (activeSection !== "my_security") {
      tasks.push(loadMySecurity());
    }
    if (activeSection !== "overview" && loadedSectionsRef.current.has("overview")) {
      tasks.push(loadOverviewSection());
    }
    await Promise.all(tasks);
  }, [activeSection, loadMySecurity, loadOverviewSection, loadSectionById]);

  const handleStepUpSubmit = async (password: string, mfaCode?: string) => {
    setStepUpSubmitting(true);
    setStepUpError("");
    let issuedToken = "";
    try {
      const res = await apiFetch("/api/admin/me/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, ...(mfaCode ? { mfaCode } : {}) })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.stepUpToken) {
        throw new Error(data?.error?.message || "Re-authentication failed.");
      }
      issuedToken = data.stepUpToken;
      setStepUpToken(issuedToken);
      setStepUpOpen(false);
    } catch (err: any) {
      setStepUpError(err?.message || "Step-up verification failed.");
      setStepUpSubmitting(false);
      return;
    }

    if (pendingRetry) {
      const fn = pendingRetry;
      setPendingRetry(null);
      try {
        await fn(issuedToken);
      } catch (retryErr: any) {
        setError(retryErr?.message || "Administrative action failed after step-up.");
      }
    } else {
      setNotice("Identity confirmed for elevated operations (valid 10 minutes).");
    }
    setStepUpSubmitting(false);
  };

  const alerts = useMemo<AlertSummaryItem[]>(() => {
    const list: AlertSummaryItem[] = [];
    if (securityHighlights?.tokenReuseAlerts7d) {
      list.push({
        id: "reuse",
        label: `${securityHighlights.tokenReuseAlerts7d} Refresh Token Reuse Alert(s)`,
        detail: "Session family revocations occurred in the last 7 days.",
        severity: "critical"
      });
    }
    if (securityHighlights?.deniedAuthz24h) {
      list.push({
        id: "denied",
        label: `${securityHighlights.deniedAuthz24h} Denied Authz Attempt(s)`,
        detail: "RBAC denied unauthorized route requests in the last 24h.",
        severity: "warning"
      });
    }
    if (mySecurity && !mySecurity.mfaEnabled) {
      list.push({
        id: "mfa",
        label: "Admin MFA Not Enrolled",
        detail: "Enable TOTP verification under My MFA & Step-Up.",
        severity: "info"
      });
    }
    return list;
  }, [securityHighlights, mySecurity]);

  const activeState = sectionStates[activeSection];
  const systemHealthy =
    !error &&
    activeState?.errorKind !== "network" &&
    (systemHealth ? systemHealth.databaseOk !== false : true) &&
    (platformHealth ? platformHealth.databaseOk !== false : true) &&
    (securityHighlights?.tokenReuseAlerts7d ?? 0) === 0;

  return (
    <div className="neural-admin-shell neural-ambient-canvas flex w-full overflow-x-hidden relative">
      <NeuralPathwayCanvas intensity="minimal" className="fixed inset-0 z-0 opacity-65" />
      <AdminNeuralSidebar
        items={navItems}
        activeId={activeSection}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onSelect={handleSelectSection}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileNavOpen(false)}
        onNavigateStudio={onNavigateHome}
      />

      <div className="flex-1 flex flex-col min-w-0 neural-pathway-grid relative z-10">
        <AdminNeuralTopbar
          currentUser={currentUser}
          pageTitle={activeNavItem?.label || "Administrator Console"}
          pageGroup={activeNavItem?.group}
          globalSearch={globalSearch}
          onGlobalSearchChange={handleGlobalSearch}
          loading={Boolean(activeState?.loading)}
          systemHealthy={systemHealthy}
          alerts={alerts}
          onRefresh={() => void refreshActiveConsole()}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onSelectSection={handleSelectSection}
          onNavigateStudio={onNavigateHome}
          onLogout={onLogout}
        />

        {/* Mobile Quick Horizontal Section Bar */}
        <div className="md:hidden px-5 pt-4 pb-2 flex items-center gap-2 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectSection(item.id)}
                className={`h-9 px-3.5 rounded-xl text-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                  active ? "neural-btn-primary font-medium" : "neural-btn-secondary"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <main className="flex-1 min-w-0 px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-9 max-w-[1440px] w-full mx-auto space-y-8">
          {error && (
            <div
              role="alert"
              className="px-4 py-3.5 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.32)] text-[#F87171] text-[13px] flex items-center gap-2.5"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div
              role="status"
              className="px-4 py-3.5 rounded-xl bg-[rgba(52,211,153,0.10)] border border-[rgba(52,211,153,0.32)] text-[#34D399] text-[13px] flex items-center gap-2.5"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="break-all">{notice}</span>
            </div>
          )}

          <NeuralSectionTransition transitionKey={`admin-${activeSection}`} className="space-y-8">
            {activeSection === "overview" && (
              <AdminOverviewSection
                overview={overview}
                highlights={securityHighlights}
                platformHealth={platformHealth}
                activities={activities}
                fetchState={sectionStates.overview}
                onRetry={() => void loadOverviewSection()}
                onNavigateSection={handleSelectSection}
              />
            )}

            {activeSection === "users" && (
              <AdminUsersSection
                currentUser={currentUser}
                users={users}
                total={usersTotal}
                page={usersPage}
                pageSize={USERS_PAGE_SIZE}
                fetchState={sectionStates.users}
                piiUnmasked={piiUnmasked}
                search={userSearch}
                roleFilter={userRoleFilter}
                statusFilter={userStatusFilter}
                lastActiveFilter={userLastActiveFilter}
                sortBy={userSortBy}
                busyUserId={busyUserId}
                userDetail={userDetail}
                userDetailLoading={userDetailLoading}
                onPageChange={setUsersPage}
                onRetry={() => void loadUsersSection()}
                onSearchChange={(val) => {
                  setUserSearch(val);
                  setUsersPage(1);
                }}
                onRoleFilterChange={(val) => {
                  setUserRoleFilter(val);
                  setUsersPage(1);
                }}
                onStatusFilterChange={(val) => {
                  setUserStatusFilter(val);
                  setUsersPage(1);
                }}
                onLastActiveFilterChange={(val) => {
                  setUserLastActiveFilter(val);
                  setUsersPage(1);
                }}
                onSortByChange={(val) => {
                  setUserSortBy(val);
                  setUsersPage(1);
                }}
                onInspectUser={async (userId) => {
                  setUserDetailLoading(true);
                  setError("");
                  try {
                    const res = await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`);
                    const data = await readJsonOrThrow(res, "Failed to load user details.");
                    setUserDetail({
                      user: data.user,
                      stats: data.stats,
                      recentActivities: Array.isArray(data.recentActivities) ? data.recentActivities : []
                    });
                  } catch (err: any) {
                    setError(err?.message || "Failed to load user details.");
                  } finally {
                    setUserDetailLoading(false);
                  }
                }}
                onCloseUserDetail={() => setUserDetail(null)}
                onRequestReason={setReasonPrompt}
                onStatusChange={async (userId, status, reason) => {
                  setBusyUserId(userId);
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/users/${encodeURIComponent(userId)}/status`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(reason ? { status, reason } : { status })
                          },
                          t
                        ),
                      async (data) => {
                        setUsers((prev) =>
                          prev.map((u) => (u.id === userId ? { ...u, accountStatus: status } : u))
                        );
                        setNotice(data.message || `Account status updated to ${status}.`);
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Status update failed.");
                  } finally {
                    setBusyUserId(null);
                  }
                }}
                onForceReset={async (userId, _email, reason) => {
                  setBusyUserId(userId);
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/users/${encodeURIComponent(userId)}/reset-password`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ reason })
                          },
                          t
                        ),
                      async (data) => {
                        setNotice(data.resetLink ? `${data.message} Recovery Link: ${data.resetLink}` : data.message);
                        await loadUsersSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed to initiate password reset.");
                  } finally {
                    setBusyUserId(null);
                  }
                }}
                onRevokeSessions={async (userId, _email, reason) => {
                  setBusyUserId(userId);
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/users/${encodeURIComponent(userId)}/revoke-sessions`,
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ reason })
                          },
                          t
                        ),
                      async (data) => {
                        setNotice(data.message || "All sessions revoked.");
                        await loadUsersSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Session revocation failed.");
                  } finally {
                    setBusyUserId(null);
                  }
                }}
                onAssignRole={async (userId, _email, role: UserRole, reason: string) => {
                  setBusyUserId(userId);
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/users/${encodeURIComponent(userId)}/role`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ role, reason })
                          },
                          t
                        ),
                      async (data) => {
                        setNotice(data.message || "Role updated.");
                        await Promise.all([loadUsersSection(), loadAdminsSection()]);
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Role update failed.");
                  } finally {
                    setBusyUserId(null);
                  }
                }}
                onDeleteUser={async (userId, email, reason) => {
                  setBusyUserId(userId);
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/users/${encodeURIComponent(userId)}`,
                          {
                            method: "DELETE",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ reason })
                          },
                          t
                        ),
                      async () => {
                        setUsers((prev) => prev.filter((u) => u.id !== userId));
                        setUsersTotal((prev) => Math.max(0, prev - 1));
                        setUserDetail((prev) => (prev?.user.id === userId ? null : prev));
                        setNotice(`Removed user ${email}.`);
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "User removal failed.");
                  } finally {
                    setBusyUserId(null);
                  }
                }}
                onExportUsers={async ({ includePii, reason }) => {
                  try {
                    const [sortField, sortDirection] = userSortBy.includes(":")
                      ? userSortBy.split(":")
                      : [userSortBy, "desc"];
                    const exportParams = new URLSearchParams({
                      includePii: includePii ? "true" : "false",
                      reason,
                      sortBy: sortField || "createdAt",
                      sortDir: sortDirection === "asc" ? "asc" : "desc"
                    });
                    if (userSearch) exportParams.set("search", userSearch);
                    if (userRoleFilter) exportParams.set("role", userRoleFilter);
                    if (userStatusFilter) exportParams.set("status", userStatusFilter);
                    if (userLastActiveFilter) exportParams.set("lastActiveDays", userLastActiveFilter);

                    const downloadCsv = async (overrideToken?: string) => {
                      const res = await adminFetch(`/api/admin/users/export?${exportParams.toString()}`, {}, overrideToken);
                      if (res.status === 403) {
                        const errPayload = await res.json().catch(() => ({}));
                        if (errPayload?.error?.code === "STEP_UP_REQUIRED") {
                          return { stepUpRequired: true as const };
                        }
                        throw new Error(errPayload?.error?.message || "User export forbidden.");
                      }
                      if (!res.ok) {
                        const errPayload = await res.json().catch(() => ({}));
                        throw new Error(errPayload?.error?.message || "User export failed.");
                      }
                      const csvText = await res.text();
                      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
                      const objUrl = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = objUrl;
                      a.download = `admin-users-${includePii ? "full-pii-" : ""}${new Date().toISOString().slice(0, 10)}.csv`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      window.setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
                      const rowCount = Math.max(0, csvText.split("\n").length - 1);
                      return { stepUpRequired: false as const, count: rowCount };
                    };

                    const attempt = await downloadCsv();
                    if (attempt.stepUpRequired) {
                      setStepUpError("");
                      setPendingRetry(() => async (freshToken: string) => {
                        const retried = await downloadCsv(freshToken);
                        if (!retried.stepUpRequired) {
                          setNotice(`Users exported (${includePii ? "Full PII" : "Masked PII"}) · ${retried.count} rows.`);
                        }
                      });
                      setStepUpOpen(true);
                      return;
                    }
                    setNotice(`Users exported (${includePii ? "Full PII" : "Masked PII"}) · ${attempt.count} rows.`);
                  } catch (err: any) {
                    setError(err?.message || "User export failed.");
                  }
                }}
              />
            )}

            {activeSection === "admins" && (
              <AdminManagersSection
                currentUser={currentUser}
                adminUsers={adminUsers}
                invitations={invitations}
                fetchState={sectionStates.admins}
                onRetry={() => void loadAdminsSection()}
                onRequestReason={setReasonPrompt}
                onCreateInvite={async (email, targetRole, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          "/api/admin/invitations",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ email, targetRole, reason })
                          },
                          t
                        ),
                      async (data) => {
                        setNotice(
                          data.inviteLink
                            ? `Invitation created for ${email}. Dev link: ${data.inviteLink}`
                            : `Administrator invitation sent to ${email}.`
                        );
                        await loadAdminsSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed creating invitation.");
                  }
                }}
                onRevokeInvite={async (id, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/invitations/${encodeURIComponent(id)}`,
                          {
                            method: "DELETE",
                            ...(reason
                              ? {
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ reason })
                                }
                              : {})
                          },
                          t
                        ),
                      async () => {
                        setNotice("Invitation revoked.");
                        await loadAdminsSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed revoking invitation.");
                  }
                }}
              />
            )}

            {activeSection === "roles" && (
              <AdminRolesSection
                currentUser={currentUser}
                roles={roles}
                permissionCatalog={permissionCatalog}
                permissionMatrix={permissionMatrix}
                fetchState={sectionStates.roles}
                onRetry={() => void loadRolesSection()}
                onRequestReason={setReasonPrompt}
                onSaveRolePermissions={async (roleKey, permissions, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/roles/${encodeURIComponent(roleKey)}/permissions`,
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ permissions, reason })
                          },
                          t
                        ),
                      async () => {
                        setNotice(`Saved permissions for ${roleKey}.`);
                        await loadRolesSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed updating permissions.");
                  }
                }}
              />
            )}

            {activeSection === "audit" && (
              <AdminAuditLogsSection
                currentUser={currentUser}
                logs={auditLogs}
                total={auditTotal}
                page={auditPage}
                pageSize={AUDIT_PAGE_SIZE}
                fetchState={sectionStates.audit}
                search={auditSearch}
                resultFilter={auditResultFilter}
                actionFilter={auditActionFilter}
                onPageChange={setAuditPage}
                onRetry={() => void loadAuditSection()}
                onSearchChange={(val) => {
                  setAuditSearch(val);
                  setAuditPage(1);
                }}
                onResultFilterChange={(val) => {
                  setAuditResultFilter(val);
                  setAuditPage(1);
                }}
                onActionFilterChange={(val) => {
                  setAuditActionFilter(val);
                  setAuditPage(1);
                }}
                onExport={async (format) => {
                  try {
                    const exportParams = new URLSearchParams({ format });
                    if (auditSearch) exportParams.set("search", auditSearch);
                    if (auditResultFilter) exportParams.set("result", auditResultFilter);
                    if (auditActionFilter) exportParams.set("action", auditActionFilter);

                    const downloadExport = async (overrideToken?: string) => {
                      const res = await adminFetch(
                        `/api/admin/audit-logs/export?${exportParams.toString()}`,
                        {},
                        overrideToken
                      );
                      if (res.status === 403) {
                        const errPayload = await res.json().catch(() => ({}));
                        if (errPayload?.error?.code === "STEP_UP_REQUIRED") {
                          return { stepUpRequired: true as const, res };
                        }
                        throw new Error(errPayload?.error?.message || "Audit export forbidden.");
                      }
                      if (!res.ok) {
                        const errPayload = await res.json().catch(() => ({}));
                        throw new Error(errPayload?.error?.message || "Audit export failed.");
                      }
                      const contentType = res.headers.get("content-type") || "";
                      if (format === "csv" || contentType.includes("text/csv")) {
                        const csvText = await res.text();
                        const blob = new Blob([csvText], { type: "text/csv;charset=utf-8" });
                        const objUrl = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = objUrl;
                        a.download = `admin-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.setTimeout(() => URL.revokeObjectURL(objUrl), 1000);
                        const rowCount = Math.max(0, csvText.split("\n").length - 1);
                        return { stepUpRequired: false as const, count: rowCount };
                      }
                      const jsonPayload = await res.json();
                      const blob = new Blob([JSON.stringify(jsonPayload, null, 2)], { type: "application/json" });
                      const objUrl = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = objUrl;
                      a.download = `admin-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(objUrl);
                      return { stepUpRequired: false as const, count: jsonPayload?.count ?? auditLogs.length };
                    };

                    const attempt = await downloadExport();
                    if (attempt.stepUpRequired) {
                      setStepUpError("");
                      setPendingRetry(() => async (freshToken: string) => {
                        const retried = await downloadExport(freshToken);
                        if (!retried.stepUpRequired) {
                          setNotice(`Audit logs downloaded (${format.toUpperCase()}) · ${retried.count} entries.`);
                          await loadAuditSection();
                        }
                      });
                      setStepUpOpen(true);
                      return;
                    }
                    setNotice(`Audit logs downloaded (${format.toUpperCase()}) · ${attempt.count} entries.`);
                    await loadAuditSection();
                  } catch (err: any) {
                    setError(err?.message || "Audit export failed.");
                  }
                }}
              />
            )}

            {activeSection === "interviews" && (
              <AdminInterviewsSection
                currentUser={currentUser}
                interviews={interviews}
                total={interviewsTotal}
                summary={interviewsSummary}
                page={interviewsPage}
                pageSize={INTERVIEWS_PAGE_SIZE}
                search={interviewsSearch}
                stateFilter={interviewsStateFilter}
                fetchState={sectionStates.interviews}
                inspectedContent={inspectedContent}
                onSearchChange={(val) => {
                  setInterviewsSearch(val);
                  setInterviewsPage(1);
                }}
                onStateFilterChange={(val) => {
                  setInterviewsStateFilter(val);
                  setInterviewsPage(1);
                }}
                onPageChange={setInterviewsPage}
                onRetry={() => void loadInterviewsSection()}
                onClearInspected={() => setInspectedContent(null)}
                onRequestReason={setReasonPrompt}
                onInspectInterview={async (id, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/interviews/${encodeURIComponent(id)}/content?reason=${encodeURIComponent(reason)}`,
                          {},
                          t
                        ),
                      async (data) => {
                        setInspectedContent({
                          type: "interview",
                          title: `${data.interview.company} — ${data.interview.role}`,
                          payload: data.interview
                        });
                        setNotice("Audited interview access logged.");
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed reading interview content.");
                  }
                }}
              />
            )}

            {activeSection === "resumes" && (
              <AdminResumesSection
                currentUser={currentUser}
                resumes={resumes}
                total={resumesTotal}
                summary={resumesSummary}
                page={resumesPage}
                pageSize={RESUMES_PAGE_SIZE}
                search={resumesSearch}
                formatFilter={resumesFormatFilter}
                fetchState={sectionStates.resumes}
                inspectedContent={inspectedContent}
                onSearchChange={(val) => {
                  setResumesSearch(val);
                  setResumesPage(1);
                }}
                onFormatFilterChange={(val) => {
                  setResumesFormatFilter(val);
                  setResumesPage(1);
                }}
                onPageChange={setResumesPage}
                onRetry={() => void loadResumesSection()}
                onClearInspected={() => setInspectedContent(null)}
                onRequestReason={setReasonPrompt}
                onInspectResume={async (id, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/resumes/${encodeURIComponent(id)}/content?reason=${encodeURIComponent(reason)}`,
                          {},
                          t
                        ),
                      async (data) => {
                        setInspectedContent({
                          type: "resume",
                          title: data.resume.resumeName,
                          payload: data.resume
                        });
                        setNotice("Audited resume content access logged.");
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed reading resume content.");
                  }
                }}
              />
            )}

            {activeSection === "ai" && (
              <AdminAiSection
                currentUser={currentUser}
                aiData={aiData}
                aiDays={aiDays}
                fetchState={sectionStates.ai}
                onRetry={() => void loadAiSection()}
                onDaysChange={(days) => setAiDays(days)}
                onRequestReason={setReasonPrompt}
                onSaveAiConfig={async (cfg) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          "/api/admin/ai-config",
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(cfg)
                          },
                          t
                        ),
                      async () => {
                        setNotice("AI operational settings updated.");
                        await loadAiSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed updating AI config.");
                  }
                }}
              />
            )}

            {activeSection === "rag" && (
              <AdminRagSection
                currentUser={currentUser}
                ragData={ragData}
                page={ragPage}
                pageSize={RAG_PAGE_SIZE}
                fetchState={sectionStates.rag}
                retrievalResult={retrievalResult}
                retrievalLoading={retrievalLoading}
                onPageChange={setRagPage}
                onRetry={() => void loadRagSection()}
                onRequestReason={setReasonPrompt}
                onIngestGlobalRag={async (doc) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          "/api/admin/rag/global",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(doc)
                          },
                          t
                        ),
                      async () => {
                        setNotice(`Global document "${doc.title}" indexed.`);
                        await loadRagSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed ingesting global RAG document.");
                  }
                }}
                onDeleteRagDoc={async (docId, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/rag/${encodeURIComponent(docId)}`,
                          {
                            method: "DELETE",
                            ...(reason
                              ? {
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ reason })
                                }
                              : {})
                          },
                          t
                        ),
                      async () => {
                        setNotice("RAG document removed.");
                        await loadRagSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed deleting RAG document.");
                  }
                }}
                onReindexRag={async () => {
                  try {
                    await executeWithStepUp(
                      (t) => adminFetch("/api/admin/rag/reindex", { method: "POST" }, t),
                      async (data) => {
                        setNotice(data.message || "Vector index rebuild completed.");
                        await loadRagSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed rebuilding vector index.");
                  }
                }}
                onTestRetrieval={async (query, topK) => {
                  setRetrievalLoading(true);
                  setError("");
                  try {
                    const res = await adminFetch("/api/admin/rag/test-retrieval", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ query, topK })
                    });
                    const data = await readJsonOrThrow(res, "Retrieval diagnostic failed.");
                    setRetrievalResult(data);
                  } catch (err: any) {
                    setError(err?.message || "Retrieval diagnostic failed.");
                  } finally {
                    setRetrievalLoading(false);
                  }
                }}
              />
            )}

            {activeSection === "system" && (
              <AdminSystemMonitoringSection
                health={systemHealth}
                fetchState={sectionStates.system}
                onRetry={() => void loadSystemSection()}
              />
            )}

            {activeSection === "security" && (
              <AdminSecuritySection
                currentUser={currentUser}
                posture={posture}
                policy={securityPolicy}
                sessions={sessions}
                sessionsTotal={sessionsTotal}
                sessionsPage={sessionsPage}
                sessionsPageSize={SESSIONS_PAGE_SIZE}
                sessionFilter={sessionFilter}
                activeOnly={sessionActiveOnly}
                fetchState={sectionStates.security}
                onRetry={() => void loadSecuritySection()}
                onSessionFilterChange={(val) => {
                  setSessionFilter(val);
                  setSessionsPage(1);
                }}
                onActiveOnlyChange={(val) => {
                  setSessionActiveOnly(val);
                  setSessionsPage(1);
                }}
                onSessionsPageChange={setSessionsPage}
                onRequestReason={setReasonPrompt}
                onSavePolicy={async (patch) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          "/api/admin/security",
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(patch)
                          },
                          t
                        ),
                      async () => {
                        setNotice("Security policy updated.");
                        await loadSecuritySection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed saving security policy.");
                  }
                }}
                onRevokeSession={async (sessionId, reason) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          `/api/admin/sessions/${encodeURIComponent(sessionId)}`,
                          {
                            method: "DELETE",
                            ...(reason
                              ? {
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ reason })
                                }
                              : {})
                          },
                          t
                        ),
                      async () => {
                        setNotice("Session revoked.");
                        await loadSecuritySection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed revoking session.");
                  }
                }}
              />
            )}

            {activeSection === "settings" && (
              <AdminPlatformSettingsSection
                currentUser={currentUser}
                settings={platformSettings}
                fetchState={sectionStates.settings}
                onRetry={() => void loadSettingsSection()}
                onRequestReason={setReasonPrompt}
                onSaveSettings={async (patch) => {
                  try {
                    await executeWithStepUp(
                      (t) =>
                        adminFetch(
                          "/api/admin/settings",
                          {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify(patch)
                          },
                          t
                        ),
                      async () => {
                        setNotice("Platform settings saved.");
                        await loadSettingsSection();
                      }
                    );
                  } catch (err: any) {
                    setError(err?.message || "Failed saving platform settings.");
                  }
                }}
              />
            )}

            {activeSection === "my_security" && (
              <AdminAccountMfaSection
                security={mySecurity}
                stepUpActive={Boolean(stepUpToken)}
                fetchState={sectionStates.my_security}
                onRetry={() => void loadMySecurity()}
                onOpenStepUp={() => {
                  setStepUpError("");
                  setPendingRetry(null);
                  setStepUpOpen(true);
                }}
                onInitializeMfa={async () => {
                  try {
                    const res = await adminFetch("/api/admin/me/mfa/setup", { method: "POST" });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data?.error?.message || "Failed initializing MFA setup.");
                    return { secret: data.secret, otpauthUri: data.otpauthUri, recoveryCodes: data.recoveryCodes };
                  } catch (err: any) {
                    setError(err?.message || "MFA initialization failed.");
                    return null;
                  }
                }}
                onConfirmMfa={async (code) => {
                  try {
                    const res = await adminFetch("/api/admin/me/mfa/confirm", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ code })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data?.error?.message || "Invalid verification code.");
                    if (data.stepUpToken) setStepUpToken(data.stepUpToken);
                    setNotice(data.message || "TOTP MFA enabled.");
                    await loadMySecurity();
                  } catch (err: any) {
                    setError(err?.message || "MFA activation failed.");
                  }
                }}
                onDisableMfa={async (password, code) => {
                  try {
                    const res = await adminFetch("/api/admin/me/mfa/disable", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ password, code })
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) throw new Error(data?.error?.message || "Failed disabling MFA.");
                    setNotice(data.message || "MFA disabled.");
                    await loadMySecurity();
                  } catch (err: any) {
                    setError(err?.message || "Failed disabling MFA.");
                  }
                }}
              />
            )}
          </NeuralSectionTransition>
        </main>
      </div>

      <StepUpModal
        open={stepUpOpen}
        mfaEnabled={mySecurity?.mfaEnabled ?? currentUser.mfaEnabled}
        isSubmitting={stepUpSubmitting}
        error={stepUpError}
        onClose={() => {
          setStepUpOpen(false);
          setPendingRetry(null);
        }}
        onConfirm={handleStepUpSubmit}
      />

      <ReasonModal
        prompt={
          reasonPrompt
            ? {
                ...reasonPrompt,
                onSubmit: async (reason) => {
                  setReasonSubmitting(true);
                  try {
                    await reasonPrompt.onSubmit(reason);
                    setReasonPrompt(null);
                  } finally {
                    setReasonSubmitting(false);
                  }
                }
              }
            : null
        }
        isSubmitting={reasonSubmitting}
        onClose={() => setReasonPrompt(null)}
      />
    </div>
  );
}
