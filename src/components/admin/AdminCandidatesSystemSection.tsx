import React, { useState, useEffect } from "react";
import { FileText, Mic, Server, Settings, Eye, X, Cpu, HardDrive, Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { UserProfile } from "../../types";
import { formatDisplayDateTime } from "../../lib/dateUtils";
import { hasAdminPermission, NeuralDataTable, NeuralStatCard, ReasonPromptState, SectionFetchState, SectionStateGate, TableColumn } from "./AdminShared";

export interface AdminInterviewMetaUI {
  id: string;
  userEmail: string;
  company: string;
  role: string;
  difficulty: string;
  state?: string;
  score: number;
  timeTaken: string;
  questionsCount?: number;
  answersCount?: number;
  hasEvaluation?: boolean;
  evaluationRating?: string | null;
  evaluationIssue?: string;
  createdAt: string;
}

export interface InterviewsSummaryUI {
  totalCount: number;
  completedCount: number;
  activeCount: number;
  cancelledCount: number;
  incompleteEvalCount: number;
  completionRate: number;
  avgScore: number | null;
}

export interface AdminResumeMetaUI {
  id: string;
  userEmail: string;
  resumeName: string;
  originalFormat?: string | null;
  hasOriginalStorage?: boolean;
  hasEditedStorage?: boolean;
  lastExportFormat?: string | null;
  parsingStatus?: string;
  atsScore: number;
  matchScore?: number;
  targetRole?: string;
  fileSize: number;
  createdAt: string;
}

export interface ResumesSummaryUI {
  totalCount: number;
  avgAtsScore: number | null;
  incompleteParseCount: number;
  editedOrExportedCount: number;
}

export interface SystemHealthUI {
  nodeVersion: string;
  environment: string;
  deploymentPlatform?: string;
  serviceRevision?: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  heapUsedMb: number;
  databaseOk?: boolean;
  databasePathMode: string;
  databaseSizeBytes: number | null;
  resumeStorage?: { pathMode: string; fileCount: number; totalBytes: number };
  persistenceAdvisory?: string;
  apiMetrics?: {
    startedAt: string;
    totalApiRequests: number;
    totalApi5xxErrors: number;
    totalApi4xxErrors: number;
    errorRatePercent: number;
    activeApiRequests: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
  };
  processingHealth?: {
    incompleteResumesCount: number;
    incompleteInterviewsCount: number;
    failedAiCalls24h: number;
  };
  smtpConfigured: boolean;
  emailConfigured?: boolean;
  emailProvider?: string;
  emailMode?: string;
  geminiConfigured: boolean;
  pythonRagReady: boolean;
  pythonStats?: any;
  auditSink?: {
    stdoutJsonEnabled: boolean;
    webhookConfigured: boolean;
    forwardedCount: number;
    failedCount: number;
    lastError: string | null;
  };
}

interface ResumeDiffLine {
  kind: "same" | "added" | "removed";
  line: string;
}

function computeResumeLineDiff(originalText: string, editedText: string): ResumeDiffLine[] {
  const a = (originalText || "").replace(/\r\n/g, "\n").split("\n").slice(0, 350);
  const b = (editedText || "").replace(/\r\n/g, "\n").split("\n").slice(0, 350);
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const diff: ResumeDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ kind: "same", line: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ kind: "removed", line: a[i] });
      i++;
    } else {
      diff.push({ kind: "added", line: b[j] });
      j++;
    }
  }
  while (i < m) diff.push({ kind: "removed", line: a[i++] });
  while (j < n) diff.push({ kind: "added", line: b[j++] });
  return diff;
}

export function AdminInterviewsSection({
  currentUser,
  interviews,
  total,
  summary,
  page,
  pageSize,
  search,
  stateFilter,
  fetchState,
  inspectedContent,
  onSearchChange,
  onStateFilterChange,
  onPageChange,
  onRetry,
  onInspectInterview,
  onClearInspected,
  onRequestReason
}: {
  currentUser: UserProfile;
  interviews: AdminInterviewMetaUI[];
  total: number;
  summary: InterviewsSummaryUI | null;
  page: number;
  pageSize: number;
  search: string;
  stateFilter: string;
  fetchState?: SectionFetchState;
  inspectedContent: { type: "interview" | "resume"; title: string; payload: any } | null;
  onSearchChange: (v: string) => void;
  onStateFilterChange: (v: string) => void;
  onPageChange: (nextPage: number) => void;
  onRetry?: () => void;
  onInspectInterview: (id: string, reason: string) => Promise<void>;
  onClearInspected: () => void;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [inspectTab, setInspectTab] = useState<"diff" | "text" | "json">("diff");
  const canReadContent = hasAdminPermission(currentUser, "candidates:content_read");

  useEffect(() => {
    if (inspectedContent?.type === "resume") {
      const hasEdits = Boolean(
        inspectedContent.payload?.editorText &&
          inspectedContent.payload.editorText !== inspectedContent.payload?.parsedContent
      );
      setInspectTab(showRawJson ? "json" : hasEdits ? "diff" : "text");
    }
  }, [inspectedContent, showRawJson]);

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
      key: "state",
      label: "State / Eval",
      sortable: true,
      sortValue: (i) => i.state || "",
      render: (i) => (
        <div className="space-y-0.5 text-xs">
          <span className={`font-mono block ${i.state === "COMPLETED" ? "text-[#34D399]" : "text-[#7BB0FF]"}`}>
            {i.state || "COMPLETED"}
          </span>
          <span className="text-[#8494B0] block">
            {i.answersCount ?? 0}/{i.questionsCount ?? 0} answers · {i.timeTaken}
          </span>
          {i.evaluationIssue && (
            <span className="text-[#F87171] block">{i.evaluationIssue}</span>
          )}
        </div>
      )
    },
    {
      key: "score",
      label: "Score",
      sortable: true,
      sortValue: (i) => i.score,
      render: (i) => (
        <div className="space-y-0.5">
          <span className="text-xs font-mono font-medium text-[#DFB95B] tabular-nums block">
            {i.score}/100
          </span>
          {i.evaluationRating && <span className="text-[11px] text-[#A6B4CB] block">{i.evaluationRating}</span>}
        </div>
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
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <NeuralStatCard
            label="Total Interviews"
            value={summary.totalCount}
            sub={`${summary.activeCount} active · ${summary.cancelledCount} cancelled`}
            icon={Mic}
            tone="blue"
          />
          <NeuralStatCard
            label="Completion Rate"
            value={`${summary.completionRate}%`}
            sub={`${summary.completedCount} completed`}
            icon={CheckCircle2}
            tone="emerald"
          />
          <NeuralStatCard
            label="Average Score"
            value={summary.avgScore != null ? `${summary.avgScore}%` : "—"}
            sub="Across completed sessions"
            icon={Activity}
            tone="gold"
          />
          <NeuralStatCard
            label="Incomplete Evaluations"
            value={summary.incompleteEvalCount}
            sub="Completed missing evaluation data"
            icon={AlertTriangle}
            tone={summary.incompleteEvalCount > 0 ? "rose" : "emerald"}
          />
        </div>
      )}

      <NeuralDataTable
        title="Interview Metadata Ledger"
        subtitle="Candidate answers remain hidden unless unlocked with candidates:content_read + audit reason"
        icon={Mic}
        rows={interviews}
        columns={columns}
        rowKey={(i) => i.id}
        pageSize={pageSize}
        totalOverride={total}
        pageOverride={page}
        onPageChange={onPageChange}
        loading={fetchState?.loading}
        error={fetchState?.error}
        onRetry={onRetry}
        searchValue={search}
        onSearchChange={onSearchChange}
        searchPlaceholder="Search company, role, candidate..."
        filterSlot={
          <select
            aria-label="Filter interview state"
            value={stateFilter}
            onChange={(e) => onStateFilterChange(e.target.value)}
            className="h-10 px-3 rounded-xl neural-input text-[13px]"
          >
            <option value="">All States</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="EVALUATING">EVALUATING</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        }
        emptyMessage="No interview sessions recorded."
      />

      {inspectedContent?.type === "interview" && (
        <div className="neural-glass rounded-2xl p-6 sm:p-7 border border-[rgba(223,185,91,0.34)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h4 className="text-[15px] font-semibold text-[#F5F7FB]">
              Audited Interview Content: {inspectedContent.title}
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowRawJson((p) => !p)}
                className="h-8 px-3 rounded-lg neural-btn-secondary text-xs cursor-pointer"
              >
                {showRawJson ? "Structured View" : "Raw JSON"}
              </button>
              <button type="button" onClick={onClearInspected} className="p-1.5 text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {showRawJson ? (
            <pre className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-xs font-mono text-[#A6B4CB] max-h-80 overflow-auto whitespace-pre-wrap">
              {JSON.stringify(inspectedContent.payload, null, 2)}
            </pre>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] space-y-1.5">
                <div className="font-medium text-[#DFB95B]">
                  Rating: {inspectedContent.payload?.evaluation?.overallRating || "—"} ({inspectedContent.payload?.score ?? 0}%)
                </div>
                <p className="text-[#A6B4CB] leading-relaxed">
                  {inspectedContent.payload?.evaluation?.overallFeedback || "No summary evaluation recorded."}
                </p>
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {(inspectedContent.payload?.answers || []).map((a: any, idx: number) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.10)] space-y-1">
                    <span className="font-medium text-[#7BB0FF] block">
                      Q{idx + 1}: {a.questionText}
                    </span>
                    <p className="text-[#F5F7FB] whitespace-pre-wrap leading-relaxed">{a.answerText}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminResumesSection({
  currentUser,
  resumes,
  total,
  summary,
  page,
  pageSize,
  search,
  formatFilter,
  fetchState,
  inspectedContent,
  onSearchChange,
  onFormatFilterChange,
  onPageChange,
  onRetry,
  onInspectResume,
  onClearInspected,
  onRequestReason
}: {
  currentUser: UserProfile;
  resumes: AdminResumeMetaUI[];
  total: number;
  summary: ResumesSummaryUI | null;
  page: number;
  pageSize: number;
  search: string;
  formatFilter: string;
  fetchState?: SectionFetchState;
  inspectedContent: { type: "interview" | "resume"; title: string; payload: any } | null;
  onSearchChange: (v: string) => void;
  onFormatFilterChange: (v: string) => void;
  onPageChange: (nextPage: number) => void;
  onRetry?: () => void;
  onInspectResume: (id: string, reason: string) => Promise<void>;
  onClearInspected: () => void;
  onRequestReason: (prompt: ReasonPromptState) => void;
}) {
  const [showRawJson, setShowRawJson] = useState(false);
  const [inspectTab, setInspectTab] = useState<"diff" | "text" | "json">("diff");
  const canReadContent = hasAdminPermission(currentUser, "candidates:content_read");

  useEffect(() => {
    if (inspectedContent?.type === "resume") {
      const hasEdits = Boolean(
        inspectedContent.payload?.editorText &&
          inspectedContent.payload.editorText !== inspectedContent.payload?.parsedContent
      );
      setInspectTab(showRawJson ? "json" : hasEdits ? "diff" : "text");
    }
  }, [inspectedContent, showRawJson]);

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
            {r.targetRole || "General"} · <span className="font-mono uppercase">{r.originalFormat || "file"}</span> ·{" "}
            <span className="font-mono">{Math.round(r.fileSize / 1024)} KB</span>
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
      key: "parsingStatus",
      label: "Processing / Storage",
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <span className={`font-mono block ${r.parsingStatus === "parsed" ? "text-[#34D399]" : "text-[#F87171]"}`}>
            {r.parsingStatus || "parsed"}
          </span>
          <span className="text-[#8494B0] font-mono block">
            {r.hasOriginalStorage ? "orig saved" : "no orig"}
            {r.hasEditedStorage ? " · edited saved" : ""}
          </span>
        </div>
      )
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
      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <NeuralStatCard
            label="Total Resumes"
            value={summary.totalCount}
            sub={`${summary.editedOrExportedCount} edited or exported`}
            icon={FileText}
            tone="blue"
          />
          <NeuralStatCard
            label="Average ATS Score"
            value={summary.avgAtsScore != null ? `${summary.avgAtsScore}%` : "—"}
            sub="Measured across stored scans"
            icon={Activity}
            tone="gold"
          />
          <NeuralStatCard
            label="Incomplete Parses"
            value={summary.incompleteParseCount}
            sub="Parsed text < 50 characters"
            icon={AlertTriangle}
            tone={summary.incompleteParseCount > 0 ? "rose" : "emerald"}
          />
          <NeuralStatCard
            label="Original Preservation"
            value="Separated"
            sub="Original vs edited artifacts stored separately"
            icon={HardDrive}
            tone="emerald"
          />
        </div>
      )}

      <NeuralDataTable
        title="Resume Scans & ATS Metadata"
        subtitle="Raw resume text is excluded unless accessed explicitly with candidates:content_read"
        icon={FileText}
        rows={resumes}
        columns={columns}
        rowKey={(r) => r.id}
        pageSize={pageSize}
        totalOverride={total}
        pageOverride={page}
        onPageChange={onPageChange}
        loading={fetchState?.loading}
        error={fetchState?.error}
        onRetry={onRetry}
        searchValue={search}
        onSearchChange={onSearchChange}
        searchPlaceholder="Search filename, target role, email..."
        filterSlot={
          <select
            aria-label="Filter resume format"
            value={formatFilter}
            onChange={(e) => onFormatFilterChange(e.target.value)}
            className="h-10 px-3 rounded-xl neural-input text-[13px]"
          >
            <option value="">All Formats</option>
            <option value="pdf">PDF</option>
            <option value="docx">DOCX</option>
            <option value="doc">DOC</option>
            <option value="rtf">RTF</option>
            <option value="txt">TXT</option>
            <option value="md">MD</option>
          </select>
        }
        emptyMessage="No resume scans uploaded."
      />

      {inspectedContent?.type === "resume" && (() => {
        const p = inspectedContent.payload || {};
        const origText = String(p.parsedContent || "");
        const editedText = String(p.editorText || "");
        const hasEdits = Boolean(editedText && editedText !== origText);
        const diffLines = hasEdits ? computeResumeLineDiff(origText, editedText) : [];
        const addedCount = diffLines.filter((d) => d.kind === "added").length;
        const removedCount = diffLines.filter((d) => d.kind === "removed").length;
        const states = Object.values((p.suggestionStates || {}) as Record<string, string>);
        const acceptedCount = states.filter((s) => s === "accepted" || s === "edited").length;
        const rejectedCount = states.filter((s) => s === "rejected").length;
        const baselineAts = p.baselineAtsScore ?? p.atsScore ?? 0;
        const atsDelta = (p.atsScore ?? 0) - baselineAts;

        return (
          <div className="neural-glass rounded-2xl p-6 sm:p-7 border border-[rgba(223,185,91,0.34)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="text-[15px] font-semibold text-[#F5F7FB]">
                  Audited Resume Content: {inspectedContent.title}
                </h4>
                <p className="text-xs text-[#A6B4CB]">
                  Original ({p.originalFormat || "text"}) preserved separately ·{" "}
                  {p.lastExportFormat ? `Last exported: ${String(p.lastExportFormat).toUpperCase()}` : "Not exported yet"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-xl border border-[rgba(186,206,240,0.14)] p-0.5 bg-[#050914]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRawJson(false);
                      setInspectTab("diff");
                    }}
                    className={`h-7 px-2.5 rounded-lg text-xs cursor-pointer ${
                      inspectTab === "diff" ? "neural-btn-primary font-medium" : "text-[#A6B4CB]"
                    }`}
                  >
                    Structured Diff
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRawJson(false);
                      setInspectTab("text");
                    }}
                    className={`h-7 px-2.5 rounded-lg text-xs cursor-pointer ${
                      inspectTab === "text" ? "neural-btn-primary font-medium" : "text-[#A6B4CB]"
                    }`}
                  >
                    Original Text
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRawJson(true);
                      setInspectTab("json");
                    }}
                    className={`h-7 px-2.5 rounded-lg text-xs cursor-pointer ${
                      inspectTab === "json" ? "neural-btn-primary font-medium" : "text-[#A6B4CB]"
                    }`}
                  >
                    Raw JSON
                  </button>
                </div>
                <button
                  type="button"
                  aria-label="Close inspected resume"
                  onClick={onClearInspected}
                  className="p-1.5 text-[#A6B4CB] hover:text-[#F5F7FB] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                <span className="text-[#8494B0] block">Target Role</span>
                <span className="font-medium text-[#F5F7FB]">{p.targetRole || "General"}</span>
              </div>
              <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                <span className="text-[#8494B0] block">ATS Baseline → Current</span>
                <span className="font-mono text-[#7BB0FF]">
                  {baselineAts}% → {p.atsScore ?? 0}%
                  {atsDelta !== 0 ? ` (${atsDelta > 0 ? `+${atsDelta}` : atsDelta})` : ""}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                <span className="text-[#8494B0] block">Suggestion Disposition</span>
                <span className="font-mono text-[#DFB95B]">
                  {acceptedCount} applied · {rejectedCount} rejected
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[rgba(5,9,20,0.55)] border border-[rgba(186,206,240,0.10)]">
                <span className="text-[#8494B0] block">Artifact Storage</span>
                <span className="font-mono text-[#34D399]">
                  {p.originalStorageKey ? "Orig" : "No orig"} / {p.editedStorageKey ? "Edited" : "Unedited"}
                </span>
              </div>
            </div>

            {inspectTab === "json" ? (
              <pre className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-xs font-mono text-[#A6B4CB] max-h-80 overflow-auto whitespace-pre-wrap">
                {JSON.stringify(p, null, 2)}
              </pre>
            ) : inspectTab === "diff" ? (
              <div className="space-y-2.5 text-xs">
                {!hasEdits ? (
                  <div className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-[#A6B4CB]">
                    No saved edits diverge from the original parsed text.
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-4 font-mono text-[11px]">
                      <span className="text-[#34D399]">+{addedCount} added lines</span>
                      <span className="text-[#F87171]">-{removedCount} removed lines</span>
                    </div>
                    <div
                      aria-label="Structured resume diff"
                      className="rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] font-mono max-h-80 overflow-auto divide-y divide-[rgba(186,206,240,0.05)]"
                    >
                      {diffLines.map((d, idx) => (
                        <div
                          key={idx}
                          className={`px-3.5 py-1 whitespace-pre-wrap ${
                            d.kind === "added"
                              ? "bg-[rgba(52,211,153,0.10)] text-[#34D399]"
                              : d.kind === "removed"
                                ? "bg-[rgba(248,113,113,0.10)] text-[#F87171]"
                                : "text-[#8494B0]"
                          }`}
                        >
                          <span className="inline-block w-4 select-none">
                            {d.kind === "added" ? "+" : d.kind === "removed" ? "-" : " "}
                          </span>
                          {d.line || " "}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <pre className="p-4 rounded-xl bg-[#050914] border border-[rgba(186,206,240,0.12)] text-xs font-mono text-[#A6B4CB] max-h-72 overflow-auto whitespace-pre-wrap">
                {origText || editedText || "No extracted text stored."}
              </pre>
            )}
          </div>
        );
      })()}
    </div>
  );
}

export function AdminSystemMonitoringSection({
  health,
  fetchState,
  onRetry
}: {
  health: SystemHealthUI | null;
  fetchState?: SectionFetchState;
  onRetry?: () => void;
}) {
  return (
    <SectionStateGate
      state={fetchState}
      hasData={Boolean(health)}
      loadingLabel="Collecting runtime diagnostics…"
      onRetry={onRetry}
    >
      {health && (
        <div className="space-y-8 neural-enter">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <NeuralStatCard
              label="Process Uptime"
              value={`${health.uptimeSeconds}s`}
              sub={`${health.environment} · ${health.nodeVersion} · rev ${health.serviceRevision || "local"}`}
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
                sub={`Gemini: ${health.geminiConfigured ? "Ready" : "Missing"} · Email (${health.emailProvider || "smtp"}): ${(health.emailConfigured ?? health.smtpConfigured) ? "Ready" : "Dev"}${health.auditSink ? ` · Audit Sink: ${health.auditSink.webhookConfigured ? "Webhook" : health.auditSink.stdoutJsonEnabled ? "Stdout JSON" : "SQLite Only"}` : ""}`}
                icon={Server}
                tone={health.pythonRagReady ? "emerald" : "gold"}
              />
          </div>

          {health.apiMetrics && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <NeuralStatCard
                label="API Requests (Runtime)"
                value={health.apiMetrics.totalApiRequests}
                sub={`${health.apiMetrics.activeApiRequests} in-flight`}
                icon={Activity}
                tone="blue"
              />
              <NeuralStatCard
                label="API 5xx Error Rate"
                value={`${health.apiMetrics.errorRatePercent}%`}
                sub={`${health.apiMetrics.totalApi5xxErrors} 5xx · ${health.apiMetrics.totalApi4xxErrors} 4xx`}
                icon={AlertTriangle}
                tone={health.apiMetrics.errorRatePercent > 2 ? "rose" : "emerald"}
              />
              <NeuralStatCard
                label="API Latency (Avg / P95)"
                value={`${health.apiMetrics.avgLatencyMs} ms`}
                sub={`P95: ${health.apiMetrics.p95LatencyMs} ms`}
                icon={Cpu}
                tone="blue"
              />
              <NeuralStatCard
                label="Processing Health"
                value={
                  (health.processingHealth?.incompleteResumesCount ?? 0) +
                  (health.processingHealth?.incompleteInterviewsCount ?? 0)
                }
                sub={`${health.processingHealth?.incompleteResumesCount ?? 0} parse · ${health.processingHealth?.incompleteInterviewsCount ?? 0} eval · ${health.processingHealth?.failedAiCalls24h ?? 0} AI err`}
                icon={FileText}
                tone={
                  (health.processingHealth?.failedAiCalls24h ?? 0) > 0 ? "gold" : "emerald"
                }
              />
            </div>
          )}

          {health.persistenceAdvisory && (
            <div className="neural-glass-card rounded-2xl p-6 border border-[rgba(223,185,91,0.32)] space-y-2">
              <div className="flex items-center gap-2.5 text-[#DFB95B] text-[14px] font-semibold">
                <AlertTriangle className="h-4.5 w-4.5 shrink-0" />
                <span>Storage &amp; Cloud Run Persistence Advisory ({health.deploymentPlatform || "node"})</span>
              </div>
              <p className="text-[13px] text-[#A6B4CB] leading-relaxed">{health.persistenceAdvisory}</p>
              {health.resumeStorage && (
                <p className="text-xs font-mono text-[#8494B0]">
                  Resume local storage ({health.resumeStorage.pathMode}): {health.resumeStorage.fileCount} files ·{" "}
                  {Math.round(health.resumeStorage.totalBytes / 1024)} KB
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </SectionStateGate>
  );
}

export function AdminPlatformSettingsSection({
  currentUser,
  settings,
  fetchState,
  onRetry,
  onSaveSettings,
  onRequestReason
}: {
  currentUser: UserProfile;
  settings: { maintenance_mode: boolean; allow_registration: boolean } | null;
  fetchState?: SectionFetchState;
  onRetry?: () => void;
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
  if (!canConfigurePlatform) {
    return (
      <div className="neural-glass-card rounded-2xl p-7 text-[13px] text-[#DFB95B]">
        Permission denied: platform:configure is required to modify platform settings.
      </div>
    );
  }

  return (
    <SectionStateGate
      state={fetchState}
      hasData={Boolean(settings)}
      loadingLabel="Loading platform settings…"
      onRetry={onRetry}
    >
      {settings && (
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
                <span className="text-xs text-[#A6B4CB]">Enforces HTTP 503 on non-admin API routes when enabled</span>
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
      )}
    </SectionStateGate>
  );
}
