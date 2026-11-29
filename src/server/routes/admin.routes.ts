import { Router } from "express";
import { 
  adminListUsersHandler, 
  adminToggleUserStatusHandler, 
  adminResetUserPasswordHandler, 
  adminDeleteUserHandler, 
  adminListActivitiesHandler, 
  adminResetDatabaseHandler,
  verifyAdminPasscodeHandler
} from "../controllers/admin.controller";
import { requireAuth, requireAdmin } from "../middleware/auth";
import { createRateLimiter } from "../middleware/security";
import { ENV } from "../config/env";

const passcodeLimiter = createRateLimiter({
  windowMs: ENV.RATE_LIMIT_WINDOW_MS,
  max: 5,
  message: "Too many administrator passcode attempts. Please wait 1 minute before trying again."
});

export const adminRouter = Router();

// Password check endpoint is strictly rate-limited to prevent brute-force elevation
adminRouter.post("/passcode", requireAuth, passcodeLimiter, verifyAdminPasscodeHandler);

// All other admin routes require explicit admin role
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/users", adminListUsersHandler);
adminRouter.post("/users/:id/status", adminToggleUserStatusHandler);
adminRouter.post("/users/:id/reset-password", adminResetUserPasswordHandler);
adminRouter.delete("/users/:id", adminDeleteUserHandler);
adminRouter.get("/activities", adminListActivitiesHandler);
adminRouter.post("/reset", adminResetDatabaseHandler);
