import { Router, type RequestHandler } from "express";
import { 
  registerHandler, 
  loginHandler, 
  logoutHandler, 
  refreshTokenHandler, 
  verifyEmailHandler, 
  forgotPasswordHandler, 
  resetPasswordHandler, 
  getMeHandler,
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { createRateLimiter } from "../middleware/security";
import { ENV } from "../config/env";

function createDefaultAuthLimiter(): RequestHandler {
  return createRateLimiter({
    windowMs: ENV.RATE_LIMIT_WINDOW_MS,
    max: ENV.RATE_LIMIT_MAX_AUTH,
    message: "Too many authentication attempts. Please wait 1 minute before trying again."
  });
}

export function createAuthRouter(sharedAuthLimiter?: RequestHandler): Router {
  const router = Router();
  const authLimiter = sharedAuthLimiter || createDefaultAuthLimiter();

  // Modular /api/auth routes
  router.post("/register", authLimiter, validateBody(registerSchema), registerHandler);
  router.post("/login", authLimiter, validateBody(loginSchema), loginHandler);
  router.post("/logout", requireAuth, logoutHandler);
  router.post("/refresh", refreshTokenHandler);
  router.get("/verify-email", verifyEmailHandler);
  router.post("/forgot-password", authLimiter, validateBody(forgotPasswordSchema), forgotPasswordHandler);
  router.post("/reset-password", authLimiter, validateBody(resetPasswordSchema), resetPasswordHandler);
  router.get("/me", requireAuth, getMeHandler);

  return router;
}

export const authRouter = createAuthRouter();
