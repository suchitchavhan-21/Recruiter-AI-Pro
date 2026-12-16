import { Router } from "express";
import {
  getMyAdminSecurityHandler,
  setupAdminMfaHandler,
  confirmAdminMfaHandler,
  disableAdminMfaHandler,
  adminStepUpHandler,
  adminOverviewHandler,
  adminListUsersHandler,
  adminExportUsersHandler,
  adminGetUserDetailHandler,
  adminToggleUserStatusHandler,
  adminResetUserPasswordHandler,
  adminDeleteUserHandler,
  adminListRolesHandler,
  adminUpdateRolePermissionsHandler,
  adminAssignUserRoleHandler,
  adminListInvitationsHandler,
  adminCreateInvitationHandler,
  adminRevokeInvitationHandler,
  adminListSessionsHandler,
  adminRevokeSessionHandler,
  adminRevokeAllUserSessionsHandler,
  adminGetSecurityHandler,
  adminUpdateSecurityConfigHandler,
  adminListAuditLogsHandler,
  adminExportAuditLogsHandler,
  adminListActivitiesHandler,
  adminAiUsageHandler,
  adminUpdateAiConfigHandler,
  adminListRagHandler,
  adminIngestGlobalRagHandler,
  adminDeleteRagHandler,
  adminTestRagRetrievalHandler,
  adminReindexRagHandler,
  adminListInterviewsHandler,
  adminGetInterviewContentHandler,
  adminListResumesHandler,
  adminGetResumeContentHandler,
  adminSystemHealthHandler,
  adminGetPlatformSettingsHandler,
  adminUpdatePlatformSettingsHandler,
  adminResetDatabaseHandler,
  updateUserStatusSchema,
  adminForcePasswordResetSchema,
  resetDatabaseSchema,
  assignUserRoleSchema,
  updateRolePermissionsSchema,
  createAdminInvitationSchema,
  stepUpAuthSchema,
  mfaConfirmSchema,
  mfaDisableSchema,
  updateSecurityConfigSchema,
  updateAiConfigSchema,
  updatePlatformSettingsSchema,
  adminRagIngestSchema,
  adminRagTestRetrievalSchema
} from "../controllers/admin.controller";
import {
  requireAuth,
  requireAdmin,
  requirePermission,
  requireFreshAdminAuth
} from "../middleware/auth";
import { validateBody } from "../middleware/validate";

export const adminRouter = Router();

// Deny by default: every /api/admin endpoint requires authenticated admin session with admin:access
adminRouter.use(requireAuth, requireAdmin);

// Admin personal security, step-up & MFA
adminRouter.get("/me/security", getMyAdminSecurityHandler);
adminRouter.post("/me/mfa/setup", setupAdminMfaHandler);
adminRouter.post("/me/mfa/confirm", validateBody(mfaConfirmSchema), confirmAdminMfaHandler);
adminRouter.post("/me/mfa/disable", validateBody(mfaDisableSchema), disableAdminMfaHandler);
adminRouter.post("/me/step-up", validateBody(stepUpAuthSchema), adminStepUpHandler);

// Dashboard overview & workspace activities
adminRouter.get("/overview", requirePermission("overview:read"), adminOverviewHandler);
adminRouter.get("/activities", requirePermission("overview:read"), adminListActivitiesHandler);

// User management
adminRouter.get("/users", requirePermission("users:read"), adminListUsersHandler);
adminRouter.get(
  "/users/export",
  requirePermission("users:read", "audit:export"),
  requireFreshAdminAuth,
  adminExportUsersHandler
);
adminRouter.get("/users/:id", requirePermission("users:read"), adminGetUserDetailHandler);
adminRouter.post(
  "/users/:id/status",
  requirePermission("users:suspend"),
  requireFreshAdminAuth,
  validateBody(updateUserStatusSchema),
  adminToggleUserStatusHandler
);
adminRouter.post(
  "/users/:id/reset-password",
  requirePermission("users:reset_password"),
  requireFreshAdminAuth,
  validateBody(adminForcePasswordResetSchema),
  adminResetUserPasswordHandler
);
adminRouter.delete(
  "/users/:id",
  requirePermission("users:delete"),
  requireFreshAdminAuth,
  adminDeleteUserHandler
);
adminRouter.patch(
  "/users/:id/role",
  requirePermission("roles:assign"),
  requireFreshAdminAuth,
  validateBody(assignUserRoleSchema),
  adminAssignUserRoleHandler
);
adminRouter.post(
  "/users/:id/revoke-sessions",
  requirePermission("sessions:revoke"),
  requireFreshAdminAuth,
  adminRevokeAllUserSessionsHandler
);

// Roles & Invitations
adminRouter.get("/roles", requirePermission("roles:read"), adminListRolesHandler);
adminRouter.patch(
  "/roles/:roleKey/permissions",
  requirePermission("roles:assign"),
  requireFreshAdminAuth,
  validateBody(updateRolePermissionsSchema),
  adminUpdateRolePermissionsHandler
);
adminRouter.get("/invitations", requirePermission("admin:invite"), adminListInvitationsHandler);
adminRouter.post(
  "/invitations",
  requirePermission("admin:invite"),
  requireFreshAdminAuth,
  validateBody(createAdminInvitationSchema),
  adminCreateInvitationHandler
);
adminRouter.delete(
  "/invitations/:id",
  requirePermission("admin:invite"),
  requireFreshAdminAuth,
  adminRevokeInvitationHandler
);

// Sessions & Security Centre
adminRouter.get("/sessions", requirePermission("sessions:read"), adminListSessionsHandler);
adminRouter.delete(
  "/sessions/:id",
  requirePermission("sessions:revoke"),
  requireFreshAdminAuth,
  adminRevokeSessionHandler
);
adminRouter.get("/security", requirePermission("security:read"), adminGetSecurityHandler);
adminRouter.patch(
  "/security",
  requirePermission("security:configure"),
  requireFreshAdminAuth,
  validateBody(updateSecurityConfigSchema),
  adminUpdateSecurityConfigHandler
);

// Dedicated append-only Audit Logs
adminRouter.get("/audit-logs", requirePermission("audit:read"), adminListAuditLogsHandler);
adminRouter.get(
  "/audit-logs/export",
  requirePermission("audit:export"),
  requireFreshAdminAuth,
  adminExportAuditLogsHandler
);

// AI Usage & RAG Management
adminRouter.get("/ai-usage", requirePermission("ai:read"), adminAiUsageHandler);
adminRouter.patch(
  "/ai-config",
  requirePermission("ai:configure"),
  requireFreshAdminAuth,
  validateBody(updateAiConfigSchema),
  adminUpdateAiConfigHandler
);
adminRouter.get("/rag", requirePermission("rag:read"), adminListRagHandler);
adminRouter.post(
  "/rag/test-retrieval",
  requirePermission("rag:read"),
  validateBody(adminRagTestRetrievalSchema),
  adminTestRagRetrievalHandler
);
adminRouter.post(
  "/rag/reindex",
  requirePermission("rag:manage"),
  requireFreshAdminAuth,
  adminReindexRagHandler
);
adminRouter.post(
  "/rag/global",
  requirePermission("rag:manage"),
  requireFreshAdminAuth,
  validateBody(adminRagIngestSchema),
  adminIngestGlobalRagHandler
);
adminRouter.delete(
  "/rag/:id",
  requirePermission("rag:manage"),
  requireFreshAdminAuth,
  adminDeleteRagHandler
);

// Candidate Interviews & Resumes Metadata + Audited Content Access
adminRouter.get("/interviews", requirePermission("candidates:metadata_read"), adminListInterviewsHandler);
adminRouter.get(
  "/interviews/:id/content",
  requirePermission("candidates:content_read"),
  requireFreshAdminAuth,
  adminGetInterviewContentHandler
);
adminRouter.get("/resumes", requirePermission("candidates:metadata_read"), adminListResumesHandler);
adminRouter.get(
  "/resumes/:id/content",
  requirePermission("candidates:content_read"),
  requireFreshAdminAuth,
  adminGetResumeContentHandler
);

// System Health & Platform Settings
adminRouter.get("/system-health", requirePermission("system:health_read"), adminSystemHealthHandler);
adminRouter.get("/settings", requirePermission("platform:configure"), adminGetPlatformSettingsHandler);
adminRouter.patch(
  "/settings",
  requirePermission("platform:configure"),
  requireFreshAdminAuth,
  validateBody(updatePlatformSettingsSchema),
  adminUpdatePlatformSettingsHandler
);

// Development-only database reset (blocked unless ALLOW_ADMIN_DB_RESET=true in non-production)
adminRouter.post(
  "/reset",
  requirePermission("platform:configure"),
  requireFreshAdminAuth,
  validateBody(resetDatabaseSchema),
  adminResetDatabaseHandler
);
