import React, { useState, useEffect } from "react";
import { FileText, Mic, Server, Settings, Eye, X, Cpu, HardDrive, Activity } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, TableColumn } from "./AdminShared";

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
  databaseOk?: boolean;
  databasePathMode: string;
  databaseSizeBytes: number | null;
  smtpConfigured: boolean;
  emailConfigured?: boolean;
  emailProvider?: string;
  emailMode?: string;
  geminiConfigured: boolean;
  pythonRagReady: boolean;
}

export function AdminInterviewsSection({
  currentUser,
  interviews,
  inspectedContent,
  onInspectInterview,
  onClearInspected,
  onRequestReason
}: {
  currentUser: UserProfile;
  interviews: AdminInterviewMetaUI[];
  inspectedContent: { type: "interview" | "resume"; title: string; payload: any } | null;
  onInspectInterview: (id: string, reason: string) => Promise<void>;
  onClearInspected: () => void;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [search, setSearch] = useState("");
  const canReadContent = hasAdminPermission(currentUser, "candidates:content_read");

  const filtered = interviews.filter((i) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      i.company.toLowerCase().includes(q) ||
      i.role.toLowerCase().includes(q) ||
      i.userEmail.toLowerCase().includes(q)
    );
  });

  const columns: TableColumn<AdminInterviewMetaUI>[] = [
    {
      key: "company",
      label: "Company / Role",
      sortable: true,
      sortValue: (i) => i.company,
      render: (i) => (
        <div className="space-y-0.5">
          <span className="font-medium text-[#F5F7FB] text-[13.5px]">{i.company}</span>
          <p className="text-xs text-[#A6B4CB]">
            {i.role} · {i.difficulty}
          </p>
        </div>
      )
    },
    {
      key: "userEmail",
      label: "Candidate",
      sortable: true,
      sortValue: (i) => i.userEmail,
      render: (i) => <span className="text-[13px] text-[#A6B4CB]">{i.userEmail}</span>
    },
    {
      key: "score",
      label: "Score",
      sortable: true,
      sortValue: (i) => i.score,
      render: (i) => (
        <span className="text-xs font-mono font-medium text-[#DFB95B] tabular-nums">
          {i.score}/100
        </span>
      )
    },
    {
      key: "createdAt",
      label: "Recorded",
      sortable: true,
      sortValue: (i) => i.createdAt,
      render: (i) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(i.createdAt)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Content",
      align: "right",
      render: (i) =>
        canReadContent ? (
          <button
            type="button"
            onClick={() =>
              onRequestReason({
                title: "Unlock Private Interview Content",
                description: `Audited content inspection for ${i.userEmail}'s interview (${i.company}).`,
                confirmLabel: "View & Log Access",
                onSubmit: (reason) => onInspectInterview(i.id, reason)
              })
            }
            className="h-8 px-3 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5 text-[#7BB0FF]" />
            <span>Inspect</span>
          </button>
        ) : (
          <span className="text-xs text-[#8494B0]">Metadata only</span>
        )
    }
  ];

  return (
    <div className="space-y-8 neural-enter">
      <NeuralDataTable
        title="Interview Metadata Ledger"
        subtitle="Candidate answers remain hidden unless unlocked with candidates:content_read + audit reason"
        icon={Mic}
        rows={filtered}
        columns={columns}
        rowKey={(i) => i.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search company, role, candidate..."
        emptyMessage="No interview sessions recorded."
      />

      {inspectedContent?.type === "interview" && (
        <div className="neural-glass rounded-2xl p-6 sm:p-7 border border-[rgba(223,185,91,0.34)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-[15px] font-semibold text-[#F5F7FB]">
              Audited Interview Content: {inspectedContent.title}
            </h4>
            <button type="button" onClick={onClearInspected} className="p-1.5 text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-xs font-mono text-[#A6B4CB] max-h-80 overflow-auto whitespace-pre-wrap">
            {JSON.stringify(inspectedContent.payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export function AdminResumesSection({
  currentUser,
  resumes,
  inspectedContent,
  onInspectResume,
  onClearInspected,
  onRequestReason
}: {
  currentUser: UserProfile;
  resumes: AdminResumeMetaUI[];
  inspectedContent: { type: "interview" | "resume"; title: string; payload: any } | null;
  onInspectResume: (id: string, reason: string) => Promise<void>;
  onClearInspected: () => void;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [search, setSearch] = useState("");
  const canReadContent = hasAdminPermission(currentUser, "candidates:content_read");

  const filtered = resumes.filter((r) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      r.resumeName.toLowerCase().includes(q) ||
      (r.targetRole || "").toLowerCase().includes(q) ||
      r.userEmail.toLowerCase().includes(q)
    );
  });

  const columns: TableColumn<AdminResumeMetaUI>[] = [
    {
      key: "resumeName",
      label: "Resume File",
      sortable: true,
      sortValue: (r) => r.resumeName,
      render: (r) => (
        <div className="space-y-0.5">
          <span className="font-medium text-[#F5F7FB] text-[13.5px]">{r.resumeName}</span>
          <p className="text-xs text-[#A6B4CB]">
            {r.targetRole || "General"} · <span className="font-mono">{Math.round(r.fileSize / 1024)} KB</span>
          </p>
        </div>
      )
    },
    {
      key: "userEmail",
      label: "Owner",
      sortable: true,
      sortValue: (r) => r.userEmail,
      render: (r) => <span className="text-[13px] text-[#A6B4CB]">{r.userEmail}</span>
    },
    {
      key: "atsScore",
      label: "ATS Score",
      sortable: true,
      sortValue: (r) => r.atsScore,
      render: (r) => (
        <span className="text-xs font-mono font-medium text-[#7BB0FF] tabular-nums">
          {r.atsScore}%
        </span>
      )
    },
    {
      key: "createdAt",
      label: "Uploaded",
      sortable: true,
      sortValue: (r) => r.createdAt,
      render: (r) => (
        <span className="text-xs font-mono text-[#A6B4CB] tabular-nums whitespace-nowrap">
          {formatDisplayDateTime(r.createdAt)}
        </span>
      )
    },
    {
      key: "actions",
      label: "Content",
      align: "right",
      render: (r) =>
        canReadContent ? (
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
            className="h-8 px-3 rounded-lg neural-btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5 text-[#7BB0FF]" />
            <span>Inspect</span>
          </button>
        ) : (
          <span className="text-xs text-[#8494B0]">Metadata only</span>
        )
    }
  ];

  return (
    <div className="space-y-8 neural-enter">
      <NeuralDataTable
        title="Resume Scans & ATS Metadata"
        subtitle="Raw resume text is excluded unless accessed explicitly with candidates:content_read"
        icon={FileText}
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search filename, target role, email..."
        emptyMessage="No resume scans uploaded."
      />

      {inspectedContent?.type === "resume" && (
        <div className="neural-glass rounded-2xl p-6 sm:p-7 border border-[rgba(223,185,91,0.34)] space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-[15px] font-semibold text-[#F5F7FB]">
              Audited Resume Content: {inspectedContent.title}
            </h4>
            <button type="button" onClick={onClearInspected} className="p-1.5 text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-xs font-mono text-[#A6B4CB] max-h-80 overflow-auto whitespace-pre-wrap">
            {JSON.stringify(inspectedContent.payload, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

export function AdminSystemMonitoringSection({ health }: { health: SystemHealthUI | null }) {
  if (!health) {
    return (
      <div className="neural-glass-card rounded-2xl p-7 text-[13px] text-[#A6B4CB]">
        Collecting runtime diagnostics…
      </div>
    );
  }

  return (
    <div className="space-y-8 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <NeuralStatCard
          label="Process Uptime"
          value={`${health.uptimeSeconds}s`}
          sub={`${health.environment} · ${health.nodeVersion}`}
          icon={Activity}
          tone="emerald"
        />
        <NeuralStatCard
          label="Memory Footprint"
          value={`${health.memoryRssMb} MB`}
          sub={`V8 Heap used: ${health.heapUsedMb} MB`}
          icon={Cpu}
          tone="blue"
        />
        <NeuralStatCard
          label="SQLite Storage"
          value={health.databaseOk === false ? "Degraded" : health.databasePathMode}
          sub={
            health.databaseSizeBytes != null
              ? `${Math.round(health.databaseSizeBytes / 1024)} KB on disk`
              : "In-memory engine"
          }
          icon={HardDrive}
          tone={health.databaseOk === false ? "rose" : "gold"}
        />
        <NeuralStatCard
          label="Service Links"
          value={health.pythonRagReady ? "All Connected" : "Node Fallback"}
          sub={`Gemini: ${health.geminiConfigured ? "Ready" : "Missing"} · Email (${health.emailProvider || "smtp"}): ${(health.emailConfigured ?? health.smtpConfigured) ? "Ready" : "Dev"}`}
          icon={Server}
          tone={health.pythonRagReady ? "emerald" : "gold"}
        />
      </div>
    </div>
  );
}

export function AdminPlatformSettingsSection({
  currentUser,
  settings,
  onSaveSettings,
  onRequestReason
}: {
  currentUser: UserProfile;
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
  if (!canConfigurePlatform || !settings) {
    return (
      <div className="neural-glass-card rounded-2xl p-7 text-[13px] text-[#A6B4CB]">
        Platform settings unavailable or loading.
      </div>
    );
  }

  return (
    <div className="neural-glass-card rounded-2xl p-6 sm:p-7 space-y-6 neural-enter">
      <div className="space-y-1">
        <h3 className="text-[16px] font-semibold text-[#F5F7FB] flex items-center gap-2.5">
          <Settings className="h-4.5 w-4.5 text-[#7BB0FF]" />
          <span>Platform Access &amp; Operational Controls</span>
        </h3>
        <p className="text-[13px] text-[#A6B4CB]">
          Control public registration and operational maintenance flags across the workspace.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <label className="p-5 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] flex items-center justify-between gap-4 cursor-pointer">
          <div className="space-y-1">
            <span className="text-[13.5px] text-[#F5F7FB] font-medium block">Allow Public Candidate Registration</span>
            <span className="text-xs text-[#A6B4CB]">Controls public sign-up on /api/register</span>
          </div>
          <input
            type="checkbox"
            checked={allowRegistration}
            onChange={(e) => setAllowRegistration(e.target.checked)}
            className="w-4 h-4 accent-[#3B82F6] shrink-0"
          />
        </label>
        <label className="p-5 rounded-xl bg-[rgba(5,9,20,0.52)] border border-[rgba(186,206,240,0.10)] flex items-center justify-between gap-4 cursor-pointer">
          <div className="space-y-1">
            <span className="text-[13.5px] text-[#F5F7FB] font-medium block">Maintenance Mode Flag</span>
            <span className="text-xs text-[#A6B4CB]">Records maintenance state in platform settings</span>
          </div>
          <input
            type="checkbox"
            checked={maintenanceMode}
            onChange={(e) => setMaintenanceMode(e.target.checked)}
            className="w-4 h-4 accent-[#DFB95B] shrink-0"
          />
        </label>
      </div>

      <div>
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
          className="h-10 px-5 rounded-xl neural-btn-primary text-[13px] font-medium cursor-pointer"
        >
          Save Platform Settings
        </button>
      </div>
    </div>
  );
}
