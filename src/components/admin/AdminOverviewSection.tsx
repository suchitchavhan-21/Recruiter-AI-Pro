import React from "react";
import { Activity, ShieldAlert } from "lucide-react";
import { formatDisplayDateTime } from "../../lib/dateUtils";

export interface AdminOverviewData {
  totalUsers: number;
  activeUsers?: number;
  newRegistrations24h?: number;
  newRegistrations7d?: number;
  activeAdmins: number;
  suspendedUsers: number;
  activeSessions: number;
  interviewsCount: number;
  activeInterviewsCount?: number;
  completedInterviewsCount?: number;
  resumesCount: number;
  aiCalls24h: number;
  aiCalls7d?: number;
  aiTokens7d?: number;
  aiDailySeries?: Array<{ day: string; calls: number; tokens: number }>;
  ragDocsCount: number;
  deniedOrFailed24h: number;
  roleBreakdown: Array<{ role: string; count: number }>;
}

export interface SecurityHighlights {
  lockedAccounts: number;
  deniedAuthz24h: number;
  tokenReuseAlerts7d: number;
  mfaAdoption: { enabled: number; totalAdmins: number };
}

export interface WorkspaceActivityItem {
  id: string;
  userId: string;
  activityType: string;
  activityName: string;
  description: string;
  timestamp: string;
}

export function AdminOverviewSection({
  overview,
  highlights,
  activities
}: {
  overview: AdminOverviewData | null;
  highlights: SecurityHighlights | null;
  activities: WorkspaceActivityItem[];
}) {
  if (!overview) {
    return (
      <div className="neural-data-surface rounded-2xl p-7 text-[13px] text-[#A6B4CB]">
        Synchronizing live SQLite and AI operations telemetry…
      </div>
    );
  }

  const activeUsersCount = overview.activeUsers ?? Math.max(0, overview.totalUsers - overview.suspendedUsers);
  const completedInterviews = overview.completedInterviewsCount ?? overview.interviewsCount;
  const activeInterviews = overview.activeInterviewsCount ?? 0;
  const dailySeries = overview.aiDailySeries || [];
  const maxDailyCalls = Math.max(1, ...dailySeries.map((d) => d.calls));

  const primaryRibbon = [
    {
      label: "Total Users",
      value: overview.totalUsers,
      detail: `${overview.activeAdmins} admins · ${overview.suspendedUsers} suspended`,
      accent: "text-[#F5F7FB]"
    },
    {
      label: "Active Users",
      value: activeUsersCount,
      detail: `${overview.activeSessions} active sessions`,
      accent: "text-[#34D399]"
    },
    {
      label: "Completed Interviews",
      value: completedInterviews,
      detail: `${activeInterviews} live · ${overview.interviewsCount} total`,
      accent: "text-[#7BB0FF]"
    },
    {
      label: "AI Token Usage (7d)",
      value: (overview.aiTokens7d ?? 0).toLocaleString(),
      detail: `${overview.aiCalls24h} calls (24h) · ${overview.aiCalls7d ?? overview.aiCalls24h} (7d)`,
      accent: "text-[#DFB95B]"
    }
  ];

  const secondaryMetrics = [
    {
      label: "New Registrations (7d)",
      value: overview.newRegistrations7d ?? 0,
      note: `${overview.newRegistrations24h ?? 0} in 24h`
    },
    {
      label: "Active Interviews",
      value: activeInterviews,
      note: "In progress"
    },
    {
      label: "Resume Scans",
      value: overview.resumesCount,
      note: `${overview.ragDocsCount} RAG corpus docs`
    },
    {
      label: "AI Requests (24h)",
      value: overview.aiCalls24h,
      note: `${overview.deniedOrFailed24h} denied / failed`
    }
  ];

  return (
    <div className="space-y-8 neural-enter">
      {/* Executive 4-Column Hairline Telemetry Ribbon */}
      <section
        aria-label="Primary telemetry summary"
        className="neural-glass-card rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[rgba(186,206,240,0.09)]"
      >
        {primaryRibbon.map((stat) => (
          <div key={stat.label} className="p-6 sm:p-7 flex flex-col justify-between gap-2.5">
            <span className="text-[13px] font-medium text-[#A6B4CB]">{stat.label}</span>
            <p
              className={`text-[30px] font-semibold tabular-nums tracking-[-0.03em] leading-none ${stat.accent}`}
              style={{ fontFamily: "var(--font-display)" }}
            >
              {stat.value}
            </p>
            <span className="text-xs text-[#8494B0] tabular-nums pt-1">{stat.detail}</span>
          </div>
        ))}
      </section>

      {/* Main Split: 7-Day Telemetry Chart (65%) + Governance & Security Posture (35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 neural-data-surface rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB] tracking-[-0.02em]">
                AI Operations Throughput
              </h3>
              <p className="text-[13px] text-[#A6B4CB]">
                Daily recorded AI invocations from persisted SQLite telemetry (last 7 days)
              </p>
            </div>
            <span className="text-xs font-mono text-[#7BB0FF] tabular-nums shrink-0">
              {overview.aiCalls7d ?? overview.aiCalls24h} total calls
            </span>
          </div>

          {dailySeries.length === 0 ? (
            <div className="h-48 rounded-xl bg-[#040711] border border-[rgba(186,206,240,0.08)] flex items-center justify-center text-[13px] text-[#8494B0]">
              No AI usage events recorded during the last 7 days.
            </div>
          ) : (
            <div className="rounded-xl bg-[#040711]/90 border border-[rgba(186,206,240,0.08)] px-5 pt-6 pb-4">
              <svg viewBox="0 0 560 164" className="w-full h-44 overflow-visible" role="img" aria-label="AI daily usage bar chart">
                <defs>
                  <linearGradient id="neuralBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.22" />
                  </linearGradient>
                </defs>
                <line x1="16" y1="132" x2="544" y2="132" stroke="rgba(186,206,240,0.14)" strokeWidth="1" />
                {dailySeries.map((pt, idx) => {
                  const slotW = 508 / Math.max(1, dailySeries.length);
                  const barW = Math.min(40, slotW * 0.52);
                  const x = 26 + idx * slotW + (slotW - barW) / 2;
                  const h = Math.max(6, Math.round((pt.calls / maxDailyCalls) * 102));
                  const y = 132 - h;
                  return (
                    <g key={pt.day}>
                      <rect x={x} y={y} width={barW} height={h} rx="4" fill="url(#neuralBarGrad)" />
                      <text
                        x={x + barW / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fill="#DFB95B"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {pt.calls}
                      </text>
                      <text
                        x={x + barW / 2}
                        y="150"
                        textAnchor="middle"
                        fill="#8494B0"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {pt.day.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Secondary Operational Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-5 border-t border-[rgba(186,206,240,0.09)]">
            {secondaryMetrics.map((m) => (
              <div key={m.label} className="space-y-1 min-w-0">
                <span className="text-xs text-[#8494B0] block truncate">{m.label}</span>
                <p
                  className="text-lg font-semibold text-[#F5F7FB] tabular-nums"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {m.value}
                </p>
                <span className="text-xs text-[#A6B4CB] block truncate">{m.note}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Governance & Security Snapshot */}
        <div className="lg:col-span-4 neural-data-surface rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-[16px] font-semibold text-[#F5F7FB] tracking-[-0.02em]">
                Role Allocation
              </h3>
              {highlights && (
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#DFB95B] tabular-nums">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  MFA {highlights.mfaAdoption.enabled}/{highlights.mfaAdoption.totalAdmins}
                </span>
              )}
            </div>

            <div className="divide-y divide-[rgba(186,206,240,0.08)]">
              {overview.roleBreakdown.map((item) => {
                const pct = overview.totalUsers > 0 ? Math.round((item.count / overview.totalUsers) * 100) : 0;
                const isPriv = item.role !== "candidate";
                return (
                  <div key={item.role} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-mono text-xs text-[#F5F7FB]">{item.role}</span>
                      <span className="font-mono text-xs text-[#A6B4CB] tabular-nums">
                        {item.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[rgba(186,206,240,0.08)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${isPriv ? "bg-[#DFB95B]" : "bg-[#3B82F6]"}`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {highlights && (
            <div className="grid grid-cols-3 divide-x divide-[rgba(186,206,240,0.09)] pt-5 border-t border-[rgba(186,206,240,0.09)] text-center">
              <div className="px-2 space-y-1">
                <span className="text-xs text-[#8494B0] block">Locked</span>
                <span className="text-base font-semibold text-[#F5F7FB] tabular-nums font-mono">{highlights.lockedAccounts}</span>
              </div>
              <div className="px-2 space-y-1">
                <span className="text-xs text-[#8494B0] block">Denied 24h</span>
                <span className="text-base font-semibold text-[#DFB95B] tabular-nums font-mono">{highlights.deniedAuthz24h}</span>
              </div>
              <div className="px-2 space-y-1">
                <span className="text-xs text-[#8494B0] block">Reuse 7d</span>
                <span className="text-base font-semibold text-[#F87171] tabular-nums font-mono">{highlights.tokenReuseAlerts7d}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Candidate Workspace Activity Stream */}
      <div className="neural-data-surface rounded-2xl p-6 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5 tracking-[-0.02em]">
            <Activity className="h-4 w-4 text-[#7BB0FF]" />
            <span>Recent Candidate Activity ({activities.length})</span>
          </h3>
          <span className="text-xs text-[#8494B0]">
            Separate from immutable Admin Audit Logs
          </span>
        </div>

        <div className="divide-y divide-[rgba(186,206,240,0.08)] max-h-[320px] overflow-y-auto pr-1">
          {activities.map((act) => (
            <div key={act.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <span className="text-[13.5px] font-medium text-[#F5F7FB] block">{act.activityName}</span>
                <p className="text-xs text-[#A6B4CB] truncate">{act.description}</p>
              </div>
              <span className="text-xs text-[#8494B0] font-mono tabular-nums shrink-0">
                {formatDisplayDateTime(act.timestamp)}
              </span>
            </div>
          ))}
          {activities.length === 0 && (
            <p className="text-[13px] text-[#8494B0] py-4">No candidate workspace activity recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
