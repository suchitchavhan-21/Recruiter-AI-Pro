import React, { useState } from "react";
import { Users, Ban, UserCheck, Trash2, KeyRound, LogOut, Shield } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, ReasonPromptState, TableColumn } from "./AdminShared";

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
  loading,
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
  loading?: boolean;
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

  const columns: TableColumn<AdminUserRow>[] = [
    {
      key: "fullName",
      label: "User",
      sortable: true,
      sortValue: (u) => u.fullName.toLowerCase(),
      render: (u) => (
        <div className="min-w-[180px]">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[#F4F7FC]">{u.fullName}</span>
            {u.mfaEnabled && (
              <span className="px-1.5 py-0.5 rounded bg-[rgba(52,211,153,0.12)] border border-[rgba(52,211,153,0.3)] text-[#34D399] text-[10px] font-mono">
                MFA
              </span>
            )}
          </div>
          <p className="text-[11px] font-mono text-[#A2AEC1]">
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
        const pendingRole = roleTargets[u.id] ?? u.role;
        if (canAssignRole && !isSelf) {
          return (
            <div className="flex items-center gap-1.5">
              <select
                aria-label={`Select role for ${u.email}`}
                value={pendingRole}
                onChange={(e) =>
                  setRoleTargets((prev) => ({ ...prev, [u.id]: e.target.value as UserRole }))
                }
                className="h-8 px-2 rounded-lg neural-input text-xs"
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
                  className="h-8 px-2.5 rounded-lg neural-btn-primary text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Shield className="h-3 w-3" />
                  <span>Apply</span>
                </button>
              )}
            </div>
          );
        }
        return (
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
              u.role === "candidate" ? "neural-blue-pill" : "neural-gold-pill"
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
        <div className="flex flex-col gap-1">
          <span
            className={`inline-flex w-fit px-2 py-0.5 rounded-full text-[11px] font-mono border ${
              u.accountStatus === "active"
                ? "bg-[rgba(52,211,153,0.12)] border-[rgba(52,211,153,0.34)] text-[#34D399]"
                : "bg-[rgba(248,113,113,0.12)] border-[rgba(248,113,113,0.34)] text-[#F87171]"
            }`}
          >
            {u.accountStatus}
          </span>
          {u.passwordResetRequired && (
            <span className="text-[10px] font-mono text-[#E5C158]">Reset Pending</span>
          )}
        </div>
      )
    },
    {
      key: "createdAt",
      label: "Joined",
      sortable: true,
      sortValue: (u) => u.createdAt,
      render: (u) => (
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(u.createdAt)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (u) => {
        const isSelf = u.id === currentUser.id;
        const allowedOnTarget = !isSelf && canManageTarget(u.role);
        if (!allowedOnTarget) {
          return <span className="text-[11px] font-mono text-[#6E7F9B]">{isSelf ? "Current Actor" : "Restricted"}</span>;
        }
        return (
          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
            {canSuspend && (
              u.accountStatus !== "active" ? (
                <button
                  type="button"
                  disabled={busyUserId === u.id}
                  onClick={() => onStatusChange(u.id, "active")}
                  className="h-8 px-2.5 rounded-lg bg-[rgba(52,211,153,0.12)] border border-[rgba(52,211,153,0.34)] text-[#34D399] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Activate</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyUserId === u.id}
                  onClick={() => onStatusChange(u.id, "blocked")}
                  className="h-8 px-2.5 rounded-lg bg-[rgba(229,193,88,0.12)] border border-[rgba(229,193,88,0.34)] text-[#E5C158] text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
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
                className="h-8 px-2.5 rounded-lg neural-btn-secondary text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#60A5FA]" />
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
                className="h-8 px-2.5 rounded-lg neural-btn-secondary text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 text-[#A2AEC1]" />
                <span>Sign Out</span>
              </button>
            )}

            {canDelete && (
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
                className="p-1.5 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      }
    }
  ];

  return (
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
      totalOverride={total > users.length ? total : undefined}
      loading={loading}
      searchValue={search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Search name or email..."
      filterSlot={
        <>
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => onRoleFilterChange(e.target.value)}
            className="h-9 px-2.5 rounded-xl neural-input text-xs"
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
            className="h-9 px-2.5 rounded-xl neural-input text-xs"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </select>
        </>
      }
    />
  );
}
