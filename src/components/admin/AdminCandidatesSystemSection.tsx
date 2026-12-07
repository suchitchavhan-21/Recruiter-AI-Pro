import React, { useState, useEffect } from "react";
import { FileText, Mic, Server, Settings, Eye, X } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, ReasonPromptState } from "./AdminShared";

export interface AdminInterviewMetaUI {
  id: string;
  userEmail: string;
  company: string;
  role: string;
  difficulty: string;
  score: number;
  timeTaken: string;
  createdAt: string;
}

export interface AdminResumeMetaUI {
  id: string;
  userEmail: string;
  resumeName: string;
  atsScore: number;
  targetRole?: string;
  fileSize: number;
  createdAt: string;
}

export interface SystemHealthUI {
  nodeVersion: string;
  environment: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  heapUsedMb: number;
  databasePathMode: string;
  databaseSizeBytes: number | null;
  smtpConfigured: boolean;
  geminiConfigured: boolean;
  pythonRagReady: boolean;
}

export function AdminCandidatesSection({
  currentUser,
  interviews,
  resumes,
  inspectedContent,
  onInspectInterview,
  onInspectResume,
  onClearInspected,
  onRequestReason
}: {
  currentUser: UserProfile;
  interviews: AdminInterviewMetaUI[];
  resumes: AdminResumeMetaUI[];
  inspectedContent: { type: "interview" | "resume"; title: string; payload: any } | null;
  onInspectInterview: (id: string, reason: string) => Promise<void>;
  onInspectResume: (id: string, reason: string) => Promise<void>;
  onClearInspected: () => void;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const canReadContent = hasAdminPermission(currentUser, "candidates:content_read");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <Mic className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Interview Metadata ({interviews.length})</span>
          </h3>
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {interviews.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">
                    {item.company} — {item.role} ({item.difficulty})
                  </p>
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">
                    {item.userEmail} · Score {item.score}/100 · {formatDisplayDateTime(item.createdAt)}
                  </p>
                </div>
                {canReadContent && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestReason({
                        title: "Unlock Private Interview Content",
                        description: `Audited content inspection for ${item.userEmail}'s interview (${item.company}).`,
                        confirmLabel: "View & Log Access",
                        onSubmit: (reason) => onInspectInterview(item.id, reason)
                      })
                    }
                    className="h-8 px-2.5 rounded-lg btn-secondary text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspect</span>
                  </button>
                )}
              </div>
            ))}
            {interviews.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No interview sessions recorded.</p>
            )}
          </div>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Resume Metadata ({resumes.length})</span>
          </h3>
          <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
            {resumes.map((r) => (
              <div
                key={r.id}
                className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--text-primary)] truncate">{r.resumeName}</p>
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">
                    {r.userEmail} · ATS {r.atsScore}% · {r.targetRole || "General"} · {formatDisplayDateTime(r.createdAt)}
                  </p>
                </div>
                {canReadContent && (
                  <button
                    type="button"
                    onClick={() =>
                      onRequestReason({
                        title: "Unlock Parsed Resume Content",
                        description: `Audited content access for ${r.userEmail}'s resume "${r.resumeName}".`,
                        confirmLabel: "View & Log Access",
                        onSubmit: (reason) => onInspectResume(r.id, reason)
                      })
                    }
                    className="h-8 px-2.5 rounded-lg btn-secondary text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Inspect</span>
                  </button>
                )}
              </div>
            ))}
            {resumes.length === 0 && (
              <p className="text-xs text-[var(--text-muted)] font-mono">No resume records uploaded.</p>
            )}
          </div>
        </div>
      </div>

      {inspectedContent && (
        <div className="bg-[var(--bg-card)] border border-[var(--warning)]/40 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-[var(--text-primary)]">
              Audited Sensitive Content View: {inspectedContent.title}
            </h4>
            <button
              type="button"
              onClick={onClearInspected}
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-secondary)] max-h-72 overflow-auto whitespace-pre-wrap">
            {JSON.stringify(inspectedContent.payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export function AdminSystemSettingsSection({
  currentUser,
  health,
  settings,
  onSaveSettings,
  onRequestReason
}: {
  currentUser: UserProfile;
  health: SystemHealthUI | null;
  settings: { maintenance_mode: boolean; allow_registration: boolean } | null;
  onSaveSettings: (patch: { maintenance_mode: boolean; allow_registration: boolean; reason: string }) => Promise<void>;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [maintenanceMode, setMaintenanceMode] = useState(Boolean(settings?.maintenance_mode));
  const [allowRegistration, setAllowRegistration] = useState(settings?.allow_registration ?? true);

  useEffect(() => {
    if (settings) {
      setMaintenanceMode(settings.maintenance_mode);
      setAllowRegistration(settings.allow_registration);
    }
  }, [settings]);

  const canConfigurePlatform = hasAdminPermission(currentUser, "platform:configure");

  return (
    <div className="space-y-6">
      {health && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Runtime System Diagnostics (Live Measurements)</span>
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs font-mono">
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)]">
              <span className="text-[var(--text-muted)]">Environment</span>
              <p className="text-[var(--text-primary)] mt-1">{health.environment}</p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)]">
              <span className="text-[var(--text-muted)]">Process Uptime</span>
              <p className="text-[var(--text-primary)] mt-1 tabular-nums">{health.uptimeSeconds}s</p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)]">
              <span className="text-[var(--text-muted)]">Memory RSS / Heap</span>
              <p className="text-[var(--text-primary)] mt-1 tabular-nums">
                {health.memoryRssMb} / {health.heapUsedMb} MB
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)]">
              <span className="text-[var(--text-muted)]">SQLite Store</span>
              <p className="text-[var(--text-primary)] mt-1">
                {health.databasePathMode}
                {health.databaseSizeBytes != null ? ` (${Math.round(health.databaseSizeBytes / 1024)} KB)` : ""}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)]">
              <span className="text-[var(--text-muted)]">Integrations</span>
              <p className="text-[var(--text-primary)] mt-1">
                SMTP: {health.smtpConfigured ? "Yes" : "No"} · Python: {health.pythonRagReady ? "Online" : "Offline"}
              </p>
            </div>
          </div>
        </div>
      )}

      {canConfigurePlatform && settings && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2">
            <Settings className="h-4 w-4 text-[var(--accent-ink)]" />
            <span>Platform Access Controls</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-primary)]">Allow Public Candidate Registration</span>
              <input
                type="checkbox"
                checked={allowRegistration}
                onChange={(e) => setAllowRegistration(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
            <label className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between cursor-pointer">
              <span className="text-[var(--text-primary)]">Maintenance Mode Flag</span>
              <input
                type="checkbox"
                checked={maintenanceMode}
                onChange={(e) => setMaintenanceMode(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent)]"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() =>
              onRequestReason({
                title: "Save Platform Settings",
                description: "Apply platform-wide registration and maintenance settings.",
                confirmLabel: "Save Platform Settings",
                onSubmit: (reason) =>
                  onSaveSettings({
                    maintenance_mode: maintenanceMode,
                    allow_registration: allowRegistration,
                    reason
                  })
              })
            }
            className="h-9 px-4 rounded-lg btn-primary text-xs font-medium cursor-pointer"
          >
            Save Platform Settings
          </button>
        </div>
      )}
    </div>
  );
}
