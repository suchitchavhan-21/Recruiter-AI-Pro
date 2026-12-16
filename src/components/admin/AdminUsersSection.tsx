import React, { useState, useEffect } from "react";
import { Users, Ban, UserCheck, Trash2, KeyRound, LogOut, Shield, Eye, X, Loader2, Download } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, ReasonPromptState, SectionFetchState, TableColumn } from "./AdminShared";
import { useEscapeClose } from "../../hooks/useEscapeClose";

export interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
  roleTitle?: string;
  provider?: string;
  accountStatus: "active" | "inactive" | "blocked";
  emailVerified: boolean;
  mfaEnabled?: boolean;
  passwordResetRequired?: boolean;
  lockedUntil?: string | null;
  createdAt: string;
  lastLogin?: string | null;
}

export interface AdminUserDetailUI {
  user: AdminUserRow;
  stats: {
    interviewsTotal: number;
    completedInterviews: number;
    avgInterviewScore: number | null;
    resumesCount: number;
    applicationsCount: number;
    starStoriesCount: number;
    activeSessionsCount: number;
  };
  recentActivities: Array<{
    id: string;
    activityType: string;
    activityName: string;
    description: string;
    timestamp: string;
  }>;
}

const ASSIGNABLE_ROLES: Array<{ value: UserRole; label: string; rank: number }> = [
  { value: "candidate", label: "Candidate", rank: 0 },
  { value: "support_admin", label: "Support Admin", rank: 20 },
  { value: "ai_ops_admin", label: "AI / Operations Admin", rank: 30 },
  { value: "security_auditor", label: "Security Auditor", rank: 40 },
  { value: "platform_admin", label: "Platform Admin", rank: 60 },
  { value: "super_admin", label: "Super Admin", rank: 100 }
];

export function AdminUsersSection({
  currentUser,
  users,
  total,
  page,
  pageSize,
  fetchState,
  piiUnmasked,
  search,
  roleFilter,
  statusFilter,
  lastActiveFilter,
  sortBy,
  busyUserId,
  userDetail,
  userDetailLoading,
  onPageChange,
  onRetry,
  onSearchChange,
  onRoleFilterChange,
  onStatusFilterChange,
  onLastActiveFilterChange,
  onSortByChange,
  onInspectUser,
  onCloseUserDetail,
  onStatusChange,
  onForceReset,
  onRevokeSessions,
  onAssignRole,
  onDeleteUser,
  onExportUsers,
  onRequestReason
}: {
  currentUser: UserProfile;
  users: AdminUserRow[];
  total: number;
  page: number;
  pageSize: number;
  fetchState?: SectionFetchState;
  piiUnmasked: boolean;
  search: string;
  roleFilter: string;
  statusFilter: string;
  lastActiveFilter: string;
  sortBy: string;
  busyUserId: string | null;
  userDetail: AdminUserDetailUI | null;
  userDetailLoading: boolean;
  onPageChange: (nextPage: number) => void;
  onRetry?: () => void;
  onSearchChange: (val: string) => void;
  onRoleFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onLastActiveFilterChange: (val: string) => void;
  onSortByChange: (val: string) => void;
  onInspectUser: (userId: string) => Promise<void>;
  onCloseUserDetail: () => void;
  onStatusChange: (userId: string, status: "active" | "inactive" | "blocked", reason?: string) => Promise<void>;
  onForceReset: (userId: string, email: string, reason: string) => Promise<void>;
  onRevokeSessions: (userId: string, email: string, reason: string) => Promise<void>;
  onAssignRole: (userId: string, email: string, role: UserRole, reason: string) => Promise<void>;
  onDeleteUser: (userId: string, email: string, reason: string) => Promise<void>;
  onExportUsers?: (options: { includePii: boolean; reason: string }) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [roleTargets, setRoleTargets] = useState<Record<string, UserRole>>({});
  useEscapeClose(Boolean(userDetail), onCloseUserDetail);

  const canSuspend = hasAdminPermission(currentUser, "users:suspend");
  const canDelete = hasAdminPermission(currentUser, "users:delete");
  const canResetPwd = hasAdminPermission(currentUser, "users:reset_password");
  const canRevokeSess = hasAdminPermission(currentUser, "sessions:revoke");
  const canAssignRole = hasAdminPermission(currentUser, "roles:assign");
  const canExportUsers =
    Boolean(onExportUsers) &&
    hasAdminPermission(currentUser, "users:read") &&
    hasAdminPermission(currentUser, "audit:export");
  const canExportPii = canExportUsers && hasAdminPermission(currentUser, "users:pii_read");

  const actorRank = ASSIGNABLE_ROLES.find((r) => r.value === currentUser.role)?.rank ?? 0;
  const grantableRoleOptions = ASSIGNABLE_ROLES.filter((r) =>
    currentUser.role === "super_admin" ? true : r.rank < actorRank
  );

  const canManageTarget = (targetRole: UserRole) => {
    if (currentUser.role === "super_admin") return true;
    if (currentUser.role === "platform_admin" || currentUser.role === "support_admin") {
      return targetRole === "candidate";
    }
    return false;
  };

  const columns: TableColumn<AdminUserRow>[] = [
    {
      key: "fullName",
      label: "User",
      sortable: true,
      sortValue: (u) => u.fullName.toLowerCase(),
      render: (u) => (
        <div className="min-w-[200px] space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#F5F7FB] text-[13.5px]">{u.fullName}</span>
            {u.mfaEnabled && <span className="text-[11px] font-mono text-[#34D399]">· MFA</span>}
            {!u.emailVerified && <span className="text-[11px] font-mono text-[#DFB95B]">· Unverified</span>}
          </div>
          <p className="text-xs text-[#A6B4CB]">
            {u.email}
            {u.phoneNumber ? ` · ${u.phoneNumber}` : ""}
          </p>
        </div>
      )
    },
    {
      key: "role",
      label: "Role",
      sortable: true,
      sortValue: (u) => u.role,
      render: (u) => {
        const isSelf = u.id === currentUser.id;
        const canEditThisRole = canAssignRole && !isSelf && canManageTarget(u.role);
        const pendingRole = roleTargets[u.id] ?? u.role;
        if (canEditThisRole) {
          return (
            <div className="flex items-center gap-2">
              <select
                aria-label={`Select role for ${u.email}`}
                value={pendingRole}
                onChange={(e) =>
                  setRoleTargets((prev) => ({ ...prev, [u.id]: e.target.value as UserRole }))
                }
                className="h-9 px-2.5 rounded-lg neural-input text-xs"
              >
                {grantableRoleOptions.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              {pendingRole !== u.role && (
                <button
                  type="button"
                  disabled={busyUserId === u.id}
                  onClick={() =>
                    onRequestReason({
                      title: "Confirm Role Assignment",
                      description: `Change ${u.email} from ${u.role} to ${pendingRole}. Active sessions will be revoked immediately.`,
                      confirmLabel: "Assign Role",
                      onSubmit: (reason) => onAssignRole(u.id, u.email, pendingRole, reason)
                    })
                  }
                  className="h-9 px-3 rounded-lg neural-btn-primary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Apply</span>
                </button>
              )}
            </div>
          );
        }
        return (
          <span
            className={`text-xs font-mono ${
              u.role === "candidate" ? "text-[#7BB0FF]" : "text-[#DFB95B]"
            }`}
          >
            {u.role}
          </span>
        );
      }
    },
    {
      key: "accountStatus",
      label: "Status",
      sortable: true,
      sortValue: (u) => u.accountStatus,
      render: (u) => (
        <div className="space-y-0.5">
          <span
            className={`text-xs font-medium capitalize block ${
              u.accountStatus === "active"
                ? "text-[#34D399]"
                : u.accountStatus === "inactive"
                  ? "text-[#DFB95B]"
                  : "text-[#F87171]"
            }`}
          >
            {u.accountStatus}
          </span>
          {u.passwordResetRequired && (
            <span className="text-[11px] text-[#DFB95B] block">Reset pending</span>
          )}
        </div>
      )
    },
    {
      key: "lastLogin",
      label: "Last Active",
      sortable: true,
      sortValue: (u) => u.lastLogin || "",
      render: (u) => (
        <div className="space-y-0.5">
          <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap block">
            {u.lastLogin ? formatDisplayDateTime(u.lastLogin) : "Never"}
          </span>
          <span className="text-[11px] font-mono text-[#8494B0] tabular-nums whitespace-nowrap block">
            Joined {formatDisplayDateTime(u.createdAt)}
          </span>
        </div>
      )
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (u) => {
        const isSelf = u.id === currentUser.id;
        const allowedOnTarget = !isSelf && canManageTarget(u.role);
        return (
          <div className="inline-flex items-center justify-end gap-2 flex-wrap">
            <button
              type="button"
              aria-label={`View details for ${u.email}`}
              onClick={() => void onInspectUser(u.id)}
              className="h-8 px-2.5 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5 text-[#7BB0FF]" />
              <span>Details</span>
            </button>

            {allowedOnTarget ? (
              <>
                {canSuspend && (
                  u.accountStatus !== "active" ? (
                    <button
                      type="button"
                      disabled={busyUserId === u.id}
                      onClick={() =>
                        onRequestReason({
                          title: "Reactivate User Account",
                          description: `Restore active access for ${u.email} (${u.role}).`,
                          confirmLabel: "Activate Account",
                          minLength: 3,
                          onSubmit: (reason) => onStatusChange(u.id, "active", reason)
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-[rgba(52,211,153,0.12)] border border-[rgba(52,211,153,0.32)] text-[#34D399] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Activate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyUserId === u.id}
                      onClick={() =>
                        onRequestReason({
                          title: "Suspend User Account",
                          description: `Block ${u.email} (${u.role}) and immediately revoke all active sessions and tokens.`,
                          confirmLabel: "Suspend Account",
                          minLength: 3,
                          destructive: true,
                          onSubmit: (reason) => onStatusChange(u.id, "blocked", reason)
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-[rgba(223,185,91,0.12)] border border-[rgba(223,185,91,0.32)] text-[#DFB95B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>Suspend</span>
                    </button>
                  )
                )}

                {canResetPwd && (
                  <button
                    type="button"
                    disabled={busyUserId === u.id}
                    onClick={() =>
                      onRequestReason({
                        title: "Force Password Reset",
                        description: `Invalidate active sessions and send a single-use password recovery token to ${u.email}.`,
                        confirmLabel: "Send Recovery Token",
                        minLength: 3,
                        onSubmit: (reason) => onForceReset(u.id, u.email, reason)
                      })
                    }
                    className="h-8 px-3 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-[#7BB0FF]" />
                    <span>Force Reset</span>
                  </button>
                )}

                {canRevokeSess && (
                  <button
                    type="button"
                    disabled={busyUserId === u.id}
                    onClick={() =>
                      onRequestReason({
                        title: "Revoke All Sessions",
                        description: `Terminate all active refresh & access sessions for ${u.email}.`,
                        confirmLabel: "Revoke Sessions",
                        minLength: 3,
                        onSubmit: (reason) => onRevokeSessions(u.id, u.email, reason)
                      })
                    }
                    className="h-8 px-3 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5 text-[#A6B4CB]" />
                    <span>Sign Out</span>
                  </button>
                )}

                {canDelete && u.role !== "super_admin" && (
                  <button
                    type="button"
                    disabled={busyUserId === u.id}
                    aria-label={`Delete user ${u.email}`}
                    onClick={() =>
                      onRequestReason({
                        title: "Delete User Account",
                        description: `Permanently delete ${u.email} (${u.role}) and all workspace records. Immutable audit records are retained.`,
                        confirmLabel: "Delete Permanently",
                        minLength: 3,
                        destructive: true,
                        onSubmit: (reason) => onDeleteUser(u.id, u.email, reason)
                      })
                    }
                    className="h-8 w-8 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.32)] text-[#F87171] inline-flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              <span className="text-xs text-[#8494B0]">{isSelf ? "Current actor" : "Restricted"}</span>
            )}
          </div>
        );
      }
    }
  ];

  return (
    <div className="space-y-6">
      <NeuralDataTable
        title="User Directory"
        subtitle={
          piiUnmasked
            ? "Full user directory with unmasked PII (users:pii_read authorized)"
            : "User directory with masked phone PII (least-privilege active)"
        }
        icon={Users}
        rows={users}
        columns={columns}
        rowKey={(u) => u.id}
        pageSize={pageSize}
        totalOverride={total}
        pageOverride={page}
        onPageChange={onPageChange}
        loading={fetchState?.loading}
        error={fetchState?.error}
        errorKind={fetchState?.errorKind}
        onRetry={onRetry}
        searchValue={search}
        onSearchChange={onSearchChange}
        searchPlaceholder="Search name or email..."
        filterSlot={
          <>
            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => onRoleFilterChange(e.target.value)}
              className="h-10 px-3 rounded-xl neural-input text-[13px]"
            >
              <option value="">All Roles</option>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="h-10 px-3 rounded-xl neural-input text-[13px]"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="blocked">Blocked</option>
            </select>
            <select
              aria-label="Filter by last active"
              value={lastActiveFilter}
              onChange={(e) => onLastActiveFilterChange(e.target.value)}
              className="h-10 px-3 rounded-xl neural-input text-[13px]"
            >
              <option value="">Any Activity</option>
              <option value="1">Active Last 24h</option>
              <option value="7">Active Last 7d</option>
              <option value="30">Active Last 30d</option>
            </select>
            <select
              aria-label="Sort users"
              value={sortBy}
              onChange={(e) => onSortByChange(e.target.value)}
              className="h-10 px-3 rounded-xl neural-input text-[13px]"
            >
              <option value="createdAt:desc">Newest Joined</option>
              <option value="lastLogin:desc">Recently Active</option>
              <option value="fullName:asc">Name (A–Z)</option>
              <option value="role:desc">Role</option>
              <option value="accountStatus:asc">Status</option>
            </select>
          </>
        }
        headerActions={
          canExportUsers && onExportUsers ? (
            <>
              <button
                type="button"
                onClick={() =>
                  onRequestReason({
                    title: "Export User Directory (Masked PII)",
                    description: `Export filtered user directory records as CSV with masked phone numbers (${total} matching users).`,
                    confirmLabel: "Export CSV",
                    onSubmit: (reason) => onExportUsers({ includePii: false, reason })
                  })
                }
                className="h-10 px-3.5 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[#7BB0FF]" />
                <span>Export CSV</span>
              </button>
              {canExportPii && (
                <button
                  type="button"
                  onClick={() =>
                    onRequestReason({
                      title: "Export User Directory (Unmasked PII)",
                      description: `Export filtered users including unmasked phone PII (${total} matching users). This access is recorded immutably.`,
                      confirmLabel: "Export Full PII CSV",
                      onSubmit: (reason) => onExportUsers({ includePii: true, reason })
                    })
                  }
                  className="h-10 px-3.5 rounded-xl bg-[rgba(223,185,91,0.12)] border border-[rgba(223,185,91,0.34)] text-[#DFB95B] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV (PII)</span>
                </button>
              )}
            </>
          ) : undefined
        }
      />

      {/* User Detail Modal (Metadata + Counts + Activity only; private resumes/answers excluded) */}
      {(userDetail || userDetailLoading) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="User Account Details"
          className="fixed inset-0 z-50 bg-[#02050E]/78 backdrop-blur-md flex items-center justify-center p-5"
        >
          <div className="w-full max-w-2xl neural-glass rounded-2xl p-6 sm:p-7 space-y-5 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[rgba(186,206,240,0.09)] pb-4">
              <div className="space-y-1">
                <h3 className="text-[17px] font-semibold text-[#F5F7FB]">
                  {userDetail ? userDetail.user.fullName : "Loading Account Details…"}
                </h3>
                {userDetail && (
                  <p className="text-xs font-mono text-[#A6B4CB]">
                    ID: {userDetail.user.id} · {userDetail.user.email}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onCloseUserDetail}
                aria-label="Close user details"
                className="p-1.5 rounded-lg text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {userDetailLoading && !userDetail ? (
              <div className="py-10 flex items-center justify-center gap-2.5 text-[13px] text-[#A6B4CB]">
                <Loader2 className="h-4 w-4 animate-spin text-[#7BB0FF]" />
                <span>Fetching user metadata…</span>
              </div>
            ) : (
              userDetail && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                      <span className="text-[#8494B0] block">Role / Status</span>
                      <span className="font-mono text-[#DFB95B]">{userDetail.user.role}</span> ·{" "}
                      <span className="capitalize text-[#34D399]">{userDetail.user.accountStatus}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                      <span className="text-[#8494B0] block">Security</span>
                      <span className="text-[#F5F7FB]">
                        {userDetail.user.emailVerified ? "Verified" : "Unverified"} ·{" "}
                        {userDetail.user.mfaEnabled ? "MFA On" : "No MFA"}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                      <span className="text-[#8494B0] block">Interviews</span>
                      <span className="font-mono text-[#7BB0FF]">
                        {userDetail.stats.completedInterviews}/{userDetail.stats.interviewsTotal}
                        {userDetail.stats.avgInterviewScore != null
                          ? ` (${userDetail.stats.avgInterviewScore}% avg)`
                          : ""}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                      <span className="text-[#8494B0] block">Resumes / Active Sess</span>
                      <span className="font-mono text-[#F5F7FB]">
                        {userDetail.stats.resumesCount} scans · {userDetail.stats.activeSessionsCount} sess
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#A6B4CB]">
                    <div>Registered: <span className="font-mono text-[#F5F7FB]">{formatDisplayDateTime(userDetail.user.createdAt)}</span></div>
                    <div>Last Login: <span className="font-mono text-[#F5F7FB]">{userDetail.user.lastLogin ? formatDisplayDateTime(userDetail.user.lastLogin) : "Never"}</span></div>
                    <div>Phone: <span className="font-mono text-[#F5F7FB]">{userDetail.user.phoneNumber || "—"}</span></div>
                    <div>Applications / STAR: <span className="font-mono text-[#F5F7FB]">{userDetail.stats.applicationsCount} apps · {userDetail.stats.starStoriesCount} stories</span></div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-medium text-[#A6B4CB]">
                      Recent Account Activity ({userDetail.recentActivities.length})
                    </h4>
                    <div className="divide-y divide-[rgba(186,206,240,0.08)] max-h-48 overflow-y-auto rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.10)] px-4">
                      {userDetail.recentActivities.length === 0 ? (
                        <p className="py-3 text-xs text-[#8494B0]">No recorded account activity.</p>
                      ) : (
                        userDetail.recentActivities.map((act) => (
                          <div key={act.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <span className="font-medium text-[#F5F7FB] block">{act.activityName}</span>
                              <span className="text-[#A6B4CB] truncate block">{act.description}</span>
                            </div>
                            <span className="font-mono text-[#8494B0] shrink-0">
                              {formatDisplayDateTime(act.timestamp)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-[#8494B0]">
                    Private resume text and interview transcripts are withheld here per least-privilege privacy policy.
                  </p>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
