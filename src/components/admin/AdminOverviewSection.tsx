import React from "react";
import { Users, ShieldCheck, Activity, Sparkles, Database, AlertTriangle, Lock } from "lucide-react";
import { formatDisplayDateTime } from "../../lib/dateUtils";

export interface AdminOverviewData {
  totalUsers: number;
  activeAdmins: number;
  suspendedUsers: number;
  activeSessions: number;
  interviewsCount: number;
  resumesCount: number;
  aiCalls24h: number;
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
      <div className="p-6 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs text-[var(--text-muted)] font-mono">
        Loading real platform telemetry...
      </div>
    );
  }

  const cards = [
    { label: "Total Accounts", value: overview.totalUsers, sub: `${overview.suspendedUsers} suspended`, icon: Users },
    { label: "Active Admins", value: overview.activeAdmins, sub: `MFA ${highlights?.mfaAdoption.enabled ?? 0}/${highlights?.mfaAdoption.totalAdmins ?? 0}`, icon: ShieldCheck },
    { label: "Active Sessions", value: overview.activeSessions, sub: `${highlights?.lockedAccounts ?? 0} locked accounts`, icon: Lock },
    { label: "Security Alerts (24h)", value: overview.deniedOrFailed24h, sub: `${highlights?.tokenReuseAlerts7d ?? 0} token reuse alerts (7d)`, icon: AlertTriangle },
    { label: "AI Evaluations (24h)", value: overview.aiCalls24h, sub: `${overview.interviewsCount} interviews · ${overview.resumesCount} resumes`, icon: Sparkles },
    { label: "RAG Knowledge Docs", value: overview.ragDocsCount, sub: "Indexed in active store", icon: Database }
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <span className="text-xs font-mono text-[var(--text-muted)]">{card.label}</span>
                <p className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums">{card.value}</p>
                <p className="text-xs text-[var(--text-secondary)] font-mono">{card.sub}</p>
              </div>
              <div className="w-9 h-9 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
                <Icon className="h-4 w-4" strokeWidth={1.6} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-medium text-[var(--text-primary)]">Role Distribution</h3>
          <div className="space-y-2">
            {overview.roleBreakdown.map((item) => (
              <div
                key={item.role}
                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs font-mono"
              >
                <span className="text-[var(--text-primary)]">{item.role}</span>
                <span className="text-[var(--accent-ink)] tabular-nums">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
              <Activity className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Recent Candidate Activity ({activities.length})</span>
            </h3>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">Workspace Telemetry (Separate from Admin Audit)</span>
          </div>
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {activities.map((act) => (
              <div key={act.id} className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium font-mono text-[var(--accent-ink)]">{act.activityName}</span>
                  <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    {formatDisplayDateTime(act.timestamp)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{act.description}</p>
              </div>
            ))}
            {activities.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No candidate workspace activity recorded yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
