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
  Sparkles,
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
}

export default function EnterpriseResumeScanner({ currentUser, onActivityLog }: EnterpriseResumeScannerProps) {
  const [targetRole, setTargetRole] = useState<string>("Backend Engineer");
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
            targetRole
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
    setIsScanning(true);
    setCurrentStageIndex(0);
    setAppliedGrammar([]);
    setAppliedRoadmap([]);
    setIsOptimized(false);

    const advanceToAudit = setTimeout(() => {
      setCurrentStageIndex((prev) => (prev < 1 ? 1 : prev));
    }, 250);

    const checkCompletion = setInterval(() => {
      if (!isApiLoadingRef.current) {
        clearTimeout(advanceToAudit);
        clearInterval(checkCompletion);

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
    element.href = URL.createObjectURL(file);
    element.download = fileName;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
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
                  (g: any, i: number) => `${i + 1}. ${g.original} -> ${g.fixed} (${g.reason})`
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
    <div className="space-y-6">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={`fixed bottom-6 right-6 z-50 p-4 rounded-xl shadow-2xl border text-xs font-mono flex items-center gap-3 ${
              toastMessage.type === "success"
                ? "bg-emerald-950/90 border-emerald-500/30 text-emerald-300"
                : toastMessage.type === "error"
                ? "bg-rose-950/90 border-rose-500/30 text-rose-300"
                : "bg-indigo-950/90 border-indigo-500/30 text-indigo-300"
            }`}
          >
            <Sparkles
              className={`h-4 w-4 shrink-0 animate-pulse ${toastMessage.type === "error" ? "text-rose-400" : "text-indigo-400"}`}
            />
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Selector & Upload Meta Banner */}
      <div className="glass-panel p-6 rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#818cf8] animate-ping" />
            <span className="text-[9px] font-mono text-[#818cf8] uppercase tracking-widest block font-bold">Enterprise Mode</span>
          </div>
          <h2 className="text-white text-lg font-bold tracking-tight font-sans">Recruiter AI Pro™ ATS Scanner Suite</h2>
          <p className="text-[10.5px] text-slate-300 max-w-xl">
            Parse PDF, DOCX, or TXT resumes through Gemini structured auditing and inspect ATS section scores, skill gaps, and rewrites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-slate-300">Target Role Domain:</span>
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              disabled={isScanning}
              className="glass-input rounded-xl px-3 py-1.5 text-xs font-mono text-slate-200 focus:outline-none cursor-pointer"
            >
              <option value="Backend Engineer" className="bg-slate-900 text-white">Backend Engineer</option>
              <option value="Frontend Engineer" className="bg-slate-900 text-white">Frontend Engineer</option>
              <option value="Full Stack Engineer" className="bg-slate-900 text-white">Full Stack Engineer</option>
              <option value="System Architect" className="bg-slate-900 text-white">System Architect</option>
              <option value="DevOps Engineer" className="bg-slate-900 text-white">DevOps Engineer</option>
              <option value="Data Engineer" className="bg-slate-900 text-white">Data Engineer</option>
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
              className="px-3.5 py-1.5 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-xl text-[10px] font-mono transition-all cursor-pointer"
            >
              Reset Scan Panel
            </button>
          )}
        </div>
      </div>

      {/* DRAG AND DROP ZONE + SAVED SCANS */}
      {!hasScanned && !isScanning && (
        <div className="space-y-4">
          <div
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
            className={`glass-panel border-2 border-dashed rounded-3xl p-12 text-center transition-all duration-300 cursor-pointer ${
              isDragging ? "border-[#818cf8] bg-indigo-500/10 shadow-inner" : "border-white/15 hover:border-white/30"
            }`}
          >
            <input
              type="file"
              id="enterprise-resume-input"
              className="hidden"
              accept=".pdf,.docx,.txt"
              onChange={handleFileChange}
            />
            <label htmlFor="enterprise-resume-input" className="cursor-pointer block space-y-5">
              <div className="w-16 h-16 glass-pill rounded-full flex items-center justify-center mx-auto text-[#818cf8] shadow-md">
                <UploadCloud className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-100">
                  Drag & drop your resume file here, or <span className="text-[#818cf8] underline hover:text-indigo-300">browse computer</span>
                </h3>
                <p className="text-[10.5px] text-slate-400 font-mono">Accepts standard PDF, DOCX, or text file formatting (Max 10MB)</p>
              </div>
              <div className="pt-4 border-t border-white/10 max-w-md mx-auto text-[10px] text-slate-400 leading-normal space-y-1">
                <p>
                  <strong>Parser Tips:</strong> Single-column linear PDF/DOCX files preserve text order cleanly.
                </p>
                <p className="text-amber-300/90">
                  <strong>Privacy Notice:</strong> Extracted resume text is sent to Google Gemini API for ATS analysis. Remove sensitive SSNs or confidential employer data before uploading.
                </p>
              </div>
            </label>
          </div>

          {(isLoadingSaved || savedResumes.length > 0) && (
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Saved Scans ({savedResumes.length})
                </span>
                {isLoadingSaved && <span className="text-[10px] font-mono text-indigo-400">Syncing...</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {savedResumes.map((rec) => (
                  <div
                    key={rec.id}
                    onClick={() => handleLoadSavedResume(rec)}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="h-4 w-4 text-[#818cf8] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100 truncate">{rec.resumeName}</p>
                        <p className="text-[10px] font-mono text-slate-400 truncate">
                          {rec.targetRole || "General"} • {rec.atsScore}% ATS
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSavedResume(rec.id, e)}
                      aria-label={`Delete ${rec.resumeName}`}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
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
        <div className="p-6 md:p-8 glass-panel rounded-3xl space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/10 pb-4">
            <div>
              <span className="text-[9px] font-mono text-[#818cf8] uppercase tracking-widest block font-bold">Analysis Thread Running</span>
              <h3 className="text-white text-sm font-bold tracking-tight">Recruiter AI Pro Processing Pipeline</h3>
            </div>
            <div className="text-[10px] font-mono text-indigo-300 bg-indigo-500/20 px-3 py-1 rounded-full border border-indigo-500/30 animate-pulse">
              Stage {currentStageIndex + 1} of {PIPELINE_STAGES.length}: {PIPELINE_STAGES[currentStageIndex]?.key.toUpperCase()}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {PIPELINE_STAGES.map((stage, idx) => {
              const isDone = idx < currentStageIndex;
              const isActive = idx === currentStageIndex;
              return (
                <div
                  key={stage.key}
                  className={`p-3 rounded-xl border text-[11px] font-mono flex items-center justify-between transition-all duration-200 ${
                    isDone
                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      : isActive
                      ? "bg-indigo-500/25 border-indigo-500/50 text-white shadow-md shadow-indigo-500/10 animate-pulse"
                      : "glass-card text-slate-400 opacity-60"
                  }`}
                >
                  <span className="truncate">{stage.label}</span>
                  {isDone ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                  ) : isActive ? (
                    <div className="w-3.5 h-3.5 border border-[#818cf8] border-t-transparent rounded-full animate-spin shrink-0" />
                  ) : (
                    <div className="w-1.5 h-1.5 rounded-full bg-slate-600 shrink-0" />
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

          <div className="glass-panel rounded-3xl overflow-hidden">
            <div className="flex flex-wrap border-b border-white/10 bg-white/[0.02] p-2.5 gap-1 shrink-0">
              {[
                { id: "roadmap", label: "AI Optimization Roadmap", icon: Sparkles },
                { id: "parameters", label: "ATS Parameter Analysis", icon: Sliders },
                { id: "grammar", label: "Grammar Analysis", icon: ListChecks },
                { id: "keywords", label: "Skills & Keyword Matching", icon: Layers },
                { id: "experience", label: "Experience & Projects rewrite", icon: Briefcase },
                { id: "after", label: "Before vs After Resume", icon: Eye },
                { id: "recruiter", label: "Recruiter Report Simulation", icon: Award },
                { id: "downloads", label: "Download Center", icon: Download }
              ].map((tab) => {
                const IconComp = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                      isActive ? "glass-btn-primary text-white" : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <IconComp className="h-3.5 w-3.5" />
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
