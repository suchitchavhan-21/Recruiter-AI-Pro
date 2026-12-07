import React, { useState } from "react";
import { Users, Search, Ban, UserCheck, Trash2, KeyRound, LogOut, Shield } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, ReasonPromptState } from "./AdminShared";

export interface AdminUserRow {
  id: string;
  fullName: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
  roleTitle?: string;
  accountStatus: "active" | "inactive" | "blocked";
  emailVerified: boolean;
  mfaEnabled?: boolean;
  passwordResetRequired?: boolean;
  createdAt: string;
  lastLogin?: string | null;
}

const ASSIGNABLE_ROLES: Array<{ value: UserRole; label: string }> = [
  { value: "candidate", label: "Candidate" },
  { value: "support_admin", label: "Support Admin" },
  { value: "ai_ops_admin", label: "AI / Operations Admin" },
  { value: "security_auditor", label: "Security Auditor" },
  { value: "platform_admin", label: "Platform Admin" },
  { value: "super_admin", label: "Super Admin" }
];

export function AdminUsersSection({
  currentUser,
  users,
  total,
  piiUnmasked,
  search,
  roleFilter,
  statusFilter,
  busyUserId,
  onSearchChange,
  onRoleFilterChange,
  onStatusFilterChange,
  onStatusChange,
  onForceReset,
  onRevokeSessions,
  onAssignRole,
  onDeleteUser,
  onRequestReason
}: {
  currentUser: UserProfile;
  users: AdminUserRow[];
  total: number;
  piiUnmasked: boolean;
  search: string;
  roleFilter: string;
  statusFilter: string;
  busyUserId: string | null;
  onSearchChange: (val: string) => void;
  onRoleFilterChange: (val: string) => void;
  onStatusFilterChange: (val: string) => void;
  onStatusChange: (userId: string, status: "active" | "inactive" | "blocked") => Promise<void>;
  onForceReset: (userId: string, email: string, reason: string) => Promise<void>;
  onRevokeSessions: (userId: string, email: string, reason: string) => Promise<void>;
  onAssignRole: (userId: string, email: string, role: UserRole, reason: string) => Promise<void>;
  onDeleteUser: (userId: string, email: string, reason: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [roleTargets, setRoleTargets] = useState<Record<string, UserRole>>({});

  const canSuspend = hasAdminPermission(currentUser, "users:suspend");
  const canDelete = hasAdminPermission(currentUser, "users:delete");
  const canResetPwd = hasAdminPermission(currentUser, "users:reset_password");
  const canRevokeSess = hasAdminPermission(currentUser, "sessions:revoke");
  const canAssignRole = hasAdminPermission(currentUser, "roles:assign");

  const canManageTarget = (targetRole: UserRole) => {
    if (currentUser.role === "super_admin") return targetRole !== "super_admin";
    if (currentUser.role === "platform_admin" || currentUser.role === "support_admin") {
      return targetRole === "candidate";
    }
    return false;
  };

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--accent-ink)]" />
          <h3 className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
            Registered Accounts ({total})
          </h3>
          {!piiUnmasked && (
            <span className="px-2 py-0.5 rounded bg-[var(--bg-app)] border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--text-muted)]">
              Phone PII Masked
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name or email"
              className="h-9 pl-8 pr-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => onRoleFilterChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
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
            className="h-9 px-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>
      </div>

      <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1">
        {users.map((u) => {
          const isSelf = u.id === currentUser.id;
          const allowedOnTarget = !isSelf && canManageTarget(u.role);
          const pendingRole = roleTargets[u.id] ?? u.role;

          return (
            <div
              key={u.id}
              className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-[var(--text-primary)] truncate">{u.fullName}</span>
                  <span className="px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)] text-xs font-mono">
                    {u.role}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-mono border bg-[var(--bg-card)] ${
                      u.accountStatus === "active"
                        ? "border-[var(--positive)]/40 text-[var(--positive)]"
                        : "border-[var(--negative)]/40 text-[var(--negative)]"
                    }`}
                  >
                    {u.accountStatus}
                  </span>
                  {u.mfaEnabled && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--positive)]/35 text-[var(--positive)] text-[11px] font-mono">
                      MFA On
                    </span>
                  )}
                  {u.passwordResetRequired && (
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--warning)]/40 text-[var(--warning)] text-[11px] font-mono">
                      Reset Required
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)] font-mono truncate">
                  {u.email}
                  {u.phoneNumber ? ` · ${u.phoneNumber}` : ""}
                </p>
                <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  Joined {formatDisplayDateTime(u.createdAt)}
                  {u.lastLogin ? ` · Last login ${formatDisplayDateTime(u.lastLogin)}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canAssignRole && !isSelf && (
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`Select role for ${u.email}`}
                      value={pendingRole}
                      onChange={(e) =>
                        setRoleTargets((prev) => ({ ...prev, [u.id]: e.target.value as UserRole }))
                      }
                      className="h-8 px-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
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
                        className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--accent)]/50 text-[var(--accent-ink)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>Apply</span>
                      </button>
                    )}
                  </div>
                )}

                {canSuspend && allowedOnTarget && (
                  u.accountStatus !== "active" ? (
                    <button
                      type="button"
                      disabled={busyUserId === u.id}
                      onClick={() => onStatusChange(u.id, "active")}
                      className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--positive)]/40 text-[var(--positive)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Activate</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyUserId === u.id}
                      onClick={() => onStatusChange(u.id, "blocked")}
                      className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--warning)]/40 text-[var(--warning)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>Suspend</span>
                    </button>
                  )
                )}

                {canResetPwd && allowedOnTarget && (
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
                    className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-strong)] text-[var(--text-primary)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Force Reset</span>
                  </button>
                )}

                {canRevokeSess && allowedOnTarget && (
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
                    className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--border-strong)] text-[var(--text-secondary)] text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}

                {canDelete && allowedOnTarget && (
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
                    className="p-1.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] border border-[var(--negative)]/40 text-[var(--negative)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {users.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] font-mono">No matching accounts returned.</p>
        )}
      </div>
    </div>
  );
}
