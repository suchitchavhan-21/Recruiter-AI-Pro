import React, { useEffect, useState, useCallback, useMemo } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import { apiFetch } from "../lib/api";
import { UserProfile, UserRole } from "../types";
import { hasAdminPermission, ReasonModal, ReasonPromptState, StepUpModal } from "./admin/AdminShared";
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
  SecurityHighlights,
  WorkspaceActivityItem
} from "./admin/AdminOverviewSection";
import { AdminUsersSection, AdminUserRow } from "./admin/AdminUsersSection";
import {
  AdminManagersSection,
  AdminRolesSection,
  RoleRecordUI,
  PermissionMetaUI,
  InvitationRowUI
} from "./admin/AdminRolesSection";
import {
  AdminSecuritySection,
  AdminSessionRowUI,
  SecurityPolicyUI,
  SecurityPostureUI
} from "./admin/AdminSecuritySection";
import { AdminAuditLogsSection, AdminAuditLogRowUI } from "./admin/AdminAuditLogsSection";
import { AdminAiSection, AdminRagSection, AiUsageDataUI, RagAdminDataUI } from "./admin/AdminAiRagSection";
import {
  AdminInterviewsSection,
  AdminResumesSection,
  AdminSystemMonitoringSection,
  AdminPlatformSettingsSection,
  AdminInterviewMetaUI,
  AdminResumeMetaUI,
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

export default function AdminPanel({ currentUser, onNavigateHome, onLogout }: AdminPanelProps) {
  const [activeSection, setActiveSection] = useState<AdminSectionId>("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Step-up state
  const [stepUpToken, setStepUpToken] = useState("");
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [stepUpSubmitting, setStepUpSubmitting] = useState(false);
  const [stepUpError, setStepUpError] = useState("");
  const [pendingRetry, setPendingRetry] = useState<((token: string) => Promise<void>) | null>(null);

  // Reason dialog state
  const [reasonPrompt, setReasonPrompt] = useState<ReasonPromptState | null>(null);
  const [reasonSubmitting, setReasonSubmitting] = useState(false);

  // Section data states
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [securityHighlights, setSecurityHighlights] = useState<SecurityHighlights | null>(null);
  const [activities, setActivities] = useState<WorkspaceActivityItem[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [piiUnmasked, setPiiUnmasked] = useState(false);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");

  const [roles, setRoles] = useState<RoleRecordUI[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionMetaUI[]>([]);
  const [invitations, setInvitations] = useState<InvitationRowUI[]>([]);

  const [sessions, setSessions] = useState<AdminSessionRowUI[]>([]);
  const [posture, setPosture] = useState<SecurityPostureUI | null>(null);
  const [securityPolicy, setSecurityPolicy] = useState<SecurityPolicyUI | null>(null);

  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRowUI[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditResultFilter, setAuditResultFilter] = useState("");

  const [aiData, setAiData] = useState<AiUsageDataUI | null>(null);
  const [ragData, setRagData] = useState<RagAdminDataUI | null>(null);

  const [interviews, setInterviews] = useState<AdminInterviewMetaUI[]>([]);
  const [resumes, setResumes] = useState<AdminResumeMetaUI[]>([]);
  const [inspectedContent, setInspectedContent] = useState<{
    type: "interview" | "resume";
    title: string;
    payload: any;
  } | null>(null);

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

  const handleGlobalSearch = (val: string) => {
    setGlobalSearch(val);
    setUserSearch(val);
    setAuditSearch(val);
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

  const loadConsoleData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const requests: Array<Promise<void>> = [];

      requests.push(
        adminFetch("/api/admin/me/security").then(async (res) => {
          if (res.ok) {
            const json = await res.json();
            setMySecurity(json.security || null);
          }
        })
      );

      if (hasAdminPermission(currentUser, "overview:read")) {
        requests.push(
          adminFetch("/api/admin/overview").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setOverview(json.overview || null);
              setSecurityHighlights(json.securityHighlights || null);
            }
          }),
          adminFetch("/api/admin/activities?limit=50&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setActivities(Array.isArray(json.activities) ? json.activities : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "users:read")) {
        const params = new URLSearchParams({ limit: "100", offset: "0" });
        if (userSearch) params.set("search", userSearch);
        if (userRoleFilter) params.set("role", userRoleFilter);
        if (userStatusFilter) params.set("status", userStatusFilter);
        requests.push(
          adminFetch(`/api/admin/users?${params.toString()}`).then(async (res) => {
            if (!res.ok) {
              const errBody = await res.json().catch(() => ({}));
              throw new Error(errBody?.error?.message || "Failed to load users.");
            }
            const json = await res.json();
            setUsers(Array.isArray(json.users) ? json.users : []);
            setUsersTotal(typeof json.total === "number" ? json.total : 0);
            setPiiUnmasked(Boolean(json.piiUnmasked));
          })
        );
      }

      if (hasAdminPermission(currentUser, "roles:read")) {
        requests.push(
          adminFetch("/api/admin/roles").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setRoles(Array.isArray(json.roles) ? json.roles : []);
              setPermissionCatalog(Array.isArray(json.permissionCatalog) ? json.permissionCatalog : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "admin:invite")) {
        requests.push(
          adminFetch("/api/admin/invitations").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setInvitations(Array.isArray(json.invitations) ? json.invitations : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "sessions:read")) {
        requests.push(
          adminFetch("/api/admin/sessions?limit=100&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setSessions(Array.isArray(json.sessions) ? json.sessions : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "security:read")) {
        requests.push(
          adminFetch("/api/admin/security").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setPosture(json.posture || null);
              setSecurityPolicy(json.policy || null);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "audit:read")) {
        const params = new URLSearchParams({ limit: "150", offset: "0" });
        if (auditSearch) params.set("search", auditSearch);
        if (auditResultFilter) params.set("result", auditResultFilter);
        requests.push(
          adminFetch(`/api/admin/audit-logs?${params.toString()}`).then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setAuditLogs(Array.isArray(json.logs) ? json.logs : []);
              setAuditTotal(typeof json.total === "number" ? json.total : 0);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "ai:read")) {
        requests.push(
          adminFetch("/api/admin/ai-usage?days=7").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setAiData({ geminiConfigured: json.geminiConfigured, config: json.config, summary: json.summary });
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "rag:read")) {
        requests.push(
          adminFetch("/api/admin/rag?limit=100&offset=0").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setRagData({ pythonService: json.pythonService, corpus: json.corpus });
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "candidates:metadata_read")) {
        requests.push(
          adminFetch("/api/admin/interviews?limit=100").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setInterviews(Array.isArray(json.interviews) ? json.interviews : []);
            }
          }),
          adminFetch("/api/admin/resumes?limit=100").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setResumes(Array.isArray(json.resumes) ? json.resumes : []);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "system:health_read")) {
        requests.push(
          adminFetch("/api/admin/system-health").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setSystemHealth(json.health || null);
            }
          })
        );
      }

      if (hasAdminPermission(currentUser, "platform:configure")) {
        requests.push(
          adminFetch("/api/admin/settings").then(async (res) => {
            if (res.ok) {
              const json = await res.json();
              setPlatformSettings(json.settings || null);
            }
          })
        );
      }

      await Promise.all(requests);
    } catch (err: any) {
      setError(err?.message || "Unable to fetch administrative controls.");
    } finally {
      setLoading(false);
    }
  }, [adminFetch, currentUser, userSearch, userRoleFilter, userStatusFilter, auditSearch, auditResultFilter]);

  useEffect(() => {
    if (!userSearch && !auditSearch) {
      void loadConsoleData();
      return;
    }
    const timer = window.setTimeout(() => {
      void loadConsoleData();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadConsoleData, userSearch, auditSearch]);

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

  const systemHealthy =
    !error &&
    (systemHealth ? systemHealth.databaseOk !== false : true) &&
    (securityHighlights?.tokenReuseAlerts7d ?? 0) === 0;

  return (
    <div className="neural-admin-shell neural-ambient-canvas flex w-full overflow-x-hidden relative">
      <NeuralPathwayCanvas intensity="minimal" className="fixed inset-0 z-0 opacity-65" />
      <AdminNeuralSidebar
        items={navItems}
        activeId={activeSection}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onSelect={setActiveSection}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileNavOpen(false)}
        onNavigateStudio={onNavigateHome}
      />

      <div className="flex-1 flex flex-col min-w-0 neural-pathway-grid relative z-10">
        <AdminNeuralTopbar
          currentUser={currentUser}
          pageTitle={activeNavItem?.label || "Administrator Console"}
          globalSearch={globalSearch}
          onGlobalSearchChange={handleGlobalSearch}
          loading={loading}
          systemHealthy={systemHealthy}
          alerts={alerts}
          onRefresh={() => void loadConsoleData()}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onSelectSection={setActiveSection}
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
                onClick={() => setActiveSection(item.id)}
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
            <div className="px-4 py-3.5 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.32)] text-[#F87171] text-[13px] flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="px-4 py-3.5 rounded-xl bg-[rgba(52,211,153,0.10)] border border-[rgba(52,211,153,0.32)] text-[#34D399] text-[13px] flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="break-all">{notice}</span>
            </div>
          )}

          <NeuralSectionTransition transitionKey={`admin-${activeSection}`} className="space-y-8">
          {activeSection === "overview" && (
            <AdminOverviewSection overview={overview} highlights={securityHighlights} activities={activities} />
          )}

          {activeSection === "users" && (
            <AdminUsersSection
              currentUser={currentUser}
              users={users}
              total={usersTotal}
              loading={loading}
              piiUnmasked={piiUnmasked}
              search={userSearch}
              roleFilter={userRoleFilter}
              statusFilter={userStatusFilter}
              busyUserId={busyUserId}
              onSearchChange={setUserSearch}
              onRoleFilterChange={setUserRoleFilter}
              onStatusFilterChange={setUserStatusFilter}
              onRequestReason={setReasonPrompt}
              onStatusChange={async (userId, status) => {
                setBusyUserId(userId);
                try {
                  await executeWithStepUp(
                    (t) =>
                      adminFetch(
                        `/api/admin/users/${encodeURIComponent(userId)}/status`,
                        {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ status })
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
                      await loadConsoleData();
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
                      await loadConsoleData();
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
                      await loadConsoleData();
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
                      setNotice(`Removed user ${email}.`);
                    }
                  );
                } catch (err: any) {
                  setError(err?.message || "User removal failed.");
                } finally {
                  setBusyUserId(null);
                }
              }}
            />
          )}

          {activeSection === "admins" && (
            <AdminManagersSection
              currentUser={currentUser}
              users={users}
              invitations={invitations}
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
                      await loadConsoleData();
                    }
                  );
                } catch (err: any) {
                  setError(err?.message || "Failed creating invitation.");
                }
              }}
              onRevokeInvite={async (id) => {
                try {
                  await executeWithStepUp(
                    (t) => adminFetch(`/api/admin/invitations/${encodeURIComponent(id)}`, { method: "DELETE" }, t),
                    async () => {
                      setNotice("Invitation revoked.");
                      await loadConsoleData();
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
                      await loadConsoleData();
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
              loading={loading}
              search={auditSearch}
              resultFilter={auditResultFilter}
              onSearchChange={setAuditSearch}
              onResultFilterChange={setAuditResultFilter}
              onExport={async (format) => {
                try {
                  const downloadExport = async (overrideToken?: string) => {
                    const res = await adminFetch(
                      `/api/admin/audit-logs/export?format=${format}`,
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
                        await loadConsoleData();
                      }
                    });
                    setStepUpOpen(true);
                    return;
                  }
                  setNotice(`Audit logs downloaded (${format.toUpperCase()}) · ${attempt.count} entries.`);
                  await loadConsoleData();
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
              inspectedContent={inspectedContent}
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
              inspectedContent={inspectedContent}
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
                      await loadConsoleData();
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
                      await loadConsoleData();
                    }
                  );
                } catch (err: any) {
                  setError(err?.message || "Failed ingesting global RAG document.");
                }
              }}
              onDeleteRagDoc={async (docId) => {
                try {
                  await executeWithStepUp(
                    (t) => adminFetch(`/api/admin/rag/${encodeURIComponent(docId)}`, { method: "DELETE" }, t),
                    async () => {
                      setNotice("RAG document removed.");
                      await loadConsoleData();
                    }
                  );
                } catch (err: any) {
                  setError(err?.message || "Failed deleting RAG document.");
                }
              }}
            />
          )}

          {activeSection === "system" && <AdminSystemMonitoringSection health={systemHealth} />}

          {activeSection === "security" && (
            <AdminSecuritySection
              currentUser={currentUser}
              posture={posture}
              policy={securityPolicy}
              sessions={sessions}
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
                      await loadConsoleData();
                    }
                  );
                } catch (err: any) {
                  setError(err?.message || "Failed saving security policy.");
                }
              }}
              onRevokeSession={async (sessionId) => {
                try {
                  await executeWithStepUp(
                    (t) => adminFetch(`/api/admin/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }, t),
                    async () => {
                      setNotice("Session revoked.");
                      await loadConsoleData();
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
                      await loadConsoleData();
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
                  await loadConsoleData();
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
                  await loadConsoleData();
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
