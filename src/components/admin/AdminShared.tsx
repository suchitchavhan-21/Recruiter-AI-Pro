import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  KeyRound,
  X,
  Search,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Loader2
} from "lucide-react";
import { UserProfile } from "../../types";

export function hasAdminPermission(user: UserProfile, permission: string): boolean {
  const perms = user.permissions || [];
  if (perms.includes(permission)) return true;
  if (user.role === "super_admin") return true;
  return false;
}

export interface NeuralStatCardProps {
  label: string;
  value: string | number;
  sub: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  tone?: "blue" | "gold" | "emerald" | "rose";
  badge?: string;
}

export function NeuralStatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  badge
}: NeuralStatCardProps) {
  const iconColors: Record<string, string> = {
    blue: "text-[#7BB0FF]",
    gold: "text-[#DFB95B]",
    emerald: "text-[#34D399]",
    rose: "text-[#F87171]"
  };

  return (
    <div className="neural-glass-card neural-glass-card-interactive rounded-xl p-5 flex flex-col justify-between gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#98A6BD] truncate">
          {label}
        </span>
        <Icon className={`h-4 w-4 shrink-0 ${iconColors[tone]}`} strokeWidth={1.6} />
      </div>

      <p className="text-2xl sm:text-[26px] font-semibold text-[#F3F6FB] tabular-nums tracking-[-0.025em] leading-none">
        {value}
      </p>

      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[rgba(186,206,240,0.07)]">
        <span className="text-xs text-[#65748E] truncate">{sub}</span>
        {badge && (
          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono neural-gold-pill shrink-0">
            {badge}
          </span>
        )}
      </div>
    </div>
  );
}

export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  align?: "left" | "right" | "center";
  sortValue?: (row: T) => string | number;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function NeuralDataTable<T>({
  title,
  subtitle,
  icon: Icon,
  rows,
  columns,
  rowKey,
  loading,
  error,
  emptyMessage = "No matching records found.",
  searchValue,
  onSearchChange,
  searchPlaceholder = "Filter records...",
  filterSlot,
  headerActions,
  defaultSortKey,
  defaultSortDir = "desc",
  pageSize = 10,
  totalOverride,
  pageOverride,
  onPageChange
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string;
  emptyMessage?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filterSlot?: React.ReactNode;
  headerActions?: React.ReactNode;
  defaultSortKey?: string;
  defaultSortDir?: "asc" | "desc";
  pageSize?: number;
  totalOverride?: number;
  pageOverride?: number;
  onPageChange?: (nextPage: number) => void;
}) {
  const [sortKey, setSortKey] = useState<string>(defaultSortKey || "");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDir);
  const [localPage, setLocalPage] = useState(0);

  const currentPage = pageOverride ?? localPage;

  useEffect(() => {
    setLocalPage(0);
  }, [rows.length, searchValue]);

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const getter = col.sortValue;
    return [...rows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (av === bv) return 0;
      const cmp = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv));
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, sortDir]);

  const isServerPaginated = typeof onPageChange === "function" && typeof totalOverride === "number";
  const effectiveTotal = isServerPaginated ? totalOverride! : sortedRows.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / pageSize));
  const safePage = Math.min(currentPage, totalPages - 1);

  const visibleRows = useMemo(() => {
    if (isServerPaginated) return sortedRows;
    const start = safePage * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [isServerPaginated, sortedRows, safePage, pageSize]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const changePage = (next: number) => {
    const clamped = Math.max(0, Math.min(totalPages - 1, next));
    if (onPageChange) onPageChange(clamped);
    else setLocalPage(clamped);
  };

  return (
    <div className="neural-data-surface rounded-2xl overflow-hidden neural-enter">
      {/* Header Toolbar */}
      <div className="p-5 border-b border-[rgba(148,179,232,0.12)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {Icon && (
            <div className="w-9 h-9 rounded-xl bg-[rgba(59,130,246,0.14)] border border-[rgba(96,165,250,0.28)] flex items-center justify-center text-[#60A5FA] shrink-0">
              <Icon className="h-4 w-4" strokeWidth={1.7} />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-medium text-[#F4F7FC] tracking-tight">{title}</h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-mono neural-blue-pill tabular-nums">
                {effectiveTotal}
              </span>
            </div>
            {subtitle && <p className="text-xs text-[#A2AEC1] mt-0.5">{subtitle}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSearchChange && (
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#6E7F9B] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-9 pl-8 pr-3 rounded-xl neural-input text-xs min-w-[190px]"
              />
            </div>
          )}
          {filterSlot}
          {headerActions}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="mx-5 mt-4 p-3 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.32)] text-xs text-[#F87171] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table Body */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[rgba(148,179,232,0.12)] bg-[rgba(5,9,20,0.42)]">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const alignClass =
                  col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={`py-3 px-4 text-[11px] font-mono uppercase tracking-wider text-[#A2AEC1] whitespace-nowrap ${alignClass} ${col.className || ""}`}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-[#F4F7FC] cursor-pointer transition-colors"
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ChevronUp className="h-3.5 w-3.5 text-[#60A5FA]" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-[#60A5FA]" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-45" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[rgba(148,179,232,0.08)]">
            {loading && visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12 text-center text-xs font-mono text-[#A2AEC1]">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-[#60A5FA]" />
                    <span>Synchronizing telemetry...</span>
                  </span>
                </td>
              </tr>
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-xs font-mono text-[#6E7F9B]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="hover:bg-[rgba(59,130,246,0.07)] transition-colors"
                >
                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left";
                    return (
                      <td
                        key={col.key}
                        className={`py-3.5 px-4 text-xs text-[#F4F7FC] align-middle ${alignClass} ${col.className || ""}`}
                      >
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {effectiveTotal > pageSize && (
        <div className="px-5 py-3 border-t border-[rgba(148,179,232,0.12)] bg-[rgba(5,9,20,0.34)] flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#A2AEC1]">
          <span className="tabular-nums">
            Showing {safePage * pageSize + 1}–{Math.min(effectiveTotal, (safePage + 1) * pageSize)} of {effectiveTotal}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => changePage(safePage - 1)}
              aria-label="Previous page"
              className="h-8 px-2.5 rounded-lg neural-btn-secondary flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2.5 text-[11px] tabular-nums text-[#F4F7FC]">
              Page {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => changePage(safePage + 1)}
              aria-label="Next page"
              className="h-8 px-2.5 rounded-lg neural-btn-secondary flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export interface StepUpModalProps {
  open: boolean;
  mfaEnabled?: boolean;
  isSubmitting: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (password: string, mfaCode?: string) => Promise<void>;
}

export function StepUpModal({
  open,
  mfaEnabled,
  isSubmitting,
  error,
  onClose,
  onConfirm
}: StepUpModalProps) {
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onConfirm(password, mfaEnabled ? mfaCode : undefined);
    setPassword("");
    setMfaCode("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Step-up authentication"
      className="fixed inset-0 z-50 bg-[#02050E]/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md neural-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[rgba(59,130,246,0.16)] border border-[rgba(96,165,250,0.34)] flex items-center justify-center text-[#60A5FA]">
              <KeyRound className="h-4.5 w-4.5" strokeWidth={1.7} />
            </div>
            <div>
              <h3 className="text-base font-medium text-[#F4F7FC]">Step-Up Verification</h3>
              <p className="text-xs text-[#A2AEC1] mt-0.5">
                Fresh re-authentication required for critical governance action
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation modal"
            className="p-1.5 rounded-lg text-[#A2AEC1] hover:text-[#F4F7FC] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.34)] text-xs text-[#F87171]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="stepup-password" className="text-xs font-medium text-[#A2AEC1]">
              Current Password
            </label>
            <input
              id="stepup-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full h-10 px-3 rounded-xl neural-input text-xs"
            />
          </div>

          {mfaEnabled && (
            <div className="space-y-1.5">
              <label htmlFor="stepup-mfa" className="text-xs font-medium text-[#A2AEC1]">
                6-Digit TOTP Code
              </label>
              <input
                id="stepup-mfa"
                type="text"
                required
                pattern="\d{6}"
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="123456"
                className="w-full h-10 px-3 rounded-xl neural-input text-xs font-mono"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl neural-btn-secondary text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{isSubmitting ? "Verifying..." : "Verify & Continue"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface ReasonPromptState {
  title: string;
  description: string;
  confirmLabel: string;
  minLength?: number;
  destructive?: boolean;
  onSubmit: (reason: string) => Promise<void>;
}

export function ReasonModal({
  prompt,
  isSubmitting,
  onClose
}: {
  prompt: ReasonPromptState | null;
  isSubmitting: boolean;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!prompt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [prompt, onClose]);

  if (!prompt) return null;
  const minLen = prompt.minLength ?? 5;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < minLen) {
      setLocalError(`Provide an audit reason (minimum ${minLen} characters).`);
      return;
    }
    setLocalError("");
    await prompt.onSubmit(reason.trim());
    setReason("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={prompt.title}
      className="fixed inset-0 z-50 bg-[#02050E]/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md neural-glass rounded-2xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-medium text-[#F4F7FC]">{prompt.title}</h3>
            <p className="text-xs text-[#A2AEC1] mt-1">{prompt.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reason dialog"
            className="p-1.5 rounded-lg text-[#A2AEC1] hover:text-[#F4F7FC] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {localError && (
          <div className="p-2.5 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.34)] text-xs text-[#F87171]">
            {localError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="audit-reason-input" className="text-xs font-medium text-[#A2AEC1]">
              Audit Justification Reason
            </label>
            <textarea
              id="audit-reason-input"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Document why this action is being performed (recorded immutably)"
              className="w-full p-3 rounded-xl neural-input text-xs"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-xl neural-btn-secondary text-xs cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`h-9 px-4 rounded-xl text-xs font-medium cursor-pointer border ${
                prompt.destructive
                  ? "bg-[rgba(248,113,113,0.14)] border-[rgba(248,113,113,0.44)] text-[#F87171] hover:bg-[rgba(248,113,113,0.22)]"
                  : "neural-btn-primary"
              }`}
            >
              {isSubmitting ? "Processing..." : prompt.confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
