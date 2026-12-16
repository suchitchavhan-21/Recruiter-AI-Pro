import React, { useState } from "react";
import { Shield, UserPlus, UserCog, XCircle, Check, Lock } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, ReasonPromptState, SectionFetchState, SectionStateGate, TableColumn } from "./AdminShared";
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

export interface PermissionMatrixEntryUI {
  key: string;
  module: string;
  description: string;
  critical: boolean;
  restrictedToSuperAdmin: boolean;
  actorCanGrant: boolean;
  grantedRoles: UserRole[];
}

export interface InvitationRowUI {
  id: string;
  email: string;
  targetRole: string;
  invitedByEmail: string;
  status: string;
  expiresAt: string;
  acceptedAt?: string;
  createdAt: string;
}

const INVITABLE_ROLES: Array<{ value: Exclude<UserRole, "candidate">; label: string; rank: number }> = [
  { value: "support_admin", label: "Support Admin", rank: 20 },
  { value: "ai_ops_admin", label: "AI / Operations Admin", rank: 30 },
  { value: "security_auditor", label: "Security Auditor", rank: 40 },
  { value: "platform_admin", label: "Platform Admin", rank: 60 },
  { value: "super_admin", label: "Super Admin", rank: 100 }
];

/**
 * Dedicated Administrator Roster & Onboarding Invitations Section
 */
export function AdminManagersSection({
  currentUser,
  adminUsers,
  invitations,
  fetchState,
  onRetry,
  onCreateInvite,
  onRevokeInvite,
  onRequestReason
}: {
  currentUser: UserProfile;
  adminUsers: AdminUserRow[];
  invitations: InvitationRowUI[];
  fetchState?: SectionFetchState;
  onRetry?: () => void;
  onCreateInvite: (email: string, targetRole: Exclude<UserRole, "candidate">, reason: string) => Promise<void>;
  onRevokeInvite: (id: string, reason?: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, "candidate">>("support_admin");

  const canInvite = hasAdminPermission(currentUser, "admin:invite");
  const actorRank = INVITABLE_ROLES.find((r) => r.value === currentUser.role)?.rank ?? 0;
  const allowedInviteRoles = INVITABLE_ROLES.filter((r) =>
    currentUser.role === "super_admin" ? true : r.rank < actorRank
  );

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
      key: "accountStatus",
      label: "Status",
      sortable: true,
      sortValue: (u) => u.accountStatus,
      render: (u) => (
        <span
          className={`text-xs font-medium capitalize ${
            u.accountStatus === "active" ? "text-[#34D399]" : "text-[#F87171]"
          }`}
        >
          {u.accountStatus}
        </span>
      )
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
      render: (i) => (
        <div className="space-y-0.5">
          <span className="text-[13px] text-[#F5F7FB] block">{i.email}</span>
          <span className="text-[11px] text-[#8494B0]">Invited by {i.invitedByEmail}</span>
        </div>
      )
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
      render: (i) => (
        <span
          className={`text-xs capitalize font-medium ${
            i.status === "accepted"
              ? "text-[#34D399]"
              : i.status === "pending"
                ? "text-[#DFB95B]"
                : "text-[#8494B0]"
          }`}
        >
          {i.status}
        </span>
      )
    },
    {
      key: "expiresAt",
      label: "Expires / Accepted",
      sortable: true,
      sortValue: (i) => i.expiresAt,
      render: (i) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {i.acceptedAt ? `Accepted ${formatDisplayDateTime(i.acceptedAt)}` : formatDisplayDateTime(i.expiresAt)}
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
            onClick={() =>
              onRequestReason({
                title: "Revoke Administrator Invitation",
                description: `Invalidate pending single-use invitation for ${i.email} (${i.targetRole}).`,
                confirmLabel: "Revoke Invitation",
                minLength: 3,
                destructive: true,
                onSubmit: (reason) => onRevokeInvite(i.id, reason)
              })
            }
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
    <SectionStateGate
      state={fetchState}
      hasData={adminUsers.length > 0 || invitations.length > 0 || Boolean(fetchState?.loaded)}
      loadingLabel="Loading administrator roster & invitations…"
      onRetry={onRetry}
    >
      <div className="space-y-8 neural-enter">
        <NeuralDataTable
          title="Privileged Administrators"
          subtitle="Active administrative accounts provisioned through controlled bootstrap or single-use invitations"
          icon={UserCog}
          rows={adminUsers}
          columns={adminColumns}
          rowKey={(u) => u.id}
          loading={fetchState?.loading}
          error={fetchState?.error}
          onRetry={onRetry}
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
                  {allowedInviteRoles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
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
              subtitle="Issued single-use administrator onboarding invitations and expiry status"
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
    </SectionStateGate>
  );
}

/**
 * RBAC Role Definitions, Interactive Permission Editor & Full Permission Matrix
 */
export function AdminRolesSection({
  currentUser,
  roles,
  permissionCatalog,
  permissionMatrix,
  fetchState,
  onRetry,
  onSaveRolePermissions,
  onRequestReason
}: {
  currentUser: UserProfile;
  roles: RoleRecordUI[];
  permissionCatalog: PermissionMetaUI[];
  permissionMatrix?: PermissionMatrixEntryUI[];
  fetchState?: SectionFetchState;
  onRetry?: () => void;
  onSaveRolePermissions: (roleKey: UserRole, permissions: string[], reason: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [selectedRoleKey, setSelectedRoleKey] = useState<UserRole>("platform_admin");
  const [draftPermissions, setDraftPermissions] = useState<Record<string, string[]>>({});
  const [viewMode, setViewMode] = useState<"editor" | "matrix">("editor");

  const canAssign = hasAdminPermission(currentUser, "roles:assign");
  const activeRole = roles.find((r) => r.key === selectedRoleKey) || roles[0];
  const activePerms = activeRole ? (draftPermissions[activeRole.key] ?? activeRole.permissions) : [];

  const isRoleEditable = Boolean(
    canAssign &&
      currentUser.role === "super_admin" &&
      activeRole &&
      activeRole.key !== "candidate" &&
      activeRole.key !== "super_admin"
  );

  const canActorGrantPerm = (perm: PermissionMetaUI): boolean => {
    if (currentUser.role === "super_admin") return true;
    if (perm.critical) return false;
    return (currentUser.permissions || []).includes(perm.key);
  };

  const togglePerm = (perm: PermissionMetaUI) => {
    if (!activeRole || !isRoleEditable || perm.key === "admin:access" || !canActorGrantPerm(perm)) return;
    const exists = activePerms.includes(perm.key);
    const next = exists ? activePerms.filter((p) => p !== perm.key) : [...activePerms, perm.key];
    setDraftPermissions((prev) => ({ ...prev, [activeRole.key]: next }));
  };

  const adminRoleColumns = roles.filter((r) => r.key !== "candidate");

  return (
    <SectionStateGate
      state={fetchState}
      hasData={roles.length > 0}
      loadingLabel="Loading RBAC roles and permission matrix…"
      onRetry={onRetry}
    >
      <div className="space-y-6 neural-enter">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] text-[#A6B4CB]">
            Critical permissions are restricted to Super Admin assignment; non-Super-Admins cannot modify admin role definitions or grant unheld permissions.
          </p>
          <div className="inline-flex rounded-xl border border-[rgba(186,206,240,0.14)] p-1 bg-[#050914]">
            <button
              type="button"
              onClick={() => setViewMode("editor")}
              className={`h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === "editor" ? "neural-btn-primary" : "text-[#A6B4CB] hover:text-[#F5F7FB]"
              }`}
            >
              Role Inspector
            </button>
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer ${
                viewMode === "matrix" ? "neural-btn-primary" : "text-[#A6B4CB] hover:text-[#F5F7FB]"
              }`}
            >
              Full Matrix
            </button>
          </div>
        </div>

        {viewMode === "matrix" ? (
          <div className="neural-data-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[rgba(186,206,240,0.09)] bg-[rgba(5,9,20,0.55)]">
                    <th className="py-3.5 px-5 text-xs font-medium text-[#8494B0]">Permission</th>
                    <th className="py-3.5 px-4 text-xs font-medium text-[#8494B0]">Tier / Grant Rule</th>
                    {adminRoleColumns.map((r) => (
                      <th key={r.key} className="py-3.5 px-4 text-xs font-medium text-[#F5F7FB] text-center whitespace-nowrap">
                        {r.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[rgba(186,206,240,0.07)]">
                  {permissionCatalog.map((perm) => {
                    const matrixRow = permissionMatrix?.find((m) => m.key === perm.key);
                    const restricted = matrixRow?.restrictedToSuperAdmin ?? Boolean(perm.critical);
                    return (
                      <tr key={perm.key} className="hover:bg-[rgba(59,130,246,0.05)]">
                        <td className="py-3 px-5">
                          <span className="font-mono text-xs text-[#F5F7FB] block">{perm.key}</span>
                          <span className="text-[11px] text-[#8494B0]">{perm.description}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {restricted ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-md neural-gold-pill">
                              <Lock className="h-3 w-3" />
                              Super Admin Only
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md neural-blue-pill">
                              Standard
                            </span>
                          )}
                        </td>
                        {adminRoleColumns.map((r) => {
                          const has = r.permissions.includes(perm.key);
                          return (
                            <td key={r.key} className="py-3 px-4 text-center">
                              {has ? (
                                <Check className="h-4 w-4 text-[#34D399] inline-block" aria-label="Granted" />
                              ) : (
                                <span className="text-xs text-[#65748e]">—</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 neural-glass-card rounded-2xl p-6 sm:p-7 space-y-5">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
                <Shield className="h-4.5 w-4.5 text-[#7BB0FF]" />
                <span>RBAC Roles ({roles.length})</span>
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
                        {activeRole.name}{" "}
                        <span className="text-xs font-mono font-normal text-[#8494B0]">({activeRole.key})</span>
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
                      const permEditable = isRoleEditable && perm.key !== "admin:access" && canActorGrantPerm(perm);
                      return (
                        <button
                          key={perm.key}
                          type="button"
                          disabled={!permEditable}
                          onClick={() => togglePerm(perm)}
                          className={`p-3.5 rounded-xl border text-left transition-all space-y-1 ${
                            granted
                              ? "bg-[rgba(52,211,153,0.07)] border-[rgba(52,211,153,0.32)]"
                              : "bg-[rgba(5,9,20,0.45)] border-[rgba(186,206,240,0.08)] opacity-65"
                          } ${permEditable ? "cursor-pointer hover:border-[rgba(123,176,255,0.42)]" : "cursor-default"}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-[#F5F7FB]">{perm.key}</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {perm.critical && (
                                <span className="text-[10px] font-mono text-[#DFB95B]">CRITICAL</span>
                              )}
                              {granted && <Check className="h-3.5 w-3.5 text-[#34D399]" />}
                            </div>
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
        )}
      </div>
    </SectionStateGate>
  );
}
