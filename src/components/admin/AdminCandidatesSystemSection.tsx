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
        <div>
          <span className="font-medium text-[#F4F7FC]">{i.company}</span>
          <p className="text-[11px] font-mono text-[#A2AEC1]">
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
      render: (i) => <span className="font-mono text-xs text-[#A2AEC1]">{i.userEmail}</span>
    },
    {
      key: "score",
      label: "Score",
      sortable: true,
      sortValue: (i) => i.score,
      render: (i) => (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono neural-gold-pill tabular-nums">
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
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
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
            className="h-8 px-2.5 rounded-lg neural-btn-secondary text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Inspect</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-[#6E7F9B]">Metadata Only</span>
        )
    }
  ];

  return (
    <div className="space-y-6 neural-enter">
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
        <div className="neural-glass rounded-2xl p-5 border border-[rgba(229,193,88,0.36)] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-[#F4F7FC]">
              Audited Interview Content: {inspectedContent.title}
            </h4>
            <button type="button" onClick={onClearInspected} className="p-1 text-[#A2AEC1] hover:text-[#F4F7FC] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(148,179,232,0.14)] text-xs font-mono text-[#A2AEC1] max-h-80 overflow-auto whitespace-pre-wrap">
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
        <div>
          <span className="font-medium text-[#F4F7FC]">{r.resumeName}</span>
          <p className="text-[11px] font-mono text-[#A2AEC1]">{r.targetRole || "General"} · {Math.round(r.fileSize / 1024)} KB</p>
        </div>
      )
    },
    {
      key: "userEmail",
      label: "Owner",
      sortable: true,
      sortValue: (r) => r.userEmail,
      render: (r) => <span className="font-mono text-xs text-[#A2AEC1]">{r.userEmail}</span>
    },
    {
      key: "atsScore",
      label: "ATS Score",
      sortable: true,
      sortValue: (r) => r.atsScore,
      render: (r) => (
        <span className="px-2 py-0.5 rounded-full text-[11px] font-mono neural-blue-pill tabular-nums">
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
        <span className="text-[11px] font-mono text-[#A2AEC1] tabular-nums">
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
            className="h-8 px-2.5 rounded-lg neural-btn-secondary text-xs inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Inspect</span>
          </button>
        ) : (
          <span className="text-[11px] font-mono text-[#6E7F9B]">Metadata Only</span>
        )
    }
  ];

  return (
    <div className="space-y-6 neural-enter">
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
        <div className="neural-glass rounded-2xl p-5 border border-[rgba(229,193,88,0.36)] space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-[#F4F7FC]">
              Audited Resume Content: {inspectedContent.title}
            </h4>
            <button type="button" onClick={onClearInspected} className="p-1 text-[#A2AEC1] hover:text-[#F4F7FC] cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(148,179,232,0.14)] text-xs font-mono text-[#A2AEC1] max-h-80 overflow-auto whitespace-pre-wrap">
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
      <div className="neural-glass-card rounded-2xl p-6 text-xs font-mono text-[#A2AEC1]">
        Collecting runtime diagnostics...
      </div>
    );
  }

  return (
    <div className="space-y-6 neural-enter">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
      <div className="neural-glass-card rounded-2xl p-6 text-xs font-mono text-[#A2AEC1]">
        Platform settings unavailable or loading.
      </div>
    );
  }

  return (
    <div className="neural-glass-card rounded-2xl p-5 space-y-4 neural-enter">
      <h3 className="text-sm font-medium text-[#F4F7FC] flex items-center gap-2">
        <Settings className="h-4 w-4 text-[#60A5FA]" />
        <span>Platform Access &amp; Operational Controls</span>
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        <label className="p-4 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] flex items-center justify-between cursor-pointer">
          <div>
            <span className="text-[#F4F7FC] font-medium block">Allow Public Candidate Registration</span>
            <span className="text-[11px] text-[#A2AEC1]">Controls public sign-up on /api/register</span>
          </div>
          <input
            type="checkbox"
            checked={allowRegistration}
            onChange={(e) => setAllowRegistration(e.target.checked)}
            className="w-4 h-4 accent-[#3B82F6]"
          />
        </label>
        <label className="p-4 rounded-xl bg-[rgba(5,9,20,0.58)] border border-[rgba(148,179,232,0.14)] flex items-center justify-between cursor-pointer">
          <div>
            <span className="text-[#F4F7FC] font-medium block">Maintenance Mode Flag</span>
            <span className="text-[11px] text-[#A2AEC1]">Records maintenance state in platform settings</span>
          </div>
          <input
            type="checkbox"
            checked={maintenanceMode}
            onChange={(e) => setMaintenanceMode(e.target.checked)}
            className="w-4 h-4 accent-[#E5C158]"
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
        className="h-9 px-4 rounded-xl neural-btn-primary text-xs font-medium cursor-pointer"
      >
        Save Platform Settings
      </button>
    </div>
  );
}
