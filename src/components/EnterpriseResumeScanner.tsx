import React, { useState, useEffect, useRef } from "react";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Layers,
  ListChecks,
  Sliders,
  UploadCloud,
  X
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { apiFetch } from "../lib/api";
import {
  PIPELINE_STAGES,
  SavedResumeRecord,
  mapResumeRecordToScanData
} from "./resume-scanner/scannerData";
import ScannerSummaryPanels from "./resume-scanner/ScannerSummaryPanels";
import ScannerAuditTabs from "./resume-scanner/ScannerAuditTabs";
import ScannerComparisonAndExportTabs from "./resume-scanner/ScannerComparisonAndExportTabs";

interface EnterpriseResumeScannerProps {
  currentUser: any;
  onActivityLog?: (desc: string) => void;
  initialTargetRole?: string;
  initialJobDescription?: string;
}

export default function EnterpriseResumeScanner({
  currentUser,
  onActivityLog,
  initialTargetRole,
  initialJobDescription
}: EnterpriseResumeScannerProps) {
  const [targetRole, setTargetRole] = useState<string>(initialTargetRole || "Backend Engineer");
  const [targetJobDescription, setTargetJobDescription] = useState<string>(initialJobDescription || "");
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [currentStageIndex, setCurrentStageIndex] = useState<number>(-1);
  const [hasScanned, setHasScanned] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("roadmap");
  const [toastMessage, setToastMessage] = useState<{ text: string; type: "success" | "info" | "error" } | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("swe-standard");
  const [copiedTemplateId, setCopiedTemplateId] = useState<string | null>(null);

  const [realScanData, setRealScanData] = useState<any>(null);
  const [scannedResumeId, setScannedResumeId] = useState<string | null>(null);
  const [savedResumes, setSavedResumes] = useState<SavedResumeRecord[]>([]);
  const [isLoadingSaved, setIsLoadingSaved] = useState<boolean>(false);
  const realScanDataRef = useRef<any>(null);
  const isApiLoadingRef = useRef<boolean>(false);
  const apiErrorRef = useRef<string | null>(null);

  const [uploadedFile, setUploadedFile] = useState<{ name: string; size: number } | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(100);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [appliedGrammar, setAppliedGrammar] = useState<string[]>([]);
  const [appliedRoadmap, setAppliedRoadmap] = useState<string[]>([]);
  const [isOptimized, setIsOptimized] = useState<boolean>(false);

  const originalScrollRef = useRef<HTMLDivElement>(null);
  const optimizedScrollRef = useRef<HTMLDivElement>(null);
  const [syncScroll, setSyncScroll] = useState<boolean>(true);
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearScanTimers = () => {
    if (scanTimeoutRef.current) {
      clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = null;
    }
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
  };

  useEffect(() => {
    if (initialTargetRole) {
      setTargetRole(initialTargetRole);
    }
    if (initialJobDescription) {
      setTargetJobDescription(initialJobDescription);
    }
  }, [initialTargetRole, initialJobDescription]);

  useEffect(() => {
    return () => {
      clearScanTimers();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadResumes = async () => {
      setIsLoadingSaved(true);
      try {
        const res = await apiFetch("/api/resumes");
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.resumes)) {
          setSavedResumes(data.resumes);
        }
      } catch (err) {
        console.warn("Failed loading saved resumes:", err);
      } finally {
        if (active) setIsLoadingSaved(false);
      }
    };
    loadResumes();
    return () => {
      active = false;
    };
  }, []);

  const triggerToast = (text: string, type: "success" | "info" | "error" = "success") => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 5000);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragging(true);
    } else if (e.type === "dragleave") {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file: File) => {
    const allowedExt = /\.(pdf|docx|doc|txt)$/i.test(file.name);
    if (!allowedExt) {
      triggerToast("Unsupported file format. Please upload a PDF, DOCX, DOC, or TXT resume.", "error");
      return;
    }
    if (file.size === 0) {
      triggerToast("Selected resume file is empty.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      triggerToast("Resume file exceeds maximum 10MB limit.", "error");
      return;
    }

    setUploadedFile({ name: file.name, size: file.size });
    isApiLoadingRef.current = true;
    apiErrorRef.current = null;
    setRealScanData(null);
    realScanDataRef.current = null;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = reader.result as string;
        const base64Data = result.split(",")[1];
        const res = await apiFetch("/api/scan-resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type,
            base64Data,
            targetRole,
            ...(targetJobDescription.trim().length >= 20 ? { jobDescription: targetJobDescription.trim() } : {})
          })
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          const errMsg = errData?.error?.message || errData?.error || errData?.message || "Failed to scan resume.";
          throw new Error(typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg));
        }

        const data = await res.json();
        const normalizedGrammar = (Array.isArray(data.grammarIssues) ? data.grammarIssues : []).map(
          (g: any, idx: number) => ({
            id: g.id || `g-${idx + 1}`,
            category: g.category || "Grammar & Clarity",
            current: g.current || g.original || "",
            suggested: g.suggested || g.corrected || "",
            reason: g.reason || ""
          })
        );
        const normalizedData = { ...data, grammarIssues: normalizedGrammar };
        setRealScanData(normalizedData);
        realScanDataRef.current = normalizedData;
        setScannedResumeId(data.resume?.id || data.resumeId || null);
        setCurrentStageIndex(2);
        isApiLoadingRef.current = false;
      } catch (err: any) {
        apiErrorRef.current = err?.message || "Failed to parse file.";
        isApiLoadingRef.current = false;
      }
    };
    reader.onerror = () => {
      apiErrorRef.current = "Failed to read file.";
      isApiLoadingRef.current = false;
    };
    reader.readAsDataURL(file);

    startPipelineProgress(file.name);
  };

  const startPipelineProgress = (name: string) => {
    clearScanTimers();
    setIsScanning(true);
    setCurrentStageIndex(0);
    setAppliedGrammar([]);
    setAppliedRoadmap([]);
    setIsOptimized(false);

    scanTimeoutRef.current = setTimeout(() => {
      setCurrentStageIndex((prev) => (prev < 1 ? 1 : prev));
    }, 250);

    scanIntervalRef.current = setInterval(() => {
      if (!isApiLoadingRef.current) {
        clearScanTimers();

        if (apiErrorRef.current) {
          setIsScanning(false);
          triggerToast(`API resume scan failed: ${apiErrorRef.current}`, "error");
          return;
        }

        const finalData = realScanDataRef.current;
        const finalScore = finalData ? (finalData.atsScore ?? finalData.analysis?.atsScore ?? 0) : 0;

        setIsScanning(false);
        setHasScanned(true);
        triggerToast(`AI Scan Completed! Measured ATS Score: ${finalScore}%`, "success");
        onActivityLog?.(`Scanned resume: ${name} targeting ${targetRole}. Detected Initial ATS score: ${finalScore}%.`);

        if (finalData?.resume) {
          setSavedResumes((prev) => [finalData.resume, ...prev.filter((r) => r.id !== finalData.resume.id)]);
        }
      }
    }, 80);
  };

  const handleLoadSavedResume = (record: SavedResumeRecord) => {
    const mapped = mapResumeRecordToScanData(record);
    setUploadedFile({ name: record.resumeName, size: record.fileSize || 0 });
    setTargetRole(record.targetRole || "Backend Engineer");
    setRealScanData(mapped);
    realScanDataRef.current = mapped;
    setScannedResumeId(record.id);
    setAppliedGrammar([]);
    setAppliedRoadmap([]);
    setIsOptimized(false);
    setHasScanned(true);
    setActiveTab("roadmap");
    triggerToast(`Loaded saved scan "${record.resumeName}" (${record.atsScore}% ATS).`, "info");
  };

  const handleDeleteSavedResume = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await apiFetch(`/api/resumes/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) {
        triggerToast("Failed to delete saved scan.", "error");
        return;
      }
      setSavedResumes((prev) => prev.filter((r) => r.id !== id));
      if (scannedResumeId === id) {
        setUploadedFile(null);
        setRealScanData(null);
        realScanDataRef.current = null;
        setScannedResumeId(null);
        setHasScanned(false);
      }
      triggerToast("Saved scan removed from workspace.", "info");
    } catch {
      triggerToast("Network error deleting saved scan.", "error");
    }
  };

  const baseScore = realScanData ? (realScanData.atsScore ?? realScanData.analysis?.atsScore ?? 0) : 0;
  const grammarIssues = realScanData?.grammarIssues || [];
  const roadmapRecommendations = realScanData?.roadmapRecommendations || [];

  const pointsPerGrammar =
    grammarIssues.length > 0 ? Math.max(1, Math.round(((98 - baseScore) * 0.3) / grammarIssues.length)) : 0;
  const pointsPerRoadmap =
    roadmapRecommendations.length > 0
      ? Math.max(1, Math.round(((98 - baseScore) * 0.6) / roadmapRecommendations.length))
      : 0;

  const calculatedScore = Math.min(
    99,
    baseScore + appliedGrammar.length * pointsPerGrammar + appliedRoadmap.length * pointsPerRoadmap + (isOptimized ? 4 : 0)
  );
  const calculatedAtsMatch = Math.min(
    99,
    (realScanData ? (realScanData.atsMatch ?? realScanData.atsScore ?? 0) : 0) +
      appliedRoadmap.length * 6 +
      (isOptimized ? 5 : 0)
  );

  const handleScrollSync = (source: "original" | "optimized") => {
    if (!syncScroll) return;
    const orig = originalScrollRef.current;
    const opt = optimizedScrollRef.current;
    if (!orig || !opt) return;

    if (source === "original" && orig.scrollHeight > orig.clientHeight) {
      const pct = orig.scrollTop / (orig.scrollHeight - orig.clientHeight);
      opt.scrollTop = pct * (opt.scrollHeight - opt.clientHeight);
    } else if (source === "optimized" && opt.scrollHeight > opt.clientHeight) {
      const pct = opt.scrollTop / (opt.scrollHeight - opt.clientHeight);
      orig.scrollTop = pct * (orig.scrollHeight - orig.clientHeight);
    }
  };

  const handleOptimizeAll = () => {
    setIsScanning(true);
    setCurrentStageIndex(2);

    setTimeout(() => {
      setAppliedGrammar(grammarIssues.map((g: any) => g.id));
      setAppliedRoadmap(roadmapRecommendations.map((r: any) => r.id));
      setIsOptimized(true);
      setIsScanning(false);
      triggerToast("Applied all AI optimization suggestions to your working score.", "success");
      setActiveTab("after");
      onActivityLog?.("Applied all resume optimization rewrites.");

      if (scannedResumeId) {
        const nextScore = Math.min(
          99,
          baseScore + grammarIssues.length * pointsPerGrammar + roadmapRecommendations.length * pointsPerRoadmap + 4
        );
        const nextMatch = Math.min(99, (realScanData?.atsMatch ?? baseScore) + roadmapRecommendations.length * 6 + 5);
        apiFetch(`/api/resumes/${scannedResumeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ atsScore: nextScore, matchScore: nextMatch })
        })
          .then(async (res) => {
            if (!res.ok) return;
            const payload = await res.json().catch(() => ({}));
            if (payload?.resume) {
              setSavedResumes((prev) => prev.map((r) => (r.id === payload.resume.id ? payload.resume : r)));
            }
          })
          .catch((err) => console.warn("Failed updating optimized resume score:", err));
      }
    }, 600);
  };

  const toggleGrammarFix = (id: string) => {
    setAppliedGrammar((prev) => {
      const active = prev.includes(id);
      triggerToast(active ? "Grammar correction reverted." : "Grammar correction applied.", "success");
      return active ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const toggleRoadmapFix = (id: string) => {
    setAppliedRoadmap((prev) => {
      const active = prev.includes(id);
      triggerToast(active ? "Roadmap recommendation reverted." : "Roadmap improvement applied.", "success");
      return active ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const triggerBlobDownload = (fileName: string, content: string, mimeType: string) => {
    const element = document.createElement("a");
    const file = new Blob([content], { type: mimeType });
    const objectUrl = URL.createObjectURL(file);
    element.href = objectUrl;
    element.download = fileName;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  const handleDownloadReport = (title: string, format: string) => {
    try {
      if (format === "JSON") {
        const jsonContent = JSON.stringify(
          {
            fileName: uploadedFile?.name || "resume",
            targetRole,
            atsScore: calculatedScore,
            atsMatch: calculatedAtsMatch,
            candidateEmail: currentUser?.email,
            analysis: realScanData?.analysis || {},
            roadmapRecommendations
          },
          null,
          2
        );
        triggerBlobDownload("ats_audit_report.json", jsonContent, "application/json;charset=utf-8");
      } else if (title === "Optimized Resume Text" && realScanData?.optimizedResumeText) {
        const optimizedLines = [
          realScanData.optimizedResumeText,
          "",
          "----------------------------------------",
          `Target Role: ${targetRole} | Estimated ATS Score: ${calculatedScore}%`,
          ...(grammarIssues.length > 0
            ? [
                "",
                "GRAMMAR & IMPACT FIXES:",
                ...grammarIssues.map(
                  (g: any, i: number) =>
                    `${i + 1}. ${g.current || g.original || ""} -> ${g.suggested || g.corrected || g.fixed || ""} (${g.reason || ""})`
                )
              ]
            : [])
        ];
        triggerBlobDownload(
          "optimized_resume_text.txt",
          optimizedLines.join("\n"),
          "text/plain;charset=utf-8"
        );
      } else {
        const lines = [
          `RECRUITER AI PRO — ${title.toUpperCase()}`,
          `File: ${uploadedFile?.name || "Resume"} | Target Role: ${targetRole}`,
          `ATS Score: ${calculatedScore}% | Role Match: ${calculatedAtsMatch}%`,
          "",
          "EXECUTIVE SUMMARY:",
          realScanData?.recruiterExecutiveSummary || realScanData?.analysis?.summary || "N/A",
          "",
          "RECOMMENDED REWRITES:",
          ...roadmapRecommendations.map(
            (r: any, i: number) => `${i + 1}. ${r.issue} (${r.atsGain})\n   Before: ${r.current}\n   After: ${r.suggested}`
          )
        ];
        triggerBlobDownload(
          `${title.toLowerCase().replace(/[^a-z0-9]+/g, "_")}.txt`,
          lines.join("\n"),
          "text/plain;charset=utf-8"
        );
      }
      triggerToast(`${title} downloaded.`, "success");
      onActivityLog?.(`Exported ${title} (${format}).`);
    } catch {
      triggerToast("Unable to generate report download.", "error");
    }
  };

  const handleCopyTemplate = (tmpl: any) => {
    navigator.clipboard.writeText(tmpl.rawText);
    setCopiedTemplateId(tmpl.id);
    triggerToast(`"${tmpl.name}" copied to clipboard!`, "success");
    setTimeout(() => setCopiedTemplateId(null), 2000);
    onActivityLog?.(`Copied resume template: ${tmpl.name}`);
  };

  const handleDownloadTemplateFile = (tmpl: any) => {
    try {
      triggerBlobDownload(`${tmpl.id}_ats_template.txt`, tmpl.rawText, "text/plain;charset=utf-8");
      triggerToast(`"${tmpl.name}" downloaded!`, "success");
      onActivityLog?.(`Downloaded resume template file: ${tmpl.name}`);
    } catch {
      triggerToast("Failed to download template. Please use Copy instead.", "error");
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl border text-xs font-mono flex items-center gap-3 ${
              toastMessage.type === "success"
                ? "bg-[var(--bg-card)] border-[var(--positive)]/40 text-[var(--positive)]"
                : toastMessage.type === "error"
                ? "bg-[var(--bg-card)] border-[var(--negative)]/40 text-[var(--negative)]"
                : "bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)]"
            }`}
            style={{ boxShadow: "var(--shadow-float)" }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Selector & Upload Meta Banner */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
            <span>ATS resume audit</span>
          </div>
          <h2 className="text-xl font-medium text-[var(--text-primary)] tracking-tight">
            ATS Resume Scanner
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] max-w-xl">
            Parse PDF, DOCX, or TXT resumes to inspect ATS section scores, skill gaps, and structured rewrites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-[var(--text-muted)]">Target role:</span>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              disabled={isScanning}
              className="surface-input rounded-lg px-3 h-9 text-xs font-mono cursor-pointer"
            >
              <option value="Backend Engineer">Backend Engineer</option>
              <option value="Frontend Engineer">Frontend Engineer</option>
              <option value="Full Stack Engineer">Full Stack Engineer</option>
              <option value="System Architect">System Architect</option>
              <option value="DevOps Engineer">DevOps Engineer</option>
              <option value="Data Engineer">Data Engineer</option>
              {![
                "Backend Engineer",
                "Frontend Engineer",
                "Full Stack Engineer",
                "System Architect",
                "DevOps Engineer",
                "Data Engineer"
              ].includes(targetRole) && <option value={targetRole}>{targetRole}</option>}
            </select>
          </div>

          {uploadedFile && (
            <button
              onClick={() => {
                setUploadedFile(null);
                setHasScanned(false);
                setRealScanData(null);
                realScanDataRef.current = null;
                setScannedResumeId(null);
                setAppliedGrammar([]);
                setAppliedRoadmap([]);
                setIsOptimized(false);
              }}
              className="h-9 px-3.5 bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] text-[var(--negative)] border border-[var(--border-hairline)] rounded-lg text-xs font-mono transition-colors cursor-pointer"
            >
              Reset Scan
            </button>
          )}
        </div>
      </div>

      {/* DRAG AND DROP ZONE + SAVED SCANS */}
      {!hasScanned && !isScanning && (
        <div className="space-y-4">
          <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-4 space-y-2 text-left">
            <div className="flex items-center justify-between">
              <label htmlFor="scanner-jd-input" className="text-xs font-medium text-[var(--text-primary)]">
                Target Job Description (optional)
              </label>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                Enables synonym-aware JD gap audit
              </span>
            </div>
            <textarea
              id="scanner-jd-input"
              rows={3}
              value={targetJobDescription}
              onChange={(e) => setTargetJobDescription(e.target.value)}
              placeholder="Paste the target job posting here to match resume skills & abbreviations (e.g., Kubernetes/k8s, Postgres/PostgreSQL, TypeScript/TS) directly against role requirements..."
              className="w-full surface-input rounded-lg p-2.5 text-xs leading-relaxed resize-y"
            />
          </div>

          <div
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            className={`bg-[var(--bg-card)] border border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${
              isDragging
                ? "border-[var(--accent)] bg-[var(--bg-raised)]"
                : "border-[var(--border-strong)] hover:border-[var(--accent)]"
            }`}
          >
            <input
              type="file"
              id="enterprise-resume-input"
              className="hidden"
              accept=".pdf,.docx,.txt"
              onChange={handleFileChange}
            />
            <label htmlFor="enterprise-resume-input" className="cursor-pointer block space-y-4">
              <div className="w-12 h-12 bg-[var(--bg-raised)] border border-[var(--border-hairline)] rounded-xl flex items-center justify-center mx-auto text-[var(--accent-ink)]">
                <UploadCloud className="h-6 w-6" strokeWidth={1.5} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-medium text-[var(--text-primary)]">
                  Drop your resume file here, or{" "}
                  <span className="text-[var(--accent-ink)] underline">browse files</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] font-mono">
                  PDF, DOCX, or TXT up to 10 MB
                </p>
              </div>
              <div className="pt-4 border-t border-[var(--border-hairline)] max-w-md mx-auto text-xs text-[var(--text-muted)] leading-relaxed space-y-1">
                <p>Single-column linear PDF or DOCX files preserve section order cleanly.</p>
                <p>ATS scores measure deterministic structure and keyword alignment and do not guarantee hiring decisions.</p>
                <p className="text-[var(--warning)]">
                  Remove sensitive government IDs or confidential employer data before uploading.
                </p>
              </div>
            </label>
          </div>

          {(isLoadingSaved || savedResumes.length > 0) && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                  Saved scans ({savedResumes.length})
                </span>
                {isLoadingSaved && <span className="text-xs font-mono text-[var(--accent-ink)]">Syncing</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {savedResumes.map((rec) => (
                  <div
                    key={rec.id}
                    onClick={() => handleLoadSavedResume(rec)}
                    className="flex items-center justify-between gap-2 p-3 rounded-lg bg-[var(--bg-app)] hover:bg-[var(--bg-raised)] border border-[var(--border-hairline)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">{rec.resumeName}</p>
                        <p className="text-xs font-mono text-[var(--text-muted)] truncate tabular-nums">
                          {rec.targetRole || "General"} · {rec.atsScore}% ATS
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSavedResume(rec.id, e)}
                      aria-label={`Delete ${rec.resumeName}`}
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--negative)] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PIPELINE PROGRESS */}
      {isScanning && (
        <div className="p-6 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <span className="text-xs font-mono text-[var(--text-muted)] block">Analysis in progress</span>
              <h3 className="text-base font-medium text-[var(--text-primary)] mt-0.5">
                Resume Processing Pipeline
              </h3>
            </div>
            <div className="text-xs font-mono text-[var(--accent-ink)] bg-[var(--bg-app)] px-3 py-1 rounded-lg border border-[var(--border-hairline)] tabular-nums">
              Stage {currentStageIndex + 1} of {PIPELINE_STAGES.length}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isDone = idx < currentStageIndex;
              const isActive = idx === currentStageIndex;
              return (
                <div
                  key={stage.key}
                  className={`p-3 rounded-lg border text-xs font-mono flex items-center justify-between transition-colors ${
                    isDone
                      ? "bg-[var(--bg-app)] border-[var(--positive)]/40 text-[var(--positive)]"
                      : isActive
                      ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                      : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-muted)] opacity-60"
                  }`}
                >
                  <span className="truncate">{stage.label}</span>
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--positive)]" strokeWidth={1.5} />
                  ) : isActive ? (
                    <div className="w-3.5 h-3.5 border border-[var(--accent)] border-t-transparent rounded-full animate-spin shrink-0" />
                  ) : (
                    <div className="w-1.5 h-1.5 rounded-full bg-[var(--border-strong)] shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SCANNED RESULTS WORKSPACE */}
      {hasScanned && !isScanning && (
        <div className="space-y-6">
          <ScannerSummaryPanels
            realScanData={realScanData}
            baseScore={baseScore}
            calculatedScore={calculatedScore}
            calculatedAtsMatch={calculatedAtsMatch}
            appliedGrammarCount={appliedGrammar.length}
            appliedRoadmapCount={appliedRoadmap.length}
            zoom={zoom}
            setZoom={setZoom}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            isFullscreen={isFullscreen}
            setIsFullscreen={setIsFullscreen}
            originalScrollRef={originalScrollRef}
            onScrollSync={() => handleScrollSync("original")}
            uploadedFileName={uploadedFile?.name}
          />

          <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl overflow-hidden">
            <div className="flex flex-wrap border-b border-[var(--border-hairline)] bg-[var(--bg-app)] p-2 gap-1 shrink-0">
              {[
                { id: "roadmap", label: "Optimization Roadmap", icon: ListChecks },
                { id: "parameters", label: "ATS Parameters", icon: Sliders },
                { id: "grammar", label: "Grammar Check", icon: FileText },
                { id: "keywords", label: "Skills & Keywords", icon: Layers },
                { id: "experience", label: "Experience Rewrites", icon: Briefcase },
                { id: "after", label: "Before vs After", icon: Eye },
                { id: "recruiter", label: "Recruiter Review", icon: Award },
                { id: "downloads", label: "Exports", icon: Download }
              ].map((tab) => {
                const IconComp = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 px-3.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-fg)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-6 md:p-8">
              {["roadmap", "parameters", "grammar", "keywords", "experience"].includes(activeTab) ? (
                <ScannerAuditTabs
                  activeTab={activeTab}
                  realScanData={realScanData}
                  targetRole={targetRole}
                  calculatedAtsMatch={calculatedAtsMatch}
                  grammarIssues={grammarIssues}
                  roadmapRecommendations={roadmapRecommendations}
                  appliedGrammar={appliedGrammar}
                  appliedRoadmap={appliedRoadmap}
                  toggleGrammarFix={toggleGrammarFix}
                  toggleRoadmapFix={toggleRoadmapFix}
                  handleOptimizeAll={handleOptimizeAll}
                />
              ) : (
                <ScannerComparisonAndExportTabs
                  activeTab={activeTab}
                  realScanData={realScanData}
                  uploadedFileName={uploadedFile?.name}
                  targetRole={targetRole}
                  baseScore={baseScore}
                  calculatedScore={calculatedScore}
                  calculatedAtsMatch={calculatedAtsMatch}
                  roadmapRecommendations={roadmapRecommendations}
                  isOptimized={isOptimized}
                  handleOptimizeAll={handleOptimizeAll}
                  originalScrollRef={originalScrollRef}
                  optimizedScrollRef={optimizedScrollRef}
                  syncScroll={syncScroll}
                  setSyncScroll={setSyncScroll}
                  onScrollSync={handleScrollSync}
                  selectedTemplateId={selectedTemplateId}
                  setSelectedTemplateId={setSelectedTemplateId}
                  copiedTemplateId={copiedTemplateId}
                  handleCopyTemplate={handleCopyTemplate}
                  handleDownloadTemplateFile={handleDownloadTemplateFile}
                  handleDownloadReport={handleDownloadReport}
                  triggerToast={triggerToast}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
