import React from "react";
import { Award, Check, Copy, Edit3, FileDown, Info, Lock } from "lucide-react";
import { RESUME_TEMPLATES } from "../../data/resumeTemplates";
import { computeLineDiff, type SuggestionStateEntry, type UnifiedSuggestionItem } from "./editorUtils";

interface ScannerComparisonAndExportTabsProps {
  activeTab: string;
  realScanData: any;
  resumeId: string | null;
  uploadedFileName?: string;
  originalFormat: string;
  defaultExportFormat: string;
  convertedFromFormat?: string;
  hasOriginalFile: boolean;
  targetRole: string;
  baseScore: number;
  baseMatch: number;
  projectedScore: number;
  hasWorkingEdits: boolean;
  workingRevisedText: string;
  editorText: string;
  roadmapRecommendations: any[];
  unifiedSuggestions: UnifiedSuggestionItem[];
  suggestionStates: Record<string, SuggestionStateEntry>;
  isOptimized: boolean;
  isRescanning: boolean;
  isExporting: boolean;
  handleOptimizeAll: () => void;
  handleRescanRevisedText: () => void;
  onExportDocument: (variant: "edited" | "original", format: "same" | "pdf" | "docx" | "rtf" | "txt" | "md") => void;
  onOpenEditor: () => void;
  originalScrollRef: React.RefObject<HTMLDivElement | null>;
  optimizedScrollRef: React.RefObject<HTMLDivElement | null>;
  syncScroll: boolean;
  setSyncScroll: React.Dispatch<React.SetStateAction<boolean>>;
  onScrollSync: (source: "original" | "optimized") => void;
  selectedTemplateId: string;
  setSelectedTemplateId: React.Dispatch<React.SetStateAction<string>>;
  copiedTemplateId: string | null;
  handleCopyTemplate: (tmpl: any) => void;
  handleDownloadTemplateFile: (tmpl: any) => void;
  handleDownloadReport: (title: string, format: string) => void;
  triggerToast: (text: string, type?: "success" | "info" | "error") => void;
}

export default function ScannerComparisonAndExportTabs({
  activeTab,
  realScanData,
  resumeId,
  uploadedFileName,
  originalFormat,
  defaultExportFormat,
  convertedFromFormat,
  hasOriginalFile,
  targetRole,
  baseScore,
  baseMatch,
  projectedScore,
  hasWorkingEdits,
  workingRevisedText,
  editorText,
  roadmapRecommendations,
  unifiedSuggestions,
  suggestionStates,
  isOptimized,
  isRescanning,
  isExporting,
  handleOptimizeAll,
  handleRescanRevisedText,
  onExportDocument,
  onOpenEditor,
  originalScrollRef,
  optimizedScrollRef,
  syncScroll,
  setSyncScroll,
  onScrollSync,
  selectedTemplateId,
  setSelectedTemplateId,
  copiedTemplateId,
  handleCopyTemplate,
  handleDownloadTemplateFile,
  handleDownloadReport,
  triggerToast
}: ScannerComparisonAndExportTabsProps) {
  if (activeTab === "after") {
    const baselineText = realScanData?.parsedText || "";
    const activeUpdatedText = editorText || workingRevisedText || baselineText;
    const diffSegments = computeLineDiff(baselineText, activeUpdatedText);
    const addedCount = diffSegments.filter((d) => d.type === "added").length;
    const removedCount = diffSegments.filter((d) => d.type === "removed").length;
    const acceptedSuggestions = unifiedSuggestions.filter(
      (s) => suggestionStates[s.id]?.status === "accepted"
    );
    const rejectedSuggestions = unifiedSuggestions.filter(
      (s) => suggestionStates[s.id]?.status === "rejected"
    );

    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
                Before vs After Resume Comparison
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] text-[var(--text-muted)] inline-flex items-center gap-1">
                <Lock className="h-3 w-3" strokeWidth={1.5} />
                Read-only Diff View
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              Comparing immutable original text against your current edited document (+{addedCount} added, -{removedCount} removed · {acceptedSuggestions.length} accepted, {rejectedSuggestions.length} rejected).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={syncScroll}
                onChange={(e) => setSyncScroll(e.target.checked)}
                className="rounded border-[var(--border-strong)] cursor-pointer"
              />
              <span>Synchronize scroll</span>
            </label>
            <button
              type="button"
              onClick={onOpenEditor}
              className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Edit in Document Editor</span>
            </button>
            <button
              type="button"
              onClick={handleOptimizeAll}
              disabled={isOptimized}
              className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono font-medium disabled:opacity-50 cursor-pointer"
            >
              {isOptimized ? "All Drafted" : "Apply All Rewrites"}
            </button>
            <button
              type="button"
              onClick={handleRescanRevisedText}
              disabled={isRescanning || !activeUpdatedText.trim()}
              className="h-8 px-3 btn-primary rounded-lg text-xs font-mono font-medium disabled:opacity-50 cursor-pointer"
            >
              {isRescanning ? "Rescanning..." : "Rescan Revised Text"}
            </button>
          </div>
        </div>

        {/* Read-only side-by-side line diff */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:h-[460px]">
          <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col h-full overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
              <span className="text-xs font-medium text-[var(--negative)] font-mono">Original resume (immutable)</span>
              <span className="text-xs font-mono text-[var(--text-muted)]">-{removedCount} removed</span>
            </div>

            <div
              ref={originalScrollRef}
              onScroll={() => onScrollSync("original")}
              className="p-4 overflow-y-auto flex-1 font-mono text-xs leading-relaxed space-y-1.5 select-text"
            >
              {diffSegments.filter((d) => d.type !== "added").length > 0 ? (
                diffSegments
                  .filter((d) => d.type !== "added")
                  .map((seg, idx) => (
                    <div
                      key={idx}
                      className={`px-2.5 py-1 rounded ${
                        seg.type === "removed"
                          ? "bg-[var(--negative)]/15 text-[var(--negative)] border border-[var(--negative)]/30"
                          : "text-[var(--text-secondary)]"
                      }`}
                    >
                      {seg.type === "removed" ? `- ${seg.text}` : `  ${seg.text}`}
                    </div>
                  ))
              ) : (
                <p className="text-[var(--text-muted)]">No original content available.</p>
              )}
            </div>
          </div>

          <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col h-full overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex justify-between items-center shrink-0">
              <span className="text-xs font-medium text-[var(--positive)] font-mono">Edited document (read-only diff)</span>
              <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                +{addedCount} added ·{" "}
                {hasWorkingEdits && projectedScore > baseScore
                  ? `Measured: ${baseScore}% · Draft est. ~${projectedScore}%`
                  : `Measured ATS: ${baseScore}%`}
              </span>
            </div>

            <div
              ref={optimizedScrollRef}
              onScroll={() => onScrollSync("optimized")}
              className="p-4 overflow-y-auto flex-1 font-mono text-xs leading-relaxed space-y-1.5 select-text"
            >
              {diffSegments.filter((d) => d.type !== "removed").length > 0 ? (
                diffSegments
                  .filter((d) => d.type !== "removed")
                  .map((seg, idx) => (
                    <div
                      key={idx}
                      className={`px-2.5 py-1 rounded ${
                        seg.type === "added"
                          ? "bg-[var(--positive)]/15 text-[var(--positive)] border border-[var(--positive)]/30"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {seg.type === "added" ? `+ ${seg.text}` : `  ${seg.text}`}
                    </div>
                  ))
              ) : (
                <p className="text-[var(--text-muted)]">No edited content available.</p>
              )}
            </div>
          </div>
        </div>

        {/* Accepted vs Rejected Decision Summary */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--positive)]/35 space-y-2">
            <div className="text-[var(--positive)] font-medium">
              Accepted Suggestions ({acceptedSuggestions.length})
            </div>
            {acceptedSuggestions.length === 0 ? (
              <p className="text-[var(--text-muted)]">No suggestions accepted yet.</p>
            ) : (
              acceptedSuggestions.map((s) => (
                <div key={s.id} className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                  <div className="text-[var(--text-primary)] font-medium">{s.title}</div>
                  <div className="text-[var(--positive)] mt-0.5">
                    {(suggestionStates[s.id]?.customSuggested ?? s.suggested) || ""}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--negative)]/35 space-y-2">
            <div className="text-[var(--negative)] font-medium">
              Rejected Suggestions — Excluded from Export ({rejectedSuggestions.length})
            </div>
            {rejectedSuggestions.length === 0 ? (
              <p className="text-[var(--text-muted)]">No rejected suggestions.</p>
            ) : (
              rejectedSuggestions.map((s) => (
                <div key={s.id} className="p-2 rounded bg-[var(--bg-card)] border border-[var(--border-hairline)] opacity-80">
                  <div className="text-[var(--text-primary)] font-medium">{s.title}</div>
                  <div className="text-[var(--text-muted)] line-through mt-0.5">{s.suggested}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "recruiter") {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">
            Recruiter Assessment Matrix
          </h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Simulated 7-second ATS & Hiring Manager initial screen evaluation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <h4 className="text-sm font-medium text-[var(--text-primary)] flex items-center gap-2 border-b border-[var(--border-hairline)] pb-2.5">
              <Award className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
              <span>Decision metrics</span>
            </h4>
            <div className="space-y-3 text-xs font-mono">
              {[
                { label: "Formatting quality", val: `${realScanData?.analysis?.sections?.formatting?.score ?? baseScore}%` },
                { label: "Measured ATS composite", val: `${baseScore}%` },
                { label: "Technical depth", val: `${realScanData?.analysis?.sections?.skills?.score ?? baseMatch}%` },
                { label: "Executive seniority signal", val: realScanData?.seniorityLevel || "Senior" }
              ].map((m) => (
                <div key={m.label} className="flex justify-between items-center py-2 border-b border-[var(--border-hairline)]">
                  <span className="text-[var(--text-secondary)]">{m.label}</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">{m.val}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
            <h4 className="text-sm font-medium text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-2.5">
              Recruiter verdict
            </h4>
            <div className="space-y-4 text-xs leading-relaxed">
              <div className="space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] font-mono flex justify-between">
                  <span>Alignment rating</span>
                  <span className="text-[var(--accent-ink)] tabular-nums">
                    {realScanData?.roleAlignment?.targetRoleAlignmentScore ?? baseMatch}%
                  </span>
                </span>
                <div className="w-full bg-[var(--bg-raised)] h-1.5 rounded-full overflow-hidden">
                  <div
                    className="bg-[var(--accent)] h-full rounded-full"
                    style={{ width: `${realScanData?.roleAlignment?.targetRoleAlignmentScore ?? baseMatch}%` }}
                  />
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-3">
                <div>
                  <span className="text-xs text-[var(--text-muted)] font-mono block">Detected profile role</span>
                  <span className="font-medium text-[var(--accent-ink)] text-sm font-mono block mt-0.5">
                    {realScanData?.roleAlignment?.detectedCurrentRole || targetRole}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--text-muted)] font-mono block">Desired target role</span>
                  <span className="font-medium text-[var(--positive)] text-sm font-mono block mt-0.5">{targetRole}</span>
                </div>
              </div>

              <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-1.5">
                <span className="text-xs text-[var(--text-muted)] font-mono block">Alignment critique</span>
                <p className="text-[var(--text-secondary)] leading-relaxed">
                  {realScanData?.roleAlignment?.targetRoleAlignmentFeedback ||
                    realScanData?.analysis?.summary ||
                    `Review missing keywords and quantified bullet suggestions for ${targetRole} roles.`}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // activeTab === "downloads"
  const activeTemplate = RESUME_TEMPLATES.find((t) => t.id === selectedTemplateId) || RESUME_TEMPLATES[0];
  const defaultExtUpper = defaultExportFormat.toUpperCase();

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h3 className="text-[var(--text-primary)] text-base font-medium tracking-tight">Download Center</h3>
        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
          Download your edited document in your uploaded format, preserve/download your untouched original file, or export ATS reports.
        </p>
      </div>

      {/* Same-Format Edited & Original File Exports */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-5 bg-[var(--bg-raised)] border border-[var(--accent)]/45 rounded-xl flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-card)] border border-[var(--border-hairline)] px-2 py-0.5 rounded">
                {convertedFromFormat ? `${defaultExtUpper} (from .${convertedFromFormat.toUpperCase()})` : defaultExtUpper}
              </span>
              <span className="text-[11px] font-mono text-[var(--positive)]">Accepted edits included</span>
            </div>
            <h4 className="text-sm font-semibold text-[var(--text-primary)]">
              Download Edited Resume ({defaultExtUpper})
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {originalFormat === "docx"
                ? "Patches OOXML paragraphs inside your preserved DOCX while keeping original styles, headers, tables, and margins."
                : originalFormat === "pdf"
                ? "Generates a clean multi-page ATS PDF from your saved edits while avoiding coordinate text overlap."
                : originalFormat === "doc"
                ? "Legacy binary .doc cannot be edited safely in-place; downloads your edited document as clean .DOCX."
                : originalFormat === "rtf"
                ? "Exports your edited document directly as a clean .RTF rich text document with headings and lists."
                : "Exports your edited document in its original text format."}
            </p>
          </div>
          <button
            type="button"
            disabled={!resumeId || isExporting}
            onClick={() => onExportDocument("edited", "same")}
            className="w-full h-9 btn-primary rounded-lg text-xs font-mono font-medium flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileDown className="h-4 w-4" strokeWidth={1.5} />
            <span>{isExporting ? "Generating..." : `Download Edited ${defaultExtUpper}`}</span>
          </button>
        </div>

        <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[var(--text-secondary)] bg-[var(--bg-card)] border border-[var(--border-hairline)] px-2 py-0.5 rounded">
                {originalFormat.toUpperCase()}
              </span>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">Unmodified binary</span>
            </div>
            <h4 className="text-sm font-medium text-[var(--text-primary)]">
              Download Original Uploaded File
            </h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Retrieves your untouched original uploaded file ({uploadedFileName || "Resume"}) separately from edited revisions.
            </p>
          </div>
          <button
            type="button"
            disabled={!resumeId || !hasOriginalFile || isExporting}
            onClick={() => onExportDocument("original", "same")}
            className="w-full h-9 btn-secondary rounded-lg text-xs font-mono font-medium flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer"
          >
            <FileDown className="h-4 w-4" strokeWidth={1.5} />
            <span>{hasOriginalFile ? `Download Original ${originalFormat.toUpperCase()}` : "Original Binary Unavailable"}</span>
          </button>
        </div>
      </div>

      {/* Alternative Clean Formats & Reports */}
      <div className="space-y-3">
        <div className="text-xs font-mono text-[var(--text-muted)]">
          Alternative clean ATS formats & audit reports
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            disabled={!resumeId || isExporting}
            onClick={() => onExportDocument("edited", "pdf")}
            className="h-9 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Export Edited as PDF</span>
          </button>
          <button
            type="button"
            disabled={!resumeId || isExporting}
            onClick={() => onExportDocument("edited", "docx")}
            className="h-9 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Export Edited as DOCX</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadReport("Full ATS Audit Report", "JSON")}
            className="h-9 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Download Audit JSON</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownloadReport("Recruiter Strategy Brief", "TXT")}
            className="h-9 px-3 btn-secondary rounded-lg text-xs font-mono flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Download Strategy Brief</span>
          </button>
        </div>
      </div>

      <div className="pt-6 border-t border-[var(--border-hairline)] space-y-6">
        <div>
          <h4 className="text-sm font-medium text-[var(--text-primary)]">ATS-Compliant Base Resume Templates</h4>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Copy or download single-column plain-text templates designed for linear ATS parsing.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-2">
              <span className="text-xs text-[var(--text-muted)] font-mono block">Available frameworks</span>
              <div className="space-y-2">
                {RESUME_TEMPLATES.map((tmpl) => {
                  const isSelected = tmpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tmpl.id}
                      onClick={() => setSelectedTemplateId(tmpl.id)}
                      className={`w-full p-3.5 text-left rounded-xl border transition-colors flex flex-col gap-1 cursor-pointer ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:bg-[var(--bg-raised)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span className="text-xs font-medium font-mono text-[var(--text-primary)]">{tmpl.name}</span>
                      <span className="text-xs text-[var(--text-secondary)] leading-normal line-clamp-2">
                        {tmpl.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-3">
              <h5 className="text-xs text-[var(--accent-ink)] font-medium font-mono flex items-center gap-1.5">
                <Info className="h-4 w-4" strokeWidth={1.5} />
                <span>Optimization insights</span>
              </h5>
              <ul className="space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeTemplate.tips.map((tip, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="text-[var(--accent-ink)] font-mono tabular-nums">0{idx + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl overflow-hidden flex flex-col h-[520px]">
            <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--bg-card)] flex flex-col sm:flex-row justify-between sm:items-center gap-2 shrink-0">
              <div>
                <h5 className="text-sm font-medium text-[var(--text-primary)]">{activeTemplate.name}</h5>
                <span className="text-xs font-mono text-[var(--accent-ink)]">{activeTemplate.category}</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleCopyTemplate(activeTemplate)}
                  className="px-3 py-1.5 btn-secondary text-xs font-mono rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedTemplateId === activeTemplate.id ? (
                    <Check className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                  )}
                  <span>{copiedTemplateId === activeTemplate.id ? "Copied" : "Copy"}</span>
                </button>
                <button
                  onClick={() => handleDownloadTemplateFile(activeTemplate)}
                  className="px-3 py-1.5 btn-primary text-xs font-mono rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Download</span>
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 font-mono text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap select-all">
              {activeTemplate.rawText}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
