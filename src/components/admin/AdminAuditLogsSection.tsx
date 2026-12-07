import React from "react";
import { ScrollText, Download } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, TableColumn } from "./AdminShared";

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
  loading,
  search,
  resultFilter,
  onSearchChange,
  onResultFilterChange,
  onExport
}: {
  currentUser: UserProfile;
  logs: AdminAuditLogRowUI[];
  total: number;
  loading?: boolean;
  search: string;
  resultFilter: string;
  onSearchChange: (v: string) => void;
  onResultFilterChange: (v: string) => void;
  onExport: (format: "csv" | "json") => Promise<void>;
}) {
  const canExport = hasAdminPermission(currentUser, "audit:export");

  const columns: TableColumn<AdminAuditLogRowUI>[] = [
    {
      key: "timestamp",
      label: "Timestamp",
      sortable: true,
      sortValue: (l) => l.timestamp,
      render: (l) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(l.timestamp)}
        </span>
      )
    },
    {
      key: "action",
      label: "Event / Details",
      sortable: true,
      sortValue: (l) => l.action,
      render: (l) => (
        <div className="min-w-[240px] space-y-1">
          <span className="font-mono text-xs font-medium text-[#7BB0FF] block">{l.action}</span>
          <p className="text-[13px] text-[#F5F7FB] leading-relaxed">{l.details}</p>
          {l.reason && <p className="text-xs text-[#DFB95B]">Reason: {l.reason}</p>}
        </div>
      )
    },
    {
      key: "actorEmail",
      label: "Actor",
      sortable: true,
      sortValue: (l) => l.actorEmail || l.actorId,
      render: (l) => (
        <div className="space-y-0.5 text-xs">
          <span className="text-[#F5F7FB] block">{l.actorEmail || l.actorId}</span>
          <span className="font-mono text-[#8494B0]">{l.actorRole}</span>
        </div>
      )
    },
    {
      key: "targetType",
      label: "Target",
      sortable: true,
      sortValue: (l) => l.targetType,
      render: (l) => (
        <div className="font-mono text-xs text-[#A6B4CB] space-y-0.5">
          <span>{l.targetType}</span>
          {l.targetId && <span className="block text-[#8494B0] max-w-[160px] truncate">{l.targetId}</span>}
        </div>
      )
    },
    {
      key: "result",
      label: "Result",
      sortable: true,
      sortValue: (l) => l.result,
      render: (l) => (
        <span
          className={`font-mono text-xs font-medium ${
            l.result === "SUCCESS"
              ? "text-[#34D399]"
              : l.result === "DENIED"
                ? "text-[#DFB95B]"
                : "text-[#F87171]"
          }`}
        >
          {l.result}
        </span>
      )
    },
    {
      key: "ipAddress",
      label: "Network / Correlation",
      render: (l) => (
        <div className="font-mono text-xs text-[#8494B0] space-y-0.5">
          <span>IP: {l.ipAddress}</span>
          {l.requestId && <span className="block truncate max-w-[140px]">Req: {l.requestId}</span>}
        </div>
      )
    }
  ];

  return (
    <NeuralDataTable
      title="Immutable Administrator Audit Logs"
      subtitle="Append-only security & governance trail protected by SQLite UPDATE/DELETE abort triggers"
      icon={ScrollText}
      rows={logs}
      columns={columns}
      rowKey={(l) => l.id}
      totalOverride={total > logs.length ? total : undefined}
      loading={loading}
      searchValue={search}
      onSearchChange={onSearchChange}
      searchPlaceholder="Filter actor, action, target..."
      filterSlot={
        <select
          aria-label="Filter audit result"
          value={resultFilter}
          onChange={(e) => onResultFilterChange(e.target.value)}
          className="h-10 px-3 rounded-xl neural-input text-[13px]"
        >
          <option value="">All Results</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="DENIED">DENIED</option>
          <option value="FAILURE">FAILURE</option>
        </select>
      }
      headerActions={
        canExport ? (
          <>
            <button
              type="button"
              onClick={() => onExport("csv")}
              className="h-10 px-3.5 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#7BB0FF]" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExport("json")}
              className="h-10 px-3.5 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#DFB95B]" />
              <span>JSON</span>
            </button>
          </>
        ) : undefined
      }
    />
  );
}
