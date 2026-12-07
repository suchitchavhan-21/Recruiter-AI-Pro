import React from "react";
import { ScrollText, Download, Search } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission } from "./AdminShared";

export interface AdminAuditLogRowUI {
  id: string;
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
  timestamp: string;
}

export function AdminAuditLogsSection({
  currentUser,
  logs,
  total,
  search,
  resultFilter,
  onSearchChange,
  onResultFilterChange,
  onExport
}: {
  currentUser: UserProfile;
  logs: AdminAuditLogRowUI[];
  total: number;
  search: string;
  resultFilter: string;
  onSearchChange: (v: string) => void;
  onResultFilterChange: (v: string) => void;
  onExport: (format: "csv" | "json") => Promise<void>;
}) {
  const canExport = hasAdminPermission(currentUser, "audit:export");

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ScrollText className="h-4 w-4 text-[var(--accent-ink)]" />
          <h3 className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
            Immutable Administrator Audit Logs ({total})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter actor, action, target"
              className="h-9 pl-8 pr-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
            />
          </div>
          <select
            aria-label="Filter audit result"
            value={resultFilter}
            onChange={(e) => onResultFilterChange(e.target.value)}
            className="h-9 px-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-primary)]"
          >
            <option value="">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="DENIED">DENIED</option>
            <option value="FAILURE">FAILURE</option>
          </select>

          {canExport && (
            <>
              <button
                type="button"
                onClick={() => onExport("csv")}
                className="h-9 px-3 rounded-lg btn-secondary text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() => onExport("json")}
                className="h-9 px-3 rounded-lg btn-secondary text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
        {logs.map((log) => (
          <div
            key={log.id}
            className="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono font-medium text-[var(--accent-ink)]">{log.action}</span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[11px] border ${
                    log.result === "SUCCESS"
                      ? "border-[var(--positive)]/40 text-[var(--positive)]"
                      : log.result === "DENIED"
                        ? "border-[var(--warning)]/40 text-[var(--warning)]"
                        : "border-[var(--negative)]/40 text-[var(--negative)]"
                  }`}
                >
                  {log.result}
                </span>
                <span className="px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-secondary)]">
                  {log.actorRole}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {formatDisplayDateTime(log.timestamp)}
              </span>
            </div>

            <p className="text-[var(--text-primary)] leading-relaxed">{log.details}</p>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-[var(--text-muted)]">
              <span>Actor: {log.actorEmail || log.actorId}</span>
              <span>
                Target: {log.targetType}
                {log.targetId ? ` (${log.targetId})` : ""}
              </span>
              <span>IP: {log.ipAddress}</span>
              {log.requestId && <span>Req: {log.requestId}</span>}
              {log.reason && <span className="text-[var(--text-secondary)]">Reason: {log.reason}</span>}
            </div>
          </div>
        ))}
        {logs.length === 0 && (
          <p className="text-xs text-[var(--text-muted)] font-mono">No audit events match this filter.</p>
        )}
      </div>
    </div>
  );
}
