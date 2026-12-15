import React from "react";
import {
  Check,
  CheckCircle2,
  FileText,
  Maximize2,
  Printer,
  Search,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { buildMeasuredOverviewMetrics } from "./scannerData";

interface ScannerSummaryPanelsProps {
  realScanData: any;
  baseScore: number;
  baseMatch: number;
  projectedScore: number;
  previousMeasuredScore?: number | null;
  hasWorkingEdits: boolean;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  isFullscreen: boolean;
  setIsFullscreen: React.Dispatch<React.SetStateAction<boolean>>;
  originalScrollRef: React.RefObject<HTMLDivElement | null>;
  onScrollSync: () => void;
  uploadedFileName?: string;
}

export default function ScannerSummaryPanels({
  realScanData,
  baseScore,
  baseMatch,
  projectedScore,
  previousMeasuredScore = null,
  hasWorkingEdits,
  zoom,
  setZoom,
  searchQuery,
  setSearchQuery,
  isFullscreen,
  setIsFullscreen,
  originalScrollRef,
  onScrollSync,
  uploadedFileName
}: ScannerSummaryPanelsProps) {
  const metrics = buildMeasuredOverviewMetrics(realScanData, baseScore, baseMatch);
  const isJdSource =
    realScanData?.keywordSource === "job_description" ||
    realScanData?.deterministicMetrics?.keywordSource === "job_description";

  const scoreStrokeCss =
    baseScore >= 85
      ? "var(--positive)"
      : baseScore >= 70
      ? "var(--accent)"
      : "var(--warning)";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT PANEL: Original Resume Viewer */}
      <div
        className={`${
          isFullscreen
            ? "fixed inset-4 z-50 h-auto"
            : "lg:col-span-4 lg:h-[680px] min-h-[340px] max-h-[540px] lg:max-h-none"
        } bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl overflow-hidden flex flex-col`}
        style={isFullscreen ? { boxShadow: "var(--shadow-float)" } : undefined}
      >
        <div className="p-4 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0 bg-[var(--bg-app)]">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
            <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
              {uploadedFileName || "Original Resume"}
            </span>
          </div>
          <span className="text-xs font-mono text-[var(--text-muted)] shrink-0">Extracted text</span>
        </div>

        <div className="p-2.5 border-b border-[var(--border-hairline)] flex flex-wrap gap-2 items-center justify-between shrink-0 bg-[var(--bg-card)]">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setZoom((prev) => Math.max(80, prev - 10))}
              className="p-1.5 rounded-md hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <span className="text-xs font-mono text-[var(--text-secondary)] px-2 py-1 rounded bg-[var(--bg-app)] border border-[var(--border-hairline)] tabular-nums">
              {zoom}%
            </span>
            <button
              onClick={() => setZoom((prev) => Math.min(150, prev + 10))}
              className="p-1.5 rounded-md hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-md px-2 py-1">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.5} />
            <input
              type="text"
              aria-label="Find in extracted resume"
              placeholder="Find"
              className="bg-transparent border-none text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none w-20 sm:w-24"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery.trim() && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-3 w-3" strokeWidth={1.5} />
              </button>
            )}
          </div>

          <div className="flex gap-1">
            <button
              onClick={() => window.print()}
              className="p-1.5 rounded-md hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              title="Print View"
            >
              <Printer className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 rounded-md hover:bg-[var(--bg-raised)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div
          ref={originalScrollRef}
          onScroll={onScrollSync}
          className="p-5 overflow-y-auto flex-1 font-mono text-xs text-[var(--text-secondary)] leading-relaxed space-y-4 select-text bg-[var(--bg-app)]"
          style={{ fontSize: `${(zoom / 100) * 12}px` }}
        >
          {realScanData?.parsedText ? (
            <pre className="whitespace-pre-wrap font-mono text-[var(--text-secondary)] leading-relaxed break-words">
              {(() => {
                const q = searchQuery.trim();
                const text: string = realScanData.parsedText;
                if (!q) return text;
                const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                const parts = text.split(new RegExp(`(${escaped})`, "gi"));
                return parts.map((part, i) =>
                  part.toLowerCase() === q.toLowerCase() ? (
                    <mark
                      key={i}
                      className="bg-[var(--accent-soft)] text-[var(--text-primary)] rounded px-0.5"
                    >
                      {part}
                    </mark>
                  ) : (
                    part
                  )
                );
              })()}
            </pre>
          ) : (
            <p className="text-[var(--text-muted)] text-xs">
              Upload a PDF, DOCX, or TXT resume to inspect its extracted linear ATS text stream.
            </p>
          )}
        </div>

        <div className="px-4 py-2.5 bg-[var(--bg-card)] border-t border-[var(--border-hairline)] flex justify-between items-center text-xs font-mono text-[var(--text-muted)] shrink-0 tabular-nums">
          <span>Linear ATS parser</span>
          <span>{realScanData?.parsedText ? `${realScanData.parsedText.length} chars` : "Idle"}</span>
        </div>
      </div>

      {/* CENTER PANEL: Score Circular & Metrics Breakdown */}
      <div className="lg:col-span-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-5 lg:h-[680px] overflow-y-auto">
        <div className="flex flex-col items-center justify-center p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl text-center space-y-4">
          <span className="text-xs text-[var(--text-muted)] font-mono">
            Measured ATS score
          </span>

          <div className="relative w-36 h-36 flex items-center justify-center select-none">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="72"
                cy="72"
                r="64"
                stroke="currentColor"
                className="text-[var(--border-strong)]"
                strokeWidth="8"
                fill="transparent"
              />
              <circle
                cx="72"
                cy="72"
                r="64"
                stroke={scoreStrokeCss}
                strokeWidth="8"
                fill="transparent"
                strokeDasharray="402.1"
                strokeDashoffset={402.1 - (402.1 * baseScore) / 100}
                strokeLinecap="round"
                style={{ transition: "stroke-dashoffset 400ms cubic-bezier(0.22, 1, 0.36, 1)" }}
              />
            </svg>
            <div className="absolute text-center">
              <span
                data-testid="measured-ats-score"
                className="text-4xl font-medium text-[var(--text-primary)] tracking-tight tabular-nums"
              >
                {baseScore}
              </span>
              <span className="text-[var(--text-muted)] font-mono block text-xs mt-0.5">/ 100</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap justify-center gap-2 items-center text-xs font-mono">
              <span className="bg-[var(--bg-card)] text-[var(--positive)] border border-[var(--border-hairline)] px-2.5 py-0.5 rounded-md">
                {metrics.firstImpressionLabel}
              </span>
              <span className="bg-[var(--bg-card)] text-[var(--accent-ink)] border border-[var(--border-hairline)] px-2.5 py-0.5 rounded-md tabular-nums">
                {isJdSource ? `JD match ${baseMatch}%` : `Role preset match ${baseMatch}%`}
              </span>
            </div>
            {previousMeasuredScore !== null && (
              <p className="text-[11px] font-mono text-[var(--positive)] tabular-nums">
                Baseline: {previousMeasuredScore}% -&gt; Rescanned: {baseScore}%
              </p>
            )}
            {hasWorkingEdits && projectedScore > baseScore && (
              <p className="text-[11px] font-mono text-[var(--accent-gold)] tabular-nums">
                Working draft estimate: ~{projectedScore}% (rescan to measure)
              </p>
            )}
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
              {baseScore >= 85
                ? "Strong measured ATS score. Structured layout and role keywords align well."
                : "Apply suggested keyword and quantified impact improvements, then rescan revised text."}
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h4 className="text-xs font-mono text-[var(--text-muted)] block">
            Parameter evaluation breakdown
          </h4>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            {[
              { label: "Formatting", value: metrics.formatting },
              { label: "Grammar", value: metrics.grammar },
              { label: "Keywords", value: metrics.keywords },
              { label: "Projects", value: metrics.projects },
              { label: "Skills", value: metrics.skills },
              { label: "Experience", value: metrics.experience },
              { label: "Education", value: metrics.education },
              { label: "Recruiter", value: metrics.recruiter }
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg flex items-center justify-between"
              >
                <div>
                  <span className="text-[var(--text-muted)] block text-xs">{item.label}</span>
                  <span className="text-[var(--text-primary)] font-medium tabular-nums">{item.value}%</span>
                </div>
                <CheckCircle2
                  className={`h-4 w-4 ${
                    item.value >= 80 ? "text-[var(--positive)]" : "text-[var(--accent-ink)]"
                  }`}
                  strokeWidth={1.5}
                />
              </div>
            ))}
          </div>

          <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-strong)] rounded-xl flex items-center justify-between text-xs font-mono">
            <div>
              <span className="text-[var(--accent-ink)] font-medium block">ATS parsing compliance</span>
              <span className="text-[var(--text-secondary)]">Measured formatting index</span>
            </div>
            <span className="text-[var(--text-primary)] font-medium tabular-nums">
              {metrics.parsingCompliance}%
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT PANEL: Recruiter Screen Review */}
      <div className="lg:col-span-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-5 lg:h-[680px] overflow-y-auto">
        <div className="border-b border-[var(--border-hairline)] pb-3.5">
          <span className="text-xs font-mono text-[var(--text-muted)] block">
            Recruiter review
          </span>
          <h3 className="text-base font-medium text-[var(--text-primary)] mt-0.5">
            Screening Evaluation
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg">
            <span className="text-xs font-mono text-[var(--text-muted)] block">
              {isJdSource ? "JD alignment" : "Preset alignment"}
            </span>
            <span className="text-[var(--text-primary)] font-medium text-xl tabular-nums mt-1 block">
              {metrics.interviewProbability}%
            </span>
          </div>
          <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg">
            <span className="text-xs font-mono text-[var(--text-muted)] block">ATS readiness</span>
            <span className="text-[var(--text-primary)] font-medium text-xl tabular-nums mt-1 block">
              {metrics.recruiterConfidence}%
            </span>
          </div>
        </div>

        <div className="p-3.5 bg-[var(--bg-app)] border border-[var(--positive)]/30 rounded-lg space-y-1">
          <span className="text-xs font-medium text-[var(--positive)] font-mono block">
            Summary: {metrics.firstImpressionLabel}
          </span>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{metrics.summaryText}</p>
        </div>

        <div className="space-y-4 text-xs">
          <div className="space-y-2">
            <span className="text-xs font-mono text-[var(--text-muted)] block">Primary strengths</span>
            <div className="space-y-2 font-mono text-[var(--text-secondary)]">
              {metrics.strengths.length > 0 ? (
                metrics.strengths.map((str, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-[var(--positive)] shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>{str}</span>
                  </div>
                ))
              ) : (
                <p className="text-[var(--text-muted)]">No specific section strengths returned.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-mono text-[var(--text-muted)] block">Identified gaps</span>
            <div className="space-y-2 font-mono text-[var(--text-secondary)]">
              {metrics.gaps.length > 0 ? (
                metrics.gaps.map((gap, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <X className="h-3.5 w-3.5 text-[var(--warning)] shrink-0 mt-0.5" strokeWidth={1.5} />
                    <span>{gap}</span>
                  </div>
                ))
              ) : (
                <p className="text-[var(--text-muted)]">No major structural gaps flagged.</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-mono text-[var(--text-muted)] block">Missing tech keywords</span>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {metrics.missingSkills.length > 0 ? (
                metrics.missingSkills.map((skill) => (
                  <span
                    key={skill}
                    className="px-2 py-0.5 bg-[var(--bg-app)] border border-[var(--negative)]/30 text-[var(--negative)] rounded text-xs font-mono"
                  >
                    {skill}
                  </span>
                ))
              ) : (
                <span className="text-xs font-mono text-[var(--positive)]">
                  No critical missing keywords reported.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
