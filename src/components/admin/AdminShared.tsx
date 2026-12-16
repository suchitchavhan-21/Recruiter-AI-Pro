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
  ShieldAlert,
  RefreshCw,
  Loader2
} from "lucide-react";
import { UserProfile } from "../../types";

export interface SectionFetchState {
  loading: boolean;
  error: string;
  errorKind?: "forbidden" | "network" | "api" | null;
  loaded: boolean;
}

export function SectionStateGate({
  state,
  hasData,
  loadingLabel = "Loading section telemetry…",
  onRetry,
  children
}: {
  state?: SectionFetchState;
  hasData: boolean;
  loadingLabel?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (state?.error && !hasData) {
    const isForbidden = state.errorKind === "forbidden";
    return (
      <div
        role="alert"
        className="neural-glass-card rounded-2xl p-7 border border-[rgba(248,113,113,0.32)] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          {isForbidden ? (
            <ShieldAlert className="h-5 w-5 text-[#DFB95B] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-[#F87171] shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold text-[#F5F7FB]">
              {isForbidden
                ? "Permission Denied"
                : state.errorKind === "network"
                  ? "Network Connection Failed"
                  : "Failed to Load Administrative Data"}
            </h3>
            <p className="text-[13px] text-[#A6B4CB]">{state.error}</p>
          </div>
        </div>
        {onRetry && !isForbidden && (
          <button
            type="button"
            onClick={onRetry}
            className="h-10 px-4 rounded-xl neural-btn-secondary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#7BB0FF]" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  if (!hasData && (!state || state.loading)) {
    return (
      <div className="neural-data-surface rounded-2xl p-8 flex items-center gap-3 text-[13px] text-[#A6B4CB]">
        <Loader2 className="h-4 w-4 animate-spin text-[#7BB0FF] shrink-0" />
        <span>{loadingLabel}</span>
      </div>
    );
  }

  return <>{children}</>;
}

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
  onClick?: () => void;
}

export function NeuralStatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "blue",
  badge,
  onClick
}: NeuralStatCardProps) {
  const iconColors: Record<string, string> = {
    blue: "text-[#7BB0FF]",
    gold: "text-[#DFB95B]",
    emerald: "text-[#34D399]",
    rose: "text-[#F87171]"
  };

  const inner = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-[#A6B4CB] truncate">
          {label}
        </span>
        <Icon className={`h-4 w-4 shrink-0 ${iconColors[tone]}`} strokeWidth={1.65} />
      </div>

      <p
        className="text-[28px] font-semibold text-[#F5F7FB] tabular-nums tracking-[-0.025em] leading-none"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {value}
      </p>

      <div className="flex items-center justify-between gap-3 pt-3.5 border-t border-[rgba(186,206,240,0.08)]">
        <span className="text-xs text-[#8494B0] truncate">{sub}</span>
        {badge && (
          <span className="text-xs font-medium text-[#DFB95B] shrink-0 whitespace-nowrap">
            {badge}
          </span>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="neural-glass-card neural-glass-card-interactive rounded-2xl p-6 flex flex-col justify-between gap-4 text-left w-full cursor-pointer hover:border-[rgba(123,176,255,0.38)]"
      >
        {inner}
      </button>
    );
  }

  return (
    <div className="neural-glass-card neural-glass-card-interactive rounded-2xl p-6 flex flex-col justify-between gap-4">
      {inner}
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
  errorKind,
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
  onPageChange,
  onRetry
}: {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  rows: T[];
  columns: TableColumn<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string;
  errorKind?: SectionFetchState["errorKind"];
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
  onRetry?: () => void;
}) {
  const [sortKey, setSortKey] = useState<string>(defaultSortKey || "");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(defaultSortDir);
  const [localPage, setLocalPage] = useState(0);

  const currentPage = typeof pageOverride === "number" ? Math.max(0, pageOverride - 1) : localPage;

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

  const isServerPaginated = typeof onPageChange === "function";
  const effectiveTotal = typeof totalOverride === "number" ? totalOverride : sortedRows.length;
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
    if (onPageChange) onPageChange(clamped + 1);
    else setLocalPage(clamped);
  };

  return (
    <div className="neural-data-surface rounded-2xl overflow-hidden neural-enter">
      {/* Header Toolbar */}
      <div className="px-6 py-5 sm:px-7 sm:py-6 border-b border-[rgba(186,206,240,0.09)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          {Icon && (
            <Icon className="h-[18px] w-[18px] text-[#7BB0FF] shrink-0 mt-0.5" strokeWidth={1.7} />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h3
                className="text-[16px] font-semibold text-[#F5F7FB] tracking-[-0.02em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {title}
              </h3>
              <span className="text-xs font-mono text-[#8494B0] tabular-nums">
                {effectiveTotal}
              </span>
            </div>
            {subtitle && <p className="text-[13px] text-[#A6B4CB] leading-relaxed">{subtitle}</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onSearchChange && (
            <div className="relative">
              <Search className="h-4 w-4 text-[#8494B0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchValue ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="h-10 pl-9 pr-3.5 rounded-xl neural-input text-[13px] min-w-[210px]"
              />
            </div>
          )}
          {filterSlot}
          {headerActions}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="mx-6 my-5 p-4 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.32)] text-[13px] flex items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            {errorKind === "forbidden" ? (
              <ShieldAlert className="h-4 w-4 text-[#DFB95B] shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 text-[#F87171] shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <p className="font-semibold text-[#F5F7FB]">
                {errorKind === "forbidden"
                  ? "Permission Denied"
                  : errorKind === "network"
                    ? "Network Connection Failed"
                    : "Failed to Load Administrative Data"}
              </p>
              <p className="text-[#F87171]">{error}</p>
            </div>
          </div>
          {onRetry && errorKind !== "forbidden" && (
            <button
              type="button"
              onClick={onRetry}
              className="h-8 px-3 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-3 w-3 text-[#7BB0FF]" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Table Body */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[rgba(186,206,240,0.09)] bg-[rgba(5,9,20,0.45)]">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const alignClass =
                  col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left";
                return (
                  <th
                    key={col.key}
                    scope="col"
                    className={`py-3.5 px-5 text-xs font-medium text-[#8494B0] whitespace-nowrap ${alignClass} ${col.className || ""}`}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1.5 hover:text-[#F5F7FB] cursor-pointer transition-colors"
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ChevronUp className="h-3.5 w-3.5 text-[#7BB0FF]" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-[#7BB0FF]" />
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

          <tbody className="divide-y divide-[rgba(186,206,240,0.07)]">
            {loading && visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-14 text-center text-[13px] text-[#A6B4CB]">
                  <span className="inline-flex items-center gap-2.5">
                    <Loader2 className="h-4 w-4 animate-spin text-[#7BB0FF]" />
                    <span>Synchronizing records…</span>
                  </span>
                </td>
              </tr>
            ) : visibleRows.length === 0 ? (
              error ? null : (
                <tr>
                  <td colSpan={columns.length} className="py-12 text-center text-[13px] text-[#8494B0]">
                    {emptyMessage}
                  </td>
                </tr>
              )
            ) : (
              visibleRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="hover:bg-[rgba(59,130,246,0.06)] transition-colors"
                >
                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left";
                    return (
                      <td
                        key={col.key}
                        className={`py-4 px-5 text-[13px] text-[#F5F7FB] align-middle ${alignClass} ${col.className || ""}`}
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
        <div className="px-6 py-4 border-t border-[rgba(186,206,240,0.09)] bg-[rgba(5,9,20,0.34)] flex flex-wrap items-center justify-between gap-3 text-xs text-[#A6B4CB]">
          <span className="tabular-nums font-mono">
            Showing {safePage * pageSize + 1}–{Math.min(effectiveTotal, (safePage + 1) * pageSize)} of {effectiveTotal}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => changePage(safePage - 1)}
              aria-label="Previous page"
              className="h-9 px-3 rounded-xl neural-btn-secondary inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2.5 text-xs font-mono tabular-nums text-[#F5F7FB]">
              Page {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => changePage(safePage + 1)}
              aria-label="Next page"
              className="h-9 px-3 rounded-xl neural-btn-secondary inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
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
      className="fixed inset-0 z-50 bg-[#02050E]/78 backdrop-blur-md flex items-center justify-center p-5"
    >
      <div className="w-full max-w-md neural-glass rounded-2xl p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <KeyRound className="h-5 w-5 text-[#7BB0FF] shrink-0 mt-0.5" strokeWidth={1.7} />
            <div className="space-y-1">
              <h3 className="text-[17px] font-semibold text-[#F5F7FB]">Step-Up Verification</h3>
              <p className="text-[13px] text-[#A6B4CB] leading-relaxed">
                Fresh re-authentication required for this critical governance action.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation modal"
            className="p-1.5 rounded-lg text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.34)] text-[13px] text-[#F87171]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="stepup-password" className="text-[13px] font-medium text-[#A6B4CB] block">
              Current Password
            </label>
            <input
              id="stepup-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full h-11 px-3.5 rounded-xl neural-input text-[13.5px]"
            />
          </div>

          {mfaEnabled && (
            <div className="space-y-2">
              <label htmlFor="stepup-mfa" className="text-[13px] font-medium text-[#A6B4CB] block">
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
                className="w-full h-11 px-3.5 rounded-xl neural-input text-[13.5px] font-mono"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="h-10 px-4 rounded-xl neural-btn-secondary text-[13px] font-medium cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-10 px-4 rounded-xl neural-btn-primary text-[13px] font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="h-4 w-4" />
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
      className="fixed inset-0 z-50 bg-[#02050E]/78 backdrop-blur-md flex items-center justify-center p-5"
    >
      <div className="w-full max-w-md neural-glass rounded-2xl p-7 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-[17px] font-semibold text-[#F5F7FB]">{prompt.title}</h3>
            <p className="text-[13px] text-[#A6B4CB] leading-relaxed">{prompt.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reason dialog"
            className="p-1.5 rounded-lg text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {localError && (
          <div className="p-3.5 rounded-xl bg-[rgba(248,113,113,0.10)] border border-[rgba(248,113,113,0.34)] text-[13px] text-[#F87171]">
            {localError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="audit-reason-input" className="text-[13px] font-medium text-[#A6B4CB] block">
              Audit Justification Reason
            </label>
            <textarea
              id="audit-reason-input"
              rows={3}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Document why this action is being performed (recorded immutably)"
              className="w-full p-3.5 rounded-xl neural-input text-[13.5px] leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button type="button" onClick={onClose} className="h-10 px-4 rounded-xl neural-btn-secondary text-[13px] font-medium cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className={`h-10 px-4 rounded-xl text-[13px] font-medium cursor-pointer border ${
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
