import React, { useState } from "react";
import { Shield, UserPlus, XCircle, Check } from "lucide-react";
import { UserProfile, UserRole } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, ReasonPromptState } from "./AdminShared";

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

export function AdminRolesSection({
  currentUser,
  roles,
  permissionCatalog,
  invitations,
  onSaveRolePermissions,
  onCreateInvite,
  onRevokeInvite,
  onRequestReason
}: {
  currentUser: UserProfile;
  roles: RoleRecordUI[];
  permissionCatalog: PermissionMetaUI[];
  invitations: InvitationRowUI[];
  onSaveRolePermissions: (roleKey: UserRole, permissions: string[], reason: string) => Promise<void>;
  onCreateInvite: (email: string, targetRole: Exclude<UserRole, "candidate">, reason: string) => Promise<void>;
  onRevokeInvite: (id: string) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [selectedRoleKey, setSelectedRoleKey] = useState<UserRole>("platform_admin");
  const [draftPermissions, setDraftPermissions] = useState<Record<string, string[]>>({});
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Exclude<UserRole, "candidate">>("support_admin");

  const canAssign = hasAdminPermission(currentUser, "roles:assign");
  const canInvite = hasAdminPermission(currentUser, "admin:invite");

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
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>RBAC Roles Matrix ({roles.length})</span>
          </h3>
          <div className="space-y-2">
            {roles.map((r) => {
              const selected = activeRole?.key === r.key;
              return (
                <button
                  key={r.key}
                  type="button"
                  onClick={() => setSelectedRoleKey(r.key)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    selected
                      ? "bg-[var(--bg-raised)] border-[var(--accent)]/60"
                      : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text-primary)]">{r.name}</span>
                    <span className="text-[11px] font-mono text-[var(--accent-ink)]">
                      {r.permissions.length} perms · rank {r.rank}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">{r.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          {activeRole ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-medium text-[var(--text-primary)]">
                    {activeRole.name} ({activeRole.key})
                  </h4>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">{activeRole.description}</p>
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
                    className="h-8 px-3 rounded-lg btn-primary text-xs font-medium cursor-pointer"
                  >
                    Save Permission Set
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
                {permissionCatalog.map((perm) => {
                  const granted = activePerms.includes(perm.key);
                  return (
                    <button
                      key={perm.key}
                      type="button"
                      disabled={!isRoleEditable || perm.key === "admin:access"}
                      onClick={() => togglePerm(perm.key)}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        granted
                          ? "bg-[var(--bg-app)] border-[var(--positive)]/40"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] opacity-65"
                      } ${isRoleEditable && perm.key !== "admin:access" ? "cursor-pointer" : "cursor-default"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[var(--text-primary)]">{perm.key}</span>
                        {granted && <Check className="h-3.5 w-3.5 text-[var(--positive)] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{perm.description}</p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-xs text-[var(--text-muted)] font-mono">Select a role to inspect permissions.</p>
          )}
        </div>
      </div>

      {canInvite && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Administrator Invitations</span>
          </h3>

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
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="new-admin@company.com"
              className="flex-1 h-9 px-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
            />
            <select
              aria-label="Target admin role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Exclude<UserRole, "candidate">)}
              className="h-9 px-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
            >
              <option value="support_admin">Support Admin</option>
              <option value="ai_ops_admin">AI / Operations Admin</option>
              <option value="security_auditor">Security Auditor</option>
              <option value="platform_admin">Platform Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button type="submit" className="h-9 px-4 rounded-lg btn-primary text-xs font-medium cursor-pointer">
              Invite Admin
            </button>
          </form>

          <div className="space-y-2">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[var(--text-primary)]">{inv.email}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)] font-mono text-[11px]">
                      {inv.targetRole}
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">{inv.status}</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] font-mono">
                    Invited by {inv.invitedByEmail} · Expires {formatDisplayDateTime(inv.expiresAt)}
                  </p>
                </div>
                {inv.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => onRevokeInvite(inv.id)}
                    className="h-8 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Revoke</span>
                  </button>
                )}
              </div>
            ))}
            {invitations.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No invitations issued yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
