import { ENV } from "../config/env";

export interface ExternalAuditEvent {
  id: string;
  timestamp: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  result: "SUCCESS" | "DENIED" | "FAILURE";
  reason?: string;
  requestId: string;
  ipAddress: string;
  details: string;
  metadata?: Record<string, any>;
}

export type AuditSinkHook = (event: ExternalAuditEvent) => Promise<void> | void;

const SENSITIVE_KEY_PATTERN = /(password|secret|token|authorization|apikey|api_key|recoverycode|otp|cookie)/i;

let customSinkForTesting: AuditSinkHook | null = null;
let forwardedEventsCount = 0;
let failedForwardCount = 0;
let lastForwardError: string | null = null;

function sanitizeMetadataValue(val: unknown, depth = 0): unknown {
  if (depth > 4 || val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.slice(0, 25).map((item) => sanitizeMetadataValue(item, depth + 1));
  }
  if (typeof val === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeMetadataValue(v, depth + 1);
      }
    }
    return out;
  }
  return val;
}

export function sanitizeAuditEventForExternalSink(event: ExternalAuditEvent): ExternalAuditEvent {
  return {
    ...event,
    metadata: event.metadata
      ? (sanitizeMetadataValue(event.metadata) as Record<string, any>)
      : undefined
  };
}

export function setAuditLogSinkForTesting(hook: AuditSinkHook | null): void {
  customSinkForTesting = hook;
}

export function getAuditSinkStatus() {
  return {
    stdoutJsonEnabled: ENV.AUDIT_LOG_STDOUT_JSON,
    webhookConfigured: Boolean(ENV.AUDIT_LOG_SINK_URL),
    testHookActive: Boolean(customSinkForTesting),
    forwardedCount: forwardedEventsCount,
    failedCount: failedForwardCount,
    lastError: lastForwardError
  };
}

/**
 * Emits immutable audit events to configured external sinks (structured stdout JSON
 * for Cloud Logging ingestion, test hook, and/or optional HTTPS webhook SIEM sink).
 * Delivery failures never abort local SQLite audit persistence.
 */
export async function forwardAuditEventToSink(event: ExternalAuditEvent): Promise<void> {
  const sanitized = sanitizeAuditEventForExternalSink(event);

  if (ENV.AUDIT_LOG_STDOUT_JSON) {
    console.log(
      JSON.stringify({
        severity: sanitized.result === "SUCCESS" ? "INFO" : "WARNING",
        logType: "ADMIN_AUDIT_EVENT",
        ...sanitized
      })
    );
  }

  if (customSinkForTesting) {
    try {
      await customSinkForTesting(sanitized);
      forwardedEventsCount += 1;
      lastForwardError = null;
    } catch (err: any) {
      failedForwardCount += 1;
      lastForwardError = err?.message || "Test audit sink error";
    }
  }

  if (ENV.AUDIT_LOG_SINK_URL) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    timeout.unref?.();
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json"
      };
      if (ENV.AUDIT_LOG_SINK_TOKEN) {
        headers.Authorization = `Bearer ${ENV.AUDIT_LOG_SINK_TOKEN}`;
      }
      const res = await fetch(ENV.AUDIT_LOG_SINK_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(sanitized),
        signal: controller.signal
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      forwardedEventsCount += 1;
      lastForwardError = null;
    } catch (err: any) {
      failedForwardCount += 1;
      lastForwardError = err?.message || "Webhook delivery failed";
      console.warn("[AUDIT SINK WARN] Failed forwarding audit event:", lastForwardError);
    } finally {
      clearTimeout(timeout);
    }
  }
}
