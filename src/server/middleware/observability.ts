import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { ENV } from "../config/env";

export interface ObservedRequest extends Request {
  requestId?: string;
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

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    if (!req.path.startsWith("/api")) return;
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logServerEvent(res.statusCode >= 500 ? "error" : "info", "api_request_completed", {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Math.round(elapsedMs * 100) / 100,
      ip: req.ip || "unknown"
    });
  });

  next();
}
