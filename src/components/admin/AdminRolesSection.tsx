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
        <div>
          <span className="font-medium text-[#F4F7FC]">{u.fullName}</span>
          <p className="text-[11px] font-mono text-[#A2AEC1]">{u.email}</p>
        </div>
      )
    },
    {
      key: "role",
      label: "Assigned Role",
      sortable: true,
      sortValue: (u) => u.role,
      render: (u) => <span className="px-2 py-0.5 rounded-full text-[11px] font-mono neural-gold-pill">{u.role}</span>
    },
    {
      key: "mfaEnabled",
      label: "MFA Status",
      sortable: true,
      sortValue: (u) => (u.mfaEnabled ? 1 : 0),
      render: (u) => (
        <span
          className={`px-2 py-0.5 rounded-full text-[11px] font-mono border ${
            u.mfaEnabled
              ? "bg-[rgba(52,211,153,0.12)] border-[rgba(52,211,153,0.34)] text-[#34D399]"
              : "bg-[rgba(229,193,88,0.12)] border-[rgba(229,193,88,0.34)] text-[#E5C158]"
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
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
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
      render: (i) => <span className="font-mono text-[#F4F7FC]">{i.email}</span>
    },
    {
      key: "targetRole",
      label: "Target Role",
      sortable: true,
      sortValue: (i) => i.targetRole,
      render: (i) => <span className="px-2 py-0.5 rounded-full text-[11px] font-mono neural-blue-pill">{i.targetRole}</span>
    },
    {
      key: "status",
      label: "Status",
      sortable: true,
      sortValue: (i) => i.status,
      render: (i) => <span className="font-mono text-xs text-[#A2AEC1]">{i.status}</span>
    },
    {
      key: "expiresAt",
      label: "Expires",
      sortable: true,
      sortValue: (i) => i.expiresAt,
      render: (i) => (
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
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
            className="h-8 px-2.5 rounded-lg bg-[rgba(248,113,113,0.12)] border border-[rgba(248,113,113,0.34)] text-[#F87171] text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>Revoke</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-[#6E7F9B]">—</span>
        )
    }
  ];

  return (
    <div className="space-y-6 neural-enter">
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
        <div className="neural-glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <UserPlus className="h-4.5 w-4.5 text-[#E5C158]" />
            <div>
              <h3 className="text-sm font-medium text-[#F4F7FC]">Invite New Administrator</h3>
              <p className="text-xs text-[#A2AEC1]">
                Issues a 24-hour single-use SHA-256 invitation link requiring MFA step-up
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
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="operator@company.com"
              className="flex-1 h-10 px-3.5 rounded-xl neural-input text-xs"
            />
            <select
              aria-label="Target admin role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, "candidate">)}
              className="h-10 px-3 rounded-xl neural-input text-xs"
            >
              <option value="support_admin">Support Admin</option>
              <option value="ai_ops_admin">AI / Operations Admin</option>
              <option value="security_auditor">Security Auditor</option>
              <option value="platform_admin">Platform Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button type="submit" className="h-10 px-5 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer">
              Invite Admin
            </button>
          </form>

          <NeuralDataTable
            title="Invitation Ledger"
            icon={UserPlus}
            rows={invitations}
            columns={inviteColumns}
            rowKey={(i) => i.id}
            pageSize={6}
            emptyMessage="No administrator invitations issued yet."
          />
        </div>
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
      <div className="lg:col-span-5 neural-glass-card rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-medium text-[#F4F7FC] flex items-center gap-2">
          <Shield className="h-4 w-4 text-[#60A5FA]" />
          <span>RBAC Roles Matrix ({roles.length})</span>
        </h3>
        <div className="space-y-2.5">
          {roles.map((r) => {
            const selected = activeRole?.key === r.key;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => setSelectedRoleKey(r.key)}
                className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                  selected
                    ? "bg-[rgba(59,130,246,0.16)] border-[rgba(96,165,250,0.48)]"
                    : "bg-[rgba(5,9,20,0.52)] border-[rgba(148,179,232,0.12)] hover:border-[rgba(148,179,232,0.28)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#F4F7FC]">{r.name}</span>
                  <span className="text-[11px] font-mono text-[#E5C158] tabular-nums">
                    {r.permissions.length} perms · rank {r.rank}
                  </span>
                </div>
                <p className="text-[11px] text-[#A2AEC1] mt-1 line-clamp-2">{r.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="lg:col-span-7 neural-data-surface rounded-2xl p-5 space-y-4">
        {activeRole ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(148,179,232,0.12)] pb-3">
              <div>
                <h4 className="text-sm font-medium text-[#F4F7FC]">
                  {activeRole.name} ({activeRole.key})
                </h4>
                <p className="text-xs text-[#A2AEC1] mt-0.5">{activeRole.description}</p>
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
                  className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer"
                >
                  Save Permission Set
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[500px] overflow-y-auto pr-1">
              {permissionCatalog.map((perm) => {
                const granted = activePerms.includes(perm.key);
                return (
                  <button
                    key={perm.key}
                    type="button"
                    disabled={!isRoleEditable || perm.key === "admin:access"}
                    onClick={() => togglePerm(perm.key)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      granted
                        ? "bg-[rgba(52,211,153,0.08)] border-[rgba(52,211,153,0.34)]"
                        : "bg-[rgba(5,9,20,0.48)] border-[rgba(148,179,232,0.10)] opacity-60"
                    } ${isRoleEditable && perm.key !== "admin:access" ? "cursor-pointer hover:border-[rgba(96,165,250,0.45)]" : "cursor-default"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[#F4F7FC]">{perm.key}</span>
                      {granted && <Check className="h-3.5 w-3.5 text-[#34D399] shrink-0" />}
                    </div>
                    <p className="text-[11px] text-[#A2AEC1] mt-1">{perm.description}</p>
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <p className="text-xs text-[#6E7F9B] font-mono">Select a role to inspect permissions.</p>
        )}
      </div>
    </div>
  );
}
