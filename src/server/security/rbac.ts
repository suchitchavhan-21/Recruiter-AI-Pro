export type UserRole =
  | "candidate"
  | "support_admin"
  | "ai_ops_admin"
  | "security_auditor"
  | "platform_admin"
  | "super_admin";

export const ALL_USER_ROLES: readonly UserRole[] = [
  "candidate",
  "support_admin",
  "ai_ops_admin",
  "security_auditor",
  "platform_admin",
  "super_admin"
] as const;

export const ADMIN_ROLES: readonly UserRole[] = [
  "support_admin",
  "ai_ops_admin",
  "security_auditor",
  "platform_admin",
  "super_admin"
] as const;

export const ROLE_METADATA: Record<
  UserRole,
  { name: string; description: string; rank: number; isAdmin: boolean }
> = {
  candidate: {
    name: "Candidate",
    description: "Standard candidate access to interviews, resume audits, STAR stories, job tracker, and personal RAG workspace.",
    rank: 0,
    isAdmin: false
  },
  support_admin: {
    name: "Support Admin",
    description: "User account troubleshooting: read basic user metadata, trigger password resets, suspend/activate candidates, and revoke sessions without viewing sensitive PII or security config.",
    rank: 20,
    isAdmin: true
  },
  ai_ops_admin: {
    name: "AI / Operations Admin",
    description: "Manage AI model configuration, daily quotas, AI usage metrics, RAG corpus administration, and system health without access to candidate PII or user role assignments.",
    rank: 30,
    isAdmin: true
  },
  security_auditor: {
    name: "Security Auditor",
    description: "Read-only compliance oversight across immutable audit logs, active sessions, security posture, and role definitions with zero write mutation privileges.",
    rank: 40,
    isAdmin: true
  },
  platform_admin: {
    name: "Platform Admin",
    description: "Manage users, candidate metadata, sessions, system health, and global RAG knowledge while restricted from role escalation, admin invitations, and security configuration.",
    rank: 60,
    isAdmin: true
  },
  super_admin: {
    name: "Super Admin",
    description: "Full platform governance, administrator invitations, role and permission management, security settings, platform settings, and sensitive content audit access.",
    rank: 100,
    isAdmin: true
  }
};

export type PermissionKey =
  | "admin:access"
  | "overview:read"
  | "users:read"
  | "users:pii_read"
  | "users:suspend"
  | "users:delete"
  | "users:reset_password"
  | "roles:read"
  | "roles:assign"
  | "admin:invite"
  | "sessions:read"
  | "sessions:revoke"
  | "audit:read"
  | "audit:export"
  | "security:read"
  | "security:configure"
  | "ai:read"
  | "ai:configure"
  | "rag:read"
  | "rag:manage"
  | "candidates:metadata_read"
  | "candidates:content_read"
  | "system:health_read"
  | "platform:configure";

export interface PermissionDefinition {
  key: PermissionKey;
  module:
    | "overview"
    | "users"
    | "roles"
    | "security"
    | "audit"
    | "ai"
    | "rag"
    | "candidates"
    | "system"
    | "platform";
  description: string;
  critical?: boolean;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  { key: "admin:access", module: "overview", description: "Enter the Admin Dashboard workspace" },
  { key: "overview:read", module: "overview", description: "View platform summary metrics and telemetry" },
  { key: "users:read", module: "users", description: "List user accounts and inspect non-sensitive status metadata" },
  { key: "users:pii_read", module: "users", description: "View unmasked phone numbers and direct candidate contact info" },
  { key: "users:suspend", module: "users", description: "Suspend, block, or reactivate permitted user accounts" },
  { key: "users:delete", module: "users", description: "Permanently delete permitted non-Super-Admin accounts", critical: true },
  { key: "users:reset_password", module: "users", description: "Issue forced password recovery links and revoke user sessions" },
  { key: "roles:read", module: "roles", description: "Inspect RBAC role definitions and permission matrix" },
  { key: "roles:assign", module: "roles", description: "Assign roles and modify non-Super-Admin role permissions", critical: true },
  { key: "admin:invite", module: "roles", description: "Invite new administrators via single-use expiring tokens", critical: true },
  { key: "sessions:read", module: "security", description: "Inspect active and historical authentication sessions" },
  { key: "sessions:revoke", module: "security", description: "Revoke active sessions for permitted accounts" },
  { key: "audit:read", module: "audit", description: "Query dedicated immutable administrator audit logs" },
  { key: "audit:export", module: "audit", description: "Export administrator audit records (CSV/JSON)", critical: true },
  { key: "security:read", module: "security", description: "View failed logins, reuse alerts, lockouts, and MFA adoption" },
  { key: "security:configure", module: "security", description: "Modify lockout, MFA, and session security policies", critical: true },
  { key: "ai:read", module: "ai", description: "Inspect AI usage metrics, error counts, and token quotas" },
  { key: "ai:configure", module: "ai", description: "Modify AI daily user limits and model preferences", critical: true },
  { key: "rag:read", module: "rag", description: "Inspect global RAG corpus documents and indexing stats" },
  { key: "rag:manage", module: "rag", description: "Ingest, delete, or reindex global RAG knowledge documents" },
  { key: "candidates:metadata_read", module: "candidates", description: "Inspect interview and resume metadata without raw content" },
  { key: "candidates:content_read", module: "candidates", description: "View sensitive resume text and private interview Q&A answers", critical: true },
  { key: "system:health_read", module: "system", description: "View real database, memory, Node, and Python AI service health" },
  { key: "platform:configure", module: "platform", description: "Modify platform-wide operational and registration settings", critical: true }
] as const;

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, readonly PermissionKey[]> = {
  candidate: [],
  support_admin: [
    "admin:access",
    "overview:read",
    "users:read",
    "users:suspend",
    "users:reset_password",
    "sessions:read",
    "sessions:revoke",
    "candidates:metadata_read"
  ],
  ai_ops_admin: [
    "admin:access",
    "overview:read",
    "ai:read",
    "ai:configure",
    "rag:read",
    "rag:manage",
    "system:health_read"
  ],
  security_auditor: [
    "admin:access",
    "overview:read",
    "users:read",
    "roles:read",
    "sessions:read",
    "audit:read",
    "audit:export",
    "security:read",
    "system:health_read"
  ],
  platform_admin: [
    "admin:access",
    "overview:read",
    "users:read",
    "users:pii_read",
    "users:suspend",
    "users:delete",
    "users:reset_password",
    "roles:read",
    "sessions:read",
    "sessions:revoke",
    "security:read",
    "ai:read",
    "rag:read",
    "rag:manage",
    "candidates:metadata_read",
    "system:health_read"
  ],
  super_admin: ALL_PERMISSION_KEYS
};

export function isValidUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && (ALL_USER_ROLES as readonly string[]).includes(value);
}

export function isAdminRole(role: unknown): role is Exclude<UserRole, "candidate"> {
  return isValidUserRole(role) && role !== "candidate";
}

export function normalizeStoredRole(rawRole: unknown): UserRole {
  if (isValidUserRole(rawRole)) return rawRole;
  // Legacy upgrade mapping from binary "admin" -> "platform_admin" (never auto-grants super_admin)
  if (rawRole === "admin") return "platform_admin";
  return "candidate";
}

export function getRoleRank(role: UserRole): number {
  return ROLE_METADATA[role]?.rank ?? 0;
}

/**
 * Prevents privilege escalation and horizontal/vertical attacks on peer or higher roles:
 * - Only super_admin may manage other admin accounts (status, session revocation, password recovery, role change).
 *   Self-modification and last-Super-Admin suspension/demotion/deletion remain strictly blocked by handlers.
 * - Non-super-admin admins (platform_admin, support_admin) may only act on "candidate" accounts.
 */
export function canActorManageTargetRole(actorRole: UserRole, targetRole: UserRole): boolean {
  if (!isAdminRole(actorRole)) return false;
  if (actorRole === "super_admin") {
    return true;
  }
  if (actorRole === "platform_admin" || actorRole === "support_admin") {
    return targetRole === "candidate";
  }
  return false;
}

const CRITICAL_PERMISSION_SET = new Set<PermissionKey>(
  PERMISSION_CATALOG.filter((p) => p.critical).map((p) => p.key)
);

export function isCriticalPermission(permissionKey: PermissionKey): boolean {
  return CRITICAL_PERMISSION_SET.has(permissionKey);
}

/**
 * Enforces that non-Super-Admins cannot grant critical permissions or any permission
 * they do not personally possess.
 */
export function canActorGrantPermission(
  actorRole: UserRole,
  actorPermissions: readonly PermissionKey[],
  permissionKey: PermissionKey
): boolean {
  if (actorRole === "super_admin") return true;
  if (isCriticalPermission(permissionKey)) return false;
  return actorPermissions.includes(permissionKey);
}
