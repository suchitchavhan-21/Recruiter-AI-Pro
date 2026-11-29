import { Response, NextFunction } from "express";
import { ENV } from "../config/env";
import { AuthenticatedRequest } from "./auth";
import { countAIUsageLast24Hours, insertAIUsageLog } from "../db/repository";

export function enforceAiQuota(actionName: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required for AI endpoints." }
      });
    }

    const dailyLimit = ENV.AI_DAILY_USER_LIMIT;
    if (dailyLimit <= 0) {
      return next();
    }

    try {
      const usedToday = await countAIUsageLast24Hours(userId);
      if (usedToday >= dailyLimit) {
        return res.status(429).json({
          success: false,
          error: {
            code: "AI_DAILY_QUOTA_EXCEEDED",
            message: `Daily AI evaluation quota (${dailyLimit} calls) reached for ${actionName}. Please retry tomorrow or configure a higher limit.`,
            limit: dailyLimit,
            used: usedToday
          }
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export async function recordAIServiceUsage(
  userId: string | undefined,
  action: string,
  model: string,
  estimatedTokens: number = 0
): Promise<void> {
  if (!userId) return;
  try {
    await insertAIUsageLog({
      userId,
      action,
      model,
      estimatedTokens: Math.max(0, Math.round(estimatedTokens))
    });
  } catch {
    // Telemetry logging must not fail primary request flow
  }
}
