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
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums whitespace-nowrap">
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
        <div className="min-w-[220px] space-y-1">
          <span className="font-mono font-medium text-[#60A5FA] block">{l.action}</span>
          <p className="text-xs text-[#F4F7FC]">{l.details}</p>
          {l.reason && <p className="text-[11px] font-mono text-[#E5C158]">Reason: {l.reason}</p>}
        </div>
      )
    },
    {
      key: "actorEmail",
      label: "Actor",
      sortable: true,
      sortValue: (l) => l.actorEmail || l.actorId,
      render: (l) => (
        <div className="space-y-0.5 font-mono text-[11px]">
          <span className="text-[#F4F7FC] block">{l.actorEmail || l.actorId}</span>
          <span className="text-[#A2AEC1]">{l.actorRole}</span>
        </div>
      )
    },
    {
      key: "targetType",
      label: "Target",
      sortable: true,
      sortValue: (l) => l.targetType,
      render: (l) => (
        <div className="font-mono text-[11px] text-[#A2AEC1]">
          <span>{l.targetType}</span>
          {l.targetId && <span className="block text-[#6E7F9B] max-w-[160px] truncate">{l.targetId}</span>}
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
          className={`px-2 py-0.5 rounded-full font-mono text-[11px] border ${
            l.result === "SUCCESS"
              ? "bg-[rgba(52,211,153,0.12)] border-[rgba(52,211,153,0.34)] text-[#34D399]"
              : l.result === "DENIED"
                ? "bg-[rgba(229,193,88,0.12)] border-[rgba(229,193,88,0.34)] text-[#E5C158]"
                : "bg-[rgba(248,113,113,0.12)] border-[rgba(248,113,113,0.34)] text-[#F87171]"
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
        <div className="font-mono text-[11px] text-[#6E7F9B]">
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
          className="h-9 px-2.5 rounded-xl neural-input text-xs"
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
              className="h-9 px-3 rounded-xl neural-btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#60A5FA]" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => onExport("json")}
              className="h-9 px-3 rounded-xl neural-btn-secondary text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#E5C158]" />
              <span>JSON</span>
            </button>
          </>
        ) : undefined
      }
    />
  );
}
