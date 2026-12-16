import { Response, NextFunction } from "express";
import { ENV } from "../config/env";
import { AuthenticatedRequest } from "./auth";
import { countAIUsageLast24Hours, getPlatformSettings, insertAIUsageLog } from "../db/repository";
import { logServerEvent } from "./observability";

const inFlightQuotaByUser = new Map<string, number>();

export function enforceAiQuota(actionName: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required for AI endpoints." }
      });
    }

    try {
      const settings = await getPlatformSettings();
      const configuredLimit = Number(settings.ai_daily_user_limit);
      const dailyLimit = Number.isFinite(configuredLimit) ? configuredLimit : ENV.AI_DAILY_USER_LIMIT;

      if (dailyLimit <= 0) {
        return next();
      }

      const usedToday = await countAIUsageLast24Hours(userId);
      const inFlight = inFlightQuotaByUser.get(userId) || 0;
      if (usedToday + inFlight >= dailyLimit) {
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

      inFlightQuotaByUser.set(userId, inFlight + 1);
      let released = false;
      const releaseSlot = () => {
        if (released) return;
        released = true;
        const curr = inFlightQuotaByUser.get(userId) || 0;
        if (curr <= 1) {
          inFlightQuotaByUser.delete(userId);
        } else {
          inFlightQuotaByUser.set(userId, curr - 1);
        }
      };
      res.once("finish", releaseSlot);
      res.once("close", releaseSlot);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export interface RecordAIUsageOptions {
  status?: "success" | "failure";
  latencyMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  errorCode?: string;
}

export async function recordAIServiceUsage(
  userId: string | undefined,
  action: string,
  model: string,
  estimatedTokens: number = 0,
  options: RecordAIUsageOptions = {}
): Promise<void> {
  if (!userId) return;
  try {
    await insertAIUsageLog({
      userId,
      action,
      model,
      estimatedTokens: Math.max(0, Math.round(estimatedTokens)),
      status: options.status === "failure" ? "failure" : "success",
      latencyMs: Math.max(0, Math.round(options.latencyMs || 0)),
      inputTokens: Math.max(0, Math.round(options.inputTokens || 0)),
      outputTokens: Math.max(0, Math.round(options.outputTokens || 0)),
      ...(options.errorCode ? { errorCode: options.errorCode } : {})
    });
  } catch (err) {
    logServerEvent("warn", "ai_usage_telemetry_failed", {
      userId,
      action,
      model,
      error: err instanceof Error ? err.message : "unknown"
    });
  }
}
