import React, { useState, useEffect } from "react";
import { ShieldAlert, LogOut, Lock, KeyRound, AlertTriangle, ShieldCheck } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, SectionFetchState, SectionStateGate, TableColumn } from "./AdminShared";

export interface AdminSessionRowUI {
  id: string;
  userId: string;
  userEmail: string;
  userRole: string;
  userName: string;
  device: string;
  browser: string;
  operatingSystem: string;
  ipAddress: string;
  loginTime: string;
  isActive: boolean;
  revokeReason?: string;
}

export interface SecurityPostureUI {
  totalAdmins: number;
  adminsWithMfa: number;
  lockedAccounts: number;
  passwordResetPending: number;
  failedLogins24h: number;
  deniedAuthz24h: number;
  tokenReuseAlerts7d: number;
  pendingInvitations: number;
}

export interface SecurityPolicyUI {
  require_admin_mfa: boolean;
  max_failed_logins: number;
  lockout_minutes: number;
  initial_setup_completed: boolean;
  dbResetEnabledInEnv: boolean;
}

export function AdminSecuritySection({
  currentUser,
  posture,
  policy,
  sessions,
  sessionsTotal,
  sessionsPage,
  sessionsPageSize,
  sessionFilter,
  activeOnly,
  fetchState,
  onRetry,
  onSessionFilterChange,
  onActiveOnlyChange,
  onSessionsPageChange,
  onSavePolicy,
  onRevokeSession,
  onRequestReason
}: {
  currentUser: UserProfile;
  posture: SecurityPostureUI | null;
  policy: SecurityPolicyUI | null;
  sessions: AdminSessionRowUI[];
  sessionsTotal: number;
  sessionsPage: number;
  sessionsPageSize: number;
  sessionFilter: string;
  activeOnly: boolean;
  fetchState?: SectionFetchState;
  onRetry?: () => void;
  onSessionFilterChange: (val: string) => void;
  onActiveOnlyChange: (val: boolean) => void;
  onSessionsPageChange: (nextPage: number) => void;
  onSavePolicy: (patch: {
    require_admin_mfa: boolean;
    max_failed_logins: number;
    lockout_minutes: number;
    reason: string;
  }) => Promise<void>;
  onRevokeSession: (sessionId: string, reason?: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [requireMfa, setRequireMfa] = useState(Boolean(policy?.require_admin_mfa));
  const [maxFailed, setMaxFailed] = useState(policy?.max_failed_logins ?? 5);
  const [lockoutMins, setLockoutMins] = useState(policy?.lockout_minutes ?? 15);

  useEffect(() => {
    if (policy) {
      setRequireMfa(policy.require_admin_mfa);
      setMaxFailed(policy.max_failed_logins);
      setLockoutMins(policy.lockout_minutes);
    }
  }, [policy]);

  const canConfigure = hasAdminPermission(currentUser, "security:configure");
  const canRevoke = hasAdminPermission(currentUser, "sessions:revoke");
  const canReadSessions = hasAdminPermission(currentUser, "sessions:read");

  const sessionColumns: TableColumn<AdminSessionRowUI>[] = [
    {
      key: "userEmail",
      label: "Account",
      sortable: true,
      sortValue: (s) => s.userEmail,
      render: (s) => (
        <div className="space-y-0.5">
          <span className="text-[13px] font-medium text-[#F5F7FB]">{s.userEmail}</span>
          <p className="text-xs text-[#8494B0]">{s.userName}</p>
        </div>
      )
    },
    {
      key: "userRole",
      label: "Role",
      sortable: true,
      sortValue: (s) => s.userRole,
      render: (s) => (
        <span className={`text-xs font-mono ${s.userRole === "candidate" ? "text-[#7BB0FF]" : "text-[#DFB95B]"}`}>
          {s.userRole}
        </span>
      )
    },
    {
      key: "device",
      label: "Client / IP",
      render: (s) => (
        <span className="text-xs text-[#A6B4CB]">
          {s.browser} · {s.operatingSystem} ({s.device}) · <span className="font-mono">{s.ipAddress}</span>
        </span>
      )
    },
    {
      key: "isActive",
      label: "State",
      sortable: true,
      sortValue: (s) => (s.isActive ? 1 : 0),
      render: (s) => (
        <span className={`text-xs font-medium ${s.isActive ? "text-[#34D399]" : "text-[#8494B0]"}`}>
          {s.isActive ? "Active" : s.revokeReason || "Closed"}
        </span>
      )
    },
    {
      key: "loginTime",
      label: "Issued",
      sortable: true,
      sortValue: (s) => s.loginTime,
      render: (s) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(s.loginTime)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Action",
      align: "right",
      render: (s) =>
        s.isActive && canRevoke ? (
          <button
            type="button"
            onClick={() =>
              onRequestReason({
                title: "Revoke Authentication Session",
                description: `Terminate active session for ${s.userEmail} (${s.ipAddress}).`,
                confirmLabel: "Revoke Session",
                minLength: 3,
                destructive: true,
                onSubmit: (reason) => onRevokeSession(s.id, reason)
              })
            }
            className="h-8 px-3 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.32)] text-[#F87171] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Revoke</span>
          </button>
        ) : (
          <span className="text-xs text-[#8494B0]">—</span>
        )
    }
  ];

  return (
    <SectionStateGate
      state={fetchState}
      hasData={Boolean(posture || policy || sessions.length > 0 || fetchState?.loaded)}
      loadingLabel="Loading security posture and active sessions…"
      onRetry={onRetry}
    >
      <div className="space-y-8 neural-enter">
        {posture && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <NeuralStatCard
              label="Admin MFA Coverage"
              value={`${posture.adminsWithMfa} / ${posture.totalAdmins}`}
              sub={`${posture.pendingInvitations} pending invitations`}
              icon={ShieldCheck}
              tone="emerald"
            />
            <NeuralStatCard
              label="Failed Logins (24h)"
              value={posture.failedLogins24h}
              sub={`${posture.lockedAccounts} currently locked`}
              icon={KeyRound}
              tone="blue"
            />
            <NeuralStatCard
              label="Denied Authz (24h)"
              value={posture.deniedAuthz24h}
              sub={`${posture.passwordResetPending} reset required`}
              icon={ShieldAlert}
              tone="gold"
            />
            <NeuralStatCard
              label="Token Reuse Alerts (7d)"
              value={posture.tokenReuseAlerts7d}
              sub="Family revocation triggers"
              icon={AlertTriangle}
              tone={posture.tokenReuseAlerts7d > 0 ? "rose" : "emerald"}
            />
          </div>
        )}

        {policy && (
          <div className="neural-glass-card rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
                  <ShieldAlert className="h-4.5 w-4.5 text-[#7BB0FF]" />
                  <span>Security Policy Configuration</span>
                </h3>
                <p className="text-[13px] text-[#A6B4CB]">
                  Bootstrap Locked: {policy.initial_setup_completed ? "Yes" : "Pending"} · DB Reset Env:{" "}
                  {policy.dbResetEnabledInEnv ? "Enabled" : "Blocked"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <label className="p-4 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-[13.5px] text-[#F5F7FB]">Require Admin MFA for Critical Ops</span>
                <input
                  type="checkbox"
                  disabled={!canConfigure}
                  checked={requireMfa}
                  onChange={(e) => setRequireMfa(e.target.checked)}
                  className="w-4 h-4 accent-[#3B82F6] shrink-0"
                />
              </label>
              <div className="p-4 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] space-y-2">
                <label htmlFor="sec-max-failed" className="text-xs font-medium text-[#A6B4CB] block">
                  Max Failed Logins Before Lockout
                </label>
                <input
                  id="sec-max-failed"
                  type="number"
                  min={3}
                  max={20}
                  disabled={!canConfigure}
                  value={maxFailed}
                  onChange={(e) => setMaxFailed(Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl neural-input text-[13.5px] font-mono"
                />
              </div>
              <div className="p-4 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] space-y-2">
                <label htmlFor="sec-lockout-mins" className="text-xs font-medium text-[#A6B4CB] block">
                  Account Lockout Duration (Minutes)
                </label>
                <input
                  id="sec-lockout-mins"
                  type="number"
                  min={1}
                  max={120}
                  disabled={!canConfigure}
                  value={lockoutMins}
                  onChange={(e) => setLockoutMins(Number(e.target.value))}
                  className="w-full h-10 px-3.5 rounded-xl neural-input text-[13.5px] font-mono"
                />
              </div>
            </div>

            {canConfigure && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onRequestReason({
                      title: "Update Security Policy",
                      description: "Confirm changes to MFA and lockout threshold security settings.",
                      confirmLabel: "Apply Security Policy",
                      onSubmit: (reason) =>
                        onSavePolicy({
                          require_admin_mfa: requireMfa,
                          max_failed_logins: maxFailed,
                          lockout_minutes: lockoutMins,
                          reason
                        })
                    })
                  }
                  className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer"
                >
                  Save Security Policy
                </button>
              </div>
            )}
          </div>
        )}

        {canReadSessions && (
          <NeuralDataTable
            title="Tracked Authentication Sessions"
            subtitle="Active and historical refresh session families across accounts"
            icon={Lock}
            rows={sessions}
            columns={sessionColumns}
            rowKey={(s) => s.id}
            pageSize={sessionsPageSize}
            totalOverride={sessionsTotal}
            pageOverride={sessionsPage}
            onPageChange={onSessionsPageChange}
            loading={fetchState?.loading}
            error={fetchState?.error}
            onRetry={onRetry}
            searchValue={sessionFilter}
            onSearchChange={onSessionFilterChange}
            searchPlaceholder="Filter email, IP, role..."
            filterSlot={
              <label className="h-10 px-3.5 rounded-xl neural-input inline-flex items-center gap-2 text-xs text-[#A6B4CB] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={(e) => onActiveOnlyChange(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#3B82F6]"
                />
                <span>Active only</span>
              </label>
            }
          />
        )}
      </div>
    </SectionStateGate>
  );
}
