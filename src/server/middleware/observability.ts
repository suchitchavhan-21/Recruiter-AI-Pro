import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { ENV } from "../config/env";

export interface ObservedRequest extends Request {
  requestId?: string;
}

const RUNTIME_STARTED_AT = new Date().toISOString();
const RECENT_LATENCIES_CAP = 200;
const recentLatenciesMs: number[] = [];
let totalApiRequests = 0;
let totalApi5xxErrors = 0;
let totalApi4xxErrors = 0;
let activeApiRequests = 0;

export function getRuntimeApiMetrics() {
  const sorted = [...recentLatenciesMs].sort((a, b) => a - b);
  const count = sorted.length;
  const avgLatencyMs =
    count > 0 ? Math.round((sorted.reduce((sum, v) => sum + v, 0) / count) * 100) / 100 : 0;
  const p95LatencyMs =
    count > 0 ? sorted[Math.min(count - 1, Math.floor(count * 0.95))] : 0;
  const errorRatePercent =
    totalApiRequests > 0
      ? Math.round((totalApi5xxErrors / totalApiRequests) * 10000) / 100
      : 0;

  return {
    startedAt: RUNTIME_STARTED_AT,
    totalApiRequests,
    totalApi5xxErrors,
    totalApi4xxErrors,
    errorRatePercent,
    activeApiRequests,
    recentSampleSize: count,
    avgLatencyMs,
    p95LatencyMs
  };
}

export function logServerEvent(
  level: "info" | "warn" | "error",
  event: string,
  details: Record<string, unknown> = {}
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...details
  };
  if (ENV.NODE_ENV === "production") {
    const serialized = JSON.stringify(payload);
    if (level === "error") console.error(serialized);
    else if (level === "warn") console.warn(serialized);
    else console.log(serialized);
    return;
  }

  if (ENV.NODE_ENV === "test") {
    return;
  }

  const suffix = Object.keys(details).length > 0 ? ` ${JSON.stringify(details)}` : "";
  const msg = `[${level.toUpperCase()}] ${event}${suffix}`;
  if (level === "error") console.error(msg);
  else if (level === "warn") console.warn(msg);
  else console.log(msg);
}

export function requestObservabilityMiddleware(
  req: ObservedRequest,
  res: Response,
  next: NextFunction
): void {
  const incomingId = req.get("x-request-id");
  const requestId =
    incomingId && /^[a-zA-Z0-9._-]{8,64}$/.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const isApi = req.path.startsWith("/api");
  if (isApi) {
    activeApiRequests += 1;
  }
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    if (!isApi) return;
    activeApiRequests = Math.max(0, activeApiRequests - 1);
    const elapsedMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1_000_000) * 100) / 100;
    totalApiRequests += 1;
    if (res.statusCode >= 500) totalApi5xxErrors += 1;
    else if (res.statusCode >= 400) totalApi4xxErrors += 1;
    recentLatenciesMs.push(elapsedMs);
    if (recentLatenciesMs.length > RECENT_LATENCIES_CAP) {
      recentLatenciesMs.shift();
    }
    logServerEvent(res.statusCode >= 500 ? "error" : "info", "api_request_completed", {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: elapsedMs,
      ip: req.ip || "unknown"
    });
  });

  next();
}
