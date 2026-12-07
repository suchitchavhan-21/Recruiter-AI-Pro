import React, { useState } from "react";
import { Shield, UserPlus, UserCog, XCircle, Check } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, ReasonPromptState, TableColumn } from "./AdminShared";
import { AdminUserRow } from "./AdminUsersSection";

export interface RoleRecordUI {
  key: UserRole;
  name: string;
  description: string;
  rank: number;
  permissions: string[];
}

export interface PermissionMetaUI {
  key: string;
  module: string;
  description: string;
  critical?: boolean;
}

export interface InvitationRowUI {
  id: string;
  email: string;
  targetRole: string;
  invitedByEmail: string;
  status: string;
  expiresAt: string;
  createdAt: string;
}

/**
 * Dedicated Administrator Roster & Onboarding Invitations Section
 */
export function AdminManagersSection({
  currentUser,
  users,
  invitations,
  onCreateInvite,
  onRevokeInvite,
  onRequestReason
}: {
  currentUser: UserProfile;
  users: AdminUserRow[];
  invitations: InvitationRowUI[];
  onCreateInvite: (email: string, targetRole: Exclude<UserRole, "candidate">, reason: string) => Promise<void>;
  onRevokeInvite: (id: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, "candidate">>("support_admin");

  const canInvite = hasAdminPermission(currentUser, "admin:invite");
  const adminUsers = users.filter((u) => u.role !== "candidate");

  const adminColumns: TableColumn<AdminUserRow>[] = [
    {
      key: "fullName",
      label: "Administrator",
      sortable: true,
      sortValue: (u) => u.fullName,
      render: (u) => (
        <div className="space-y-0.5">
          <span className="font-medium text-[#F5F7FB] text-[13.5px]">{u.fullName}</span>
          <p className="text-xs text-[#A6B4CB]">{u.email}</p>
        </div>
      )
    },
    {
      key: "role",
      label: "Assigned Role",
      sortable: true,
      sortValue: (u) => u.role,
      render: (u) => <span className="text-xs font-mono text-[#DFB95B]">{u.role}</span>
    },
    {
      key: "mfaEnabled",
      label: "MFA Status",
      sortable: true,
      sortValue: (u) => (u.mfaEnabled ? 1 : 0),
      render: (u) => (
        <span
          className={`text-xs font-medium ${
            u.mfaEnabled ? "text-[#34D399]" : "text-[#DFB95B]"
          }`}
        >
          {u.mfaEnabled ? "TOTP Enabled" : "Not Enrolled"}
        </span>
      )
    },
    {
      key: "lastLogin",
      label: "Last Login",
      sortable: true,
      sortValue: (u) => u.lastLogin || "",
      render: (u) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {u.lastLogin ? formatDisplayDateTime(u.lastLogin) : "Never"}
        </span>
      )
    }
  ];

  const inviteColumns: TableColumn<InvitationRowUI>[] = [
    {
      key: "email",
      label: "Recipient",
      sortable: true,
      sortValue: (i) => i.email,
      render: (i) => <span className="text-[13px] text-[#F5F7FB]">{i.email}</span>
    },
    {
      key: "targetRole",
      label: "Target Role",
      sortable: true,
      sortValue: (i) => i.targetRole,
      render: (i) => <span className="text-xs font-mono text-[#7BB0FF]">{i.targetRole}</span>
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      sortValue: (i) => i.status,
      render: (i) => <span className="text-xs text-[#A6B4CB] capitalize">{i.status}</span>
    },
    {
      key: "expiresAt",
      label: "Expires",
      sortable: true,
      sortValue: (i) => i.expiresAt,
      render: (i) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(i.expiresAt)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Actions",
      align: "right",
      render: (i) =>
        i.status === "pending" && canInvite ? (
          <button
            type="button"
            onClick={() => onRevokeInvite(i.id)}
            className="h-8 px-3 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.32)] text-[#F87171] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Revoke</span>
          </button>
        ) : (
          <span className="text-xs text-[#8494B0]">—</span>
        )
    }
  ];

  return (
    <div className="space-y-8 neural-enter">
      <NeuralDataTable
        title="Privileged Administrators"
        subtitle="Active administrative accounts provisioned through controlled bootstrap or single-use invitations"
        icon={UserCog}
        rows={adminUsers}
        columns={adminColumns}
        rowKey={(u) => u.id}
        emptyMessage="No administrator accounts visible."
      />

      {canInvite && (
        <>
          <div className="neural-glass-card rounded-2xl p-6 sm:p-7 space-y-5">
            <div className="flex items-start gap-3">
              <UserPlus className="h-5 w-5 text-[#DFB95B] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[#F5F7FB]">Invite New Administrator</h3>
                <p className="text-[13px] text-[#A6B4CB]">
                  Issues a 24-hour single-use SHA-256 invitation link requiring MFA step-up.
                </p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inviteEmail.trim()) return;
                onRequestReason({
                  title: "Issue Administrator Invitation",
                  description: `Create a single-use 24-hour invitation for ${inviteEmail} as ${inviteRole}.`,
                  confirmLabel: "Send Invitation",
                  minLength: 3,
                  onSubmit: async (reason) => {
                    await onCreateInvite(inviteEmail.trim(), inviteRole, reason);
                    setInviteEmail("");
                  }
                });
              }}
              className="flex flex-col lg:flex-row gap-3"
            >
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="operator@company.com"
                className="flex-1 min-w-0 h-11 px-3.5 rounded-xl neural-input text-[13.5px]"
              />
              <select
                aria-label="Target admin role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, "candidate">)}
                className="h-11 min-w-0 px-3.5 rounded-xl neural-input text-[13.5px]"
              >
                <option value="support_admin">Support Admin</option>
                <option value="ai_ops_admin">AI / Operations Admin</option>
                <option value="security_auditor">Security Auditor</option>
                <option value="platform_admin">Platform Admin</option>
                <option value="super_admin">Super Admin</option>
              </select>
              <button
                type="submit"
                className="h-11 px-5 rounded-xl neural-btn-primary text-[13.5px] font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                Invite Admin
              </button>
            </form>
          </div>

          <NeuralDataTable
            title="Invitation Ledger"
            subtitle="Issued administrator onboarding invitations and expiry status"
            icon={UserPlus}
            rows={invitations}
            columns={inviteColumns}
            rowKey={(i) => i.id}
            pageSize={6}
            emptyMessage="No administrator invitations issued yet."
          />
        </>
      )}
    </div>
  );
}

/**
 * RBAC Role Definitions & Interactive Permission Matrix
 */
export function AdminRolesSection({
  currentUser,
  roles,
  permissionCatalog,
  onSaveRolePermissions,
  onRequestReason
}: {
  currentUser: UserProfile;
  roles: RoleRecordUI[];
  permissionCatalog: PermissionMetaUI[];
  onSaveRolePermissions: (roleKey: UserRole, permissions: string[], reason: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [selectedRoleKey, setSelectedRoleKey] = useState<UserRole>("platform_admin");
  const [draftPermissions, setDraftPermissions] = useState<Record<string, string[]>>({});

  const canAssign = hasAdminPermission(currentUser, "roles:assign");
  const activeRole = roles.find((r) => r.key === selectedRoleKey) || roles[0];
  const activePerms = activeRole ? (draftPermissions[activeRole.key] ?? activeRole.permissions) : [];
  const isRoleEditable = Boolean(
    canAssign && activeRole && activeRole.key !== "candidate" && activeRole.key !== "super_admin"
  );

  const togglePerm = (permKey: string) => {
    if (!activeRole || !isRoleEditable || permKey === "admin:access") return;
    const exists = activePerms.includes(permKey);
    const next = exists ? activePerms.filter((p) => p !== permKey) : [...activePerms, permKey];
    setDraftPermissions((prev) => ({ ...prev, [activeRole.key]: next }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 neural-enter">
      <div className="lg:col-span-5 neural-glass-card rounded-2xl p-6 sm:p-7 space-y-5">
        <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
          <Shield className="h-4.5 w-4.5 text-[#7BB0FF]" />
          <span>RBAC Roles Matrix ({roles.length})</span>
        </h3>
        <div className="space-y-3">
          {roles.map((r) => {
            const selected = activeRole?.key === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => setSelectedRoleKey(r.key)}
                className={`w-full text-left p-4 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                  selected
                    ? "bg-[rgba(59,130,246,0.14)] border-[rgba(123,176,255,0.42)]"
                    : "bg-[rgba(5,9,20,0.48)] border-[rgba(186,206,240,0.09)] hover:border-[rgba(186,206,240,0.22)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[#F5F7FB]">{r.name}</span>
                  <span className="text-xs font-mono text-[#DFB95B] tabular-nums">
                    {r.permissions.length} perms · rank {r.rank}
                  </span>
                </div>
                <p className="text-xs text-[#A6B4CB] line-clamp-2 leading-relaxed">{r.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-7 neural-data-surface rounded-2xl p-6 sm:p-7 space-y-5">
        {activeRole ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(186,206,240,0.09)] pb-4">
              <div className="space-y-1">
                <h4
                  className="text-[16px] font-semibold text-[#F5F7FB]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {activeRole.name} <span className="text-xs font-mono font-normal text-[#8494B0]">({activeRole.key})</span>
                </h4>
                <p className="text-[13px] text-[#A6B4CB]">{activeRole.description}</p>
              </div>
              {isRoleEditable && (
                <button
                  type="button"
                  onClick={() =>
                    onRequestReason({
                      title: `Update ${activeRole.name} Permissions`,
                      description: `Persist ${activePerms.length} permissions for ${activeRole.key}.`,
                      confirmLabel: "Save Permissions",
                      onSubmit: (reason) => onSaveRolePermissions(activeRole.key, activePerms, reason)
                    })
                  }
                  className="h-10 px-4 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  Save Permission Set
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
              {permissionCatalog.map((perm) => {
                const granted = activePerms.includes(perm.key);
                return (
                  <button
                    key={perm.key}
                    type="button"
                    disabled={!isRoleEditable || perm.key === "admin:access"}
                    onClick={() => togglePerm(perm.key)}
                    className={`p-3.5 rounded-xl border text-left transition-all space-y-1 ${
                      granted
                        ? "bg-[rgba(52,211,153,0.07)] border-[rgba(52,211,153,0.32)]"
                        : "bg-[rgba(5,9,20,0.45)] border-[rgba(186,206,240,0.08)] opacity-65"
                    } ${isRoleEditable && perm.key !== "admin:access" ? "cursor-pointer hover:border-[rgba(123,176,255,0.42)]" : "cursor-default"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[#F5F7FB]">{perm.key}</span>
                      {granted && <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#A6B4CB] leading-relaxed">{perm.description}</p>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-[13px] text-[#8494B0]">Select a role to inspect permissions.</p>
        )}
      </div>
    </div>
  );
}
