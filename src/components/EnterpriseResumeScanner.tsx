import React, { useState, useEffect, useRef } from "react";
import {
  Award,
  Briefcase,
  CheckCircle2,
  Download,
  Edit3,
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
  buildWorkingRevisedResumeText,
  inferFormatFromFilename,
  mapResumeRecordToScanData
} from "./resume-scanner/scannerData";
import {
  applySuggestionToEditorHtml,
  htmlToPlainTextClient,
  plainTextToEditorHtmlClient,
  revertSuggestionInEditorHtml,
  type SuggestionStateEntry,
  type UnifiedSuggestionItem
} from "./resume-scanner/editorUtils";
import ResumeDocumentEditor, { type ResumeRevisionSummary } from "./resume-scanner/ResumeDocumentEditor";
import ScannerSummaryPanels from "./resume-scanner/ScannerSummaryPanels";
import ScannerAuditTabs from "./resume-scanner/ScannerAuditTabs";
import ScannerComparisonAndExportTabs from "./resume-scanner/ScannerComparisonAndExportTabs";
import { NeuralSegmentedTabs } from "./neural/NeuralPrimitives";
import {
  SENIORITY_LEVEL_SPECS,
  getTargetRoleTitles,
  normalizeSeniorityLevel,
  type SeniorityLevel
} from "../data/targetRoles";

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
  const [seniorityLevel, setSeniorityLevel] = useState<SeniorityLevel>("Senior");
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
  const [isRescanning, setIsRescanning] = useState<boolean>(false);
  const [previousMeasuredScore, setPreviousMeasuredScore] = useState<number | null>(null);

  const [editorHtml, setEditorHtml] = useState<string>("<p></p>");
  const [suggestionStates, setSuggestionStates] = useState<Record<string, SuggestionStateEntry>>({});
  const [saveStatus, setSaveStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "error">("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<ResumeRevisionSummary[]>([]);
  const [isRestoringRevision, setIsRestoringRevision] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const originalScrollRef = useRef<HTMLDivElement>(null);
  const optimizedScrollRef = useRef<HTMLDivElement>(null);
  const [syncScroll, setSyncScroll] = useState<boolean>(true);
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorHtmlRef = useRef<string>("<p></p>");
  const suggestionStatesRef = useRef<Record<string, SuggestionStateEntry>>({});

  useEffect(() => {
    editorHtmlRef.current = editorHtml;
  }, [editorHtml]);

  useEffect(() => {
    suggestionStatesRef.current = suggestionStates;
  }, [suggestionStates]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (saveStatus === "dirty" || saveStatus === "saving") {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [saveStatus]);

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
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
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
    const allowedExt = /\.(pdf|docx|doc|rtf|txt|md)$/i.test(file.name);
    if (!allowedExt) {
      triggerToast("Unsupported file format. Please upload a PDF, DOCX, DOC, RTF, TXT, or MD resume.", "error");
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
    setPreviousMeasuredScore(null);
    isApiLoadingRef.current = true;
    apiErrorRef.current = null;
    setRealScanData(null);
    realScanDataRef.current = null;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = typeof reader.result === "string" ? reader.result : "";
        const commaIdx = result.indexOf(",");
        const base64Data = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        const res = await apiFetch("/api/scan-resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            fileType: file.type,
            base64Data,
            targetRole,
            seniorityLevel,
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
        const initialHtml =
          finalData?.editorHtml || plainTextToEditorHtmlClient(finalData?.parsedText || "");

        setEditorHtml(initialHtml);
        editorHtmlRef.current = initialHtml;
        setSuggestionStates(finalData?.suggestionStates || {});
        suggestionStatesRef.current = finalData?.suggestionStates || {};
        setRevisions(Array.isArray(finalData?.revisions) ? finalData.revisions : []);
        setLastSavedAt(finalData?.lastSavedAt || new Date().toISOString());
        setSaveStatus("saved");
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

  const handleLoadSavedResume = async (record: SavedResumeRecord) => {
    const mapped = mapResumeRecordToScanData(record);
    setUploadedFile({ name: record.resumeName, size: record.fileSize || 0 });
    setTargetRole(record.targetRole || "Backend Engineer");
    setSeniorityLevel(
      normalizeSeniorityLevel(
        record.analysis?.seniorityLevel || record.analysis?.deterministicMetrics?.seniorityLevel
      )
    );
    setTargetJobDescription(mapped.jobDescription || "");
    setPreviousMeasuredScore(null);
    setRealScanData(mapped);
    realScanDataRef.current = mapped;
    setScannedResumeId(record.id);
    setEditorHtml(mapped.editorHtml);
    editorHtmlRef.current = mapped.editorHtml;
    const savedStates = mapped.suggestionStates || {};
    setSuggestionStates(savedStates);
    suggestionStatesRef.current = savedStates;
    setAppliedGrammar(
      (mapped.grammarIssues || []).filter((g: any) => savedStates[g.id]?.status === "accepted").map((g: any) => g.id)
    );
    setAppliedRoadmap(
      (mapped.roadmapRecommendations || []).filter((r: any) => savedStates[r.id]?.status === "accepted").map((r: any) => r.id)
    );
    setRevisions([]);
    setLastSavedAt(mapped.lastSavedAt || null);
    setSaveStatus("saved");
    setIsOptimized(false);
    setHasScanned(true);
    setActiveTab("roadmap");
    triggerToast(`Loaded saved scan "${record.resumeName}" (${record.atsScore}% ATS).`, "info");

    try {
      const res = await apiFetch(`/api/resumes/${encodeURIComponent(record.id)}`);
      if (!res.ok) return;
      const docData = await res.json().catch(() => null);
      if (docData?.success) {
        const merged = {
          ...mapped,
          hasOriginalFile: Boolean(docData.hasOriginalFile),
          originalFormat: docData.originalFormat || mapped.originalFormat,
          originalExtension: docData.originalExtension || mapped.originalExtension,
          defaultExportFormat: docData.defaultExportFormat || mapped.defaultExportFormat,
          convertedFromFormat: docData.convertedFromFormat || mapped.convertedFromFormat,
          editorHtml: docData.editorHtml || mapped.editorHtml,
          editorText: docData.editorText || mapped.editorText
        };
        setRealScanData(merged);
        realScanDataRef.current = merged;
        if (docData.editorHtml) {
          setEditorHtml(docData.editorHtml);
          editorHtmlRef.current = docData.editorHtml;
        }
        if (docData.suggestionStates) {
          setSuggestionStates(docData.suggestionStates);
          suggestionStatesRef.current = docData.suggestionStates;
        }
        if (Array.isArray(docData.revisions)) {
          setRevisions(docData.revisions);
        }
      }
    } catch {
      // Keep local list record state if supplemental GET fails
    }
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
        setEditorHtml("<p></p>");
        setSuggestionStates({});
        setRevisions([]);
      }
      triggerToast("Saved scan removed from workspace.", "info");
    } catch {
      triggerToast("Network error deleting saved scan.", "error");
    }
  };

  const baseScore = realScanData ? (realScanData.atsScore ?? realScanData.analysis?.atsScore ?? 0) : 0;
  const baseMatch = realScanData ? (realScanData.atsMatch ?? realScanData.analysis?.atsMatch ?? baseScore) : 0;
  const grammarIssues = realScanData?.grammarIssues || [];
  const roadmapRecommendations = realScanData?.roadmapRecommendations || [];
  const unifiedSuggestions: UnifiedSuggestionItem[] = [
    ...roadmapRecommendations.map((r: any) => ({
      id: r.id,
      source: "roadmap" as const,
      title: r.issue,
      explanation: r.explanation,
      priority: r.priority,
      atsGain: r.atsGain,
      current: r.current || "",
      suggested: r.suggested || ""
    })),
    ...grammarIssues.map((g: any) => ({
      id: g.id,
      source: "grammar" as const,
      title: g.category || "Grammar & Impact",
      explanation: g.reason || "",
      current: g.current || "",
      suggested: g.suggested || ""
    }))
  ];

  const hasWorkingEdits = appliedGrammar.length > 0 || appliedRoadmap.length > 0 || saveStatus === "dirty";
  const currentEditorText = htmlToPlainTextClient(editorHtml);

  const originalFormat =
    realScanData?.originalFormat ||
    inferFormatFromFilename(uploadedFile?.name, realScanData?.resume?.fileMimeType);
  const defaultExportFormat =
    realScanData?.defaultExportFormat || (originalFormat === "doc" ? "docx" : originalFormat);
  const convertedFromFormat =
    realScanData?.convertedFromFormat || (originalFormat === "doc" ? "doc" : undefined);
  const hasOriginalFile = Boolean(realScanData?.hasOriginalFile ?? realScanData?.resume?.originalStorageKey);

  const pointsPerGrammar =
    grammarIssues.length > 0 ? Math.max(1, Math.round(((98 - baseScore) * 0.25) / grammarIssues.length)) : 0;
  const pointsPerRoadmap =
    roadmapRecommendations.length > 0
      ? Math.max(1, Math.round(((98 - baseScore) * 0.5) / roadmapRecommendations.length))
      : 0;

  const projectedScore = hasWorkingEdits
    ? Math.min(99, baseScore + appliedGrammar.length * pointsPerGrammar + appliedRoadmap.length * pointsPerRoadmap)
    : baseScore;

  const workingRevisedText =
    currentEditorText.trim() ||
    buildWorkingRevisedResumeText({
      parsedText: realScanData?.parsedText || "",
      optimizedResumeText: realScanData?.optimizedResumeText || "",
      grammarIssues,
      roadmapRecommendations,
      appliedGrammar,
      appliedRoadmap
    });

  const persistDocumentDraft = async (options?: { createRevision?: boolean; label?: string; quiet?: boolean }) => {
    if (!scannedResumeId) return;
    setSaveStatus("saving");
    try {
      const res = await apiFetch(`/api/resumes/${encodeURIComponent(scannedResumeId)}/document`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          editorHtml: editorHtmlRef.current,
          suggestionStates: suggestionStatesRef.current,
          createRevision: options?.createRevision ?? true,
          saveLabel: options?.label || "Manual Save"
        })
      });
      if (!res.ok) {
        setSaveStatus("error");
        if (!options?.quiet) triggerToast("Failed to save document draft.", "error");
        return;
      }
      const data = await res.json().catch(() => null);
      if (data?.success) {
        if (data.lastSavedAt) setLastSavedAt(data.lastSavedAt);
        if (Array.isArray(data.revisions)) setRevisions(data.revisions);
      } else {
        setLastSavedAt(new Date().toISOString());
      }
      setSaveStatus("saved");
      if (!options?.quiet) {
        triggerToast("Document draft and revision checkpoint saved.", "success");
      }
    } catch {
      setSaveStatus("error");
      if (!options?.quiet) triggerToast("Network error saving draft.", "error");
    }
  };

  const handleEditorHtmlChange = (nextHtml: string) => {
    setEditorHtml(nextHtml);
    editorHtmlRef.current = nextHtml;
    setSaveStatus("dirty");
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }
    if (scannedResumeId) {
      autosaveTimerRef.current = setTimeout(() => {
        void persistDocumentDraft({ createRevision: false, label: "Autosave", quiet: true });
      }, 1200);
    }
  };

  const handleRestoreRevision = async (revisionId: string) => {
    if (!scannedResumeId) return;
    setIsRestoringRevision(true);
    try {
      const res = await apiFetch(
        `/api/resumes/${encodeURIComponent(scannedResumeId)}/revisions/${encodeURIComponent(revisionId)}/restore`,
        { method: "POST" }
      );
      if (!res.ok) {
        triggerToast("Failed to restore revision.", "error");
        return;
      }
      const data = await res.json();
      if (data.editorHtml) {
        setEditorHtml(data.editorHtml);
        editorHtmlRef.current = data.editorHtml;
      }
      if (data.suggestionStates) {
        setSuggestionStates(data.suggestionStates);
        suggestionStatesRef.current = data.suggestionStates;
        setAppliedGrammar(
          grammarIssues.filter((g: any) => data.suggestionStates[g.id]?.status === "accepted").map((g: any) => g.id)
        );
        setAppliedRoadmap(
          roadmapRecommendations.filter((r: any) => data.suggestionStates[r.id]?.status === "accepted").map((r: any) => r.id)
        );
      }
      if (Array.isArray(data.revisions)) setRevisions(data.revisions);
      if (data.lastSavedAt) setLastSavedAt(data.lastSavedAt);
      setSaveStatus("saved");
      triggerToast("Restored saved revision checkpoint.", "success");
    } catch {
      triggerToast("Network error restoring revision.", "error");
    } finally {
      setIsRestoringRevision(false);
    }
  };

  const handleAcceptSuggestion = (item: UnifiedSuggestionItem, customText?: string) => {
    const replacement = (customText ?? suggestionStatesRef.current[item.id]?.customSuggested ?? item.suggested).trim();
    const result = applySuggestionToEditorHtml(editorHtmlRef.current, {
      before: item.current,
      after: replacement
    });
    if (!result.applied) {
      triggerToast(result.reason || "Could not match suggestion location inside edited document.", "error");
      return;
    }
    const nextStates: Record<string, SuggestionStateEntry> = {
      ...suggestionStatesRef.current,
      [item.id]: {
        status: "accepted",
        customSuggested: replacement,
        updatedAt: new Date().toISOString()
      }
    };
    setEditorHtml(result.nextHtml);
    editorHtmlRef.current = result.nextHtml;
    setSuggestionStates(nextStates);
    suggestionStatesRef.current = nextStates;
    if (item.source === "grammar") {
      setAppliedGrammar((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    } else {
      setAppliedRoadmap((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    }
    setSaveStatus("dirty");
    if (scannedResumeId) {
      void persistDocumentDraft({ createRevision: true, label: `Accepted: ${item.title.slice(0, 40)}`, quiet: true });
    }
    triggerToast(`Applied suggestion "${item.title}" to document.`, "success");
  };

  const handleRejectSuggestion = (item: UnifiedSuggestionItem) => {
    const existing = suggestionStatesRef.current[item.id];
    const nextStates: Record<string, SuggestionStateEntry> = {
      ...suggestionStatesRef.current,
      [item.id]: {
        status: "rejected",
        ...(existing?.customSuggested ? { customSuggested: existing.customSuggested } : {}),
        updatedAt: new Date().toISOString()
      }
    };
    setSuggestionStates(nextStates);
    suggestionStatesRef.current = nextStates;
    setAppliedGrammar((prev) => prev.filter((x) => x !== item.id));
    setAppliedRoadmap((prev) => prev.filter((x) => x !== item.id));
    setSaveStatus("dirty");
    if (scannedResumeId) {
      void persistDocumentDraft({ createRevision: false, quiet: true });
    }
    triggerToast(`Rejected suggestion "${item.title}" — excluded from exports.`, "info");
  };

  const handleRevertSuggestion = (item: UnifiedSuggestionItem) => {
    const existing = suggestionStatesRef.current[item.id];
    if (existing?.status === "accepted") {
      const appliedText = (existing.customSuggested ?? item.suggested).trim();
      const reverted = revertSuggestionInEditorHtml(editorHtmlRef.current, {
        before: item.current,
        appliedText
      });
      if (!reverted.reverted) {
        triggerToast(reverted.reason || "Could not auto-revert; restore a revision instead.", "error");
        return;
      }
      setEditorHtml(reverted.nextHtml);
      editorHtmlRef.current = reverted.nextHtml;
    }
    const nextStates: Record<string, SuggestionStateEntry> = {
      ...suggestionStatesRef.current,
      [item.id]: {
        status: "pending",
        ...(existing?.customSuggested ? { customSuggested: existing.customSuggested } : {}),
        updatedAt: new Date().toISOString()
      }
    };
    setSuggestionStates(nextStates);
    suggestionStatesRef.current = nextStates;
    setAppliedGrammar((prev) => prev.filter((x) => x !== item.id));
    setAppliedRoadmap((prev) => prev.filter((x) => x !== item.id));
    setIsOptimized(false);
    setSaveStatus("dirty");
    if (scannedResumeId) {
      void persistDocumentDraft({ createRevision: false, quiet: true });
    }
    triggerToast(`Reset suggestion "${item.title}" to pending.`, "info");
  };

  const handleUpdateCustomSuggestion = (id: string, customText: string) => {
    setSuggestionStates((prev) => ({
      ...prev,
      [id]: {
        status: prev[id]?.status || "pending",
        customSuggested: customText,
        updatedAt: new Date().toISOString()
      }
    }));
  };

  const handleApplyAllPending = () => {
    let workingHtml = editorHtmlRef.current;
    const nextStates: Record<string, SuggestionStateEntry> = { ...suggestionStatesRef.current };
    const acceptedG: string[] = [...appliedGrammar];
    const acceptedR: string[] = [...appliedRoadmap];
    let appliedCount = 0;
    let skippedCount = 0;

    for (const item of unifiedSuggestions) {
      const currentStatus = nextStates[item.id]?.status || "pending";
      if (currentStatus !== "pending") continue;
      const replacement = (nextStates[item.id]?.customSuggested ?? item.suggested).trim();
      const res = applySuggestionToEditorHtml(workingHtml, {
        before: item.current,
        after: replacement
      });
      if (res.applied) {
        workingHtml = res.nextHtml;
        nextStates[item.id] = {
          status: "accepted",
          customSuggested: replacement,
          updatedAt: new Date().toISOString()
        };
        appliedCount++;
        if (item.source === "grammar" && !acceptedG.includes(item.id)) acceptedG.push(item.id);
        if (item.source === "roadmap" && !acceptedR.includes(item.id)) acceptedR.push(item.id);
      } else {
        skippedCount++;
      }
    }

    setEditorHtml(workingHtml);
    editorHtmlRef.current = workingHtml;
    setSuggestionStates(nextStates);
    suggestionStatesRef.current = nextStates;
    setAppliedGrammar(acceptedG);
    setAppliedRoadmap(acceptedR);
    setIsOptimized(true);
    setSaveStatus("dirty");
    if (scannedResumeId && appliedCount > 0) {
      void persistDocumentDraft({ createRevision: true, label: `Applied ${appliedCount} suggestions`, quiet: true });
    }
    if (skippedCount > 0) {
      triggerToast(`Applied ${appliedCount} suggestion(s); ${skippedCount} skipped because original text was already changed.`, "info");
    } else {
      triggerToast(`Applied ${appliedCount} pending suggestion(s) to your document.`, "success");
    }
  };

  const handleExportDocument = async (
    variant: "edited" | "original",
    format: "same" | "pdf" | "docx" | "rtf" | "txt" | "md"
  ) => {
    if (!scannedResumeId) {
      triggerToast("Upload and save a resume before exporting binary documents.", "error");
      return;
    }
    setIsExporting(true);
    try {
      if (variant === "edited" && saveStatus === "dirty") {
        await persistDocumentDraft({ createRevision: false, quiet: true });
      }
      const res = await apiFetch(
        `/api/resumes/${encodeURIComponent(scannedResumeId)}/export?variant=${variant}&format=${format}`
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || "Export failed.");
      }
      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const fileMatch = disp.match(/filename="?([^"]+)"?/i);
      const exportExt = res.headers.get("X-Export-Format") || defaultExportFormat;
      const convertedFrom = res.headers.get("X-Export-Converted-From");
      const rawNotices = res.headers.get("X-Export-Notices");
      let notices: string[] = [];
      if (rawNotices) {
        try {
          notices = JSON.parse(decodeURIComponent(rawNotices));
        } catch {
          // Ignore malformed header
        }
      }

      const fallbackName = `${(uploadedFile?.name || "resume").replace(/\.[^.]+$/, "")}_${variant}.${exportExt}`;
      const downloadName = fileMatch?.[1] || fallbackName;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      const extraMsg = notices[0]
        ? ` ${notices[0]}`
        : convertedFrom
        ? ` Converted cleanly from .${convertedFrom} to .${exportExt}.`
        : "";
      triggerToast(`Downloaded ${downloadName}.${extraMsg}`, "success");
      onActivityLog?.(`Exported ${variant} resume (${exportExt.toUpperCase()}): ${downloadName}`);
    } catch (err: any) {
      triggerToast(err?.message || "Unable to export resume file.", "error");
    } finally {
      setIsExporting(false);
    }
  };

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
    handleApplyAllPending();
    setActiveTab("after");
    onActivityLog?.("Applied resume rewrite drafts in working preview.");
  };

  const handleRescanRevisedText = async () => {
    const revised = workingRevisedText.trim();
    if (revised.length < 50) {
      triggerToast("Revised document text is too short to re-analyze (minimum 50 characters).", "error");
      return;
    }
    setIsRescanning(true);
    const priorScore = baseScore;
    try {
      let data: any = null;

      // Primary path: persist edits and run real ATS + Gemini re-analysis against the saved document
      if (scannedResumeId) {
        const reanalyzeRes = await apiFetch(`/api/resumes/${encodeURIComponent(scannedResumeId)}/reanalyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            editorHtml: editorHtmlRef.current,
            suggestionStates: suggestionStatesRef.current,
            targetRole,
            seniorityLevel,
            ...(targetJobDescription.trim().length >= 20 ? { jobDescription: targetJobDescription.trim() } : {})
          })
        });
        if (!reanalyzeRes.ok) {
          const errData = await reanalyzeRes.json().catch(() => ({}));
          throw new Error(errData?.error?.message || "Failed to re-analyze saved document.");
        }
        const candidateJson = await reanalyzeRes.json().catch(() => null);
        if (candidateJson && typeof candidateJson.atsScore === "number") {
          data = candidateJson;
        }
      }

      // Fallback path when no saved resume ID exists (or test mocks only stub /api/scan-resume)
      if (!data) {
        const res = await apiFetch("/api/scan-resume", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: uploadedFile?.name ? `${uploadedFile.name.replace(/\.[^.]+$/, "")}_revised.txt` : "Revised_Resume.txt",
            resumeText: revised,
            targetRole,
            seniorityLevel,
            ...(targetJobDescription.trim().length >= 20 ? { jobDescription: targetJobDescription.trim() } : {})
          })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error?.message || "Failed to rescan revised resume text.");
        }
        data = await res.json();
      }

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
      setPreviousMeasuredScore(priorScore);
      setRealScanData(normalizedData);
      realScanDataRef.current = normalizedData;
      setScannedResumeId(data.resume?.id || data.resumeId || scannedResumeId);
      if (data.editorHtml) {
        setEditorHtml(data.editorHtml);
        editorHtmlRef.current = data.editorHtml;
      }
      if (Array.isArray(data.revisions)) setRevisions(data.revisions);
      setAppliedGrammar([]);
      setAppliedRoadmap([]);
      setIsOptimized(false);
      setSaveStatus("saved");
      setLastSavedAt(data.lastSavedAt || new Date().toISOString());
      if (data.resume) {
        setSavedResumes((prev) => [data.resume, ...prev.filter((r) => r.id !== data.resume.id)]);
      }
      triggerToast(`Revised draft rescanned! Measured ATS Score: ${data.atsScore}%`, "success");
      onActivityLog?.(`Rescanned revised resume for ${targetRole}: ${priorScore}% -> ${data.atsScore}%.`);
    } catch (err: any) {
      triggerToast(err?.message || "Failed to rescan revised text.", "error");
    } finally {
      setIsRescanning(false);
    }
  };

  const toggleGrammarFix = (id: string) => {
    const item = unifiedSuggestions.find((s) => s.id === id && s.source === "grammar");
    if (appliedGrammar.includes(id)) {
      if (item) handleRevertSuggestion(item);
      else setAppliedGrammar((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (item) {
      handleAcceptSuggestion(item);
    } else {
      setAppliedGrammar((prev) => [...prev, id]);
    }
  };

  const toggleRoadmapFix = (id: string) => {
    const item = unifiedSuggestions.find((s) => s.id === id && s.source === "roadmap");
    if (appliedRoadmap.includes(id)) {
      if (item) handleRevertSuggestion(item);
      else setAppliedRoadmap((prev) => prev.filter((x) => x !== id));
      return;
    }
    if (item) {
      handleAcceptSuggestion(item);
    } else {
      setAppliedRoadmap((prev) => [...prev, id]);
    }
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
            seniorityLevel,
            keywordSource: realScanData?.keywordSource || realScanData?.deterministicMetrics?.keywordSource || "role_preset",
            atsScore: baseScore,
            atsMatch: baseMatch,
            ...(hasWorkingEdits ? { projectedScore } : {}),
            candidateEmail: currentUser?.email,
            analysis: realScanData?.analysis || {},
            roadmapRecommendations
          },
          null,
          2
        );
        triggerBlobDownload("ats_audit_report.json", jsonContent, "application/json;charset=utf-8");
      } else if (title === "Optimized Resume Text" && (workingRevisedText || realScanData?.optimizedResumeText)) {
        const optimizedLines = [
          workingRevisedText || realScanData.optimizedResumeText,
          "",
          "----------------------------------------",
          `Target Role: ${targetRole} (${seniorityLevel}) | Measured ATS Score: ${baseScore}%${hasWorkingEdits ? ` | Working Draft Est: ~${projectedScore}%` : ""}`,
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
          `File: ${uploadedFile?.name || "Resume"} | Target Role: ${targetRole} (${seniorityLevel})`,
          `Measured ATS Score: ${baseScore}% | Alignment Match: ${baseMatch}%`,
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
    if (!navigator.clipboard?.writeText) {
      triggerToast("Clipboard unavailable. Please download the template instead.", "error");
      return;
    }
    navigator.clipboard
      .writeText(tmpl.rawText)
      .then(() => {
        setCopiedTemplateId(tmpl.id);
        triggerToast(`"${tmpl.name}" copied to clipboard!`, "success");
        setTimeout(() => setCopiedTemplateId(null), 2000);
        onActivityLog?.(`Copied resume template: ${tmpl.name}`);
      })
      .catch(() => {
        triggerToast("Failed to copy template. Please download the template instead.", "error");
      });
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
            className={`fixed bottom-20 md:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl neural-surface text-xs font-mono flex items-center gap-3 ${
              toastMessage.type === "success"
                ? "border-[var(--positive)]/45 text-[var(--positive)]"
                : toastMessage.type === "error"
                ? "border-[var(--negative)]/45 text-[var(--negative)]"
                : "border-[var(--border-strong)] text-[var(--text-primary)]"
            }`}
            style={{ boxShadow: "var(--shadow-float)" }}
          >
            <span>{toastMessage.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Selector & Upload Meta Banner */}
      <div className="bento-card p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 relative overflow-hidden">
        <div className="neural-pathway-accent-line" aria-hidden="true" />
        <div className="space-y-1">
          <div className="text-xs font-mono text-[var(--accent-ink)]">
            ATS resume audit
          </div>
          <h2
            className="text-xl md:text-2xl font-semibold text-[var(--text-primary)] tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            ATS Resume Scanner
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] max-w-xl">
            Parse PDF, DOCX, DOC, RTF, TXT, or MD resumes to inspect ATS section scores, skill gaps, and structured rewrites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="scanner-target-role" className="text-xs font-mono text-[var(--text-muted)]">
              Target role:
            </label>
            <select
              id="scanner-target-role"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              disabled={isScanning}
              className="surface-input rounded-lg px-3 h-9 text-xs font-mono cursor-pointer max-w-[220px]"
            >
              {getTargetRoleTitles().map((roleTitle) => (
                <option key={roleTitle} value={roleTitle}>
                  {roleTitle}
                </option>
              ))}
              {!getTargetRoleTitles().includes(targetRole) && (
                <option value={targetRole}>{targetRole}</option>
              )}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="scanner-seniority-level" className="text-xs font-mono text-[var(--text-muted)]">
              Level:
            </label>
            <select
              id="scanner-seniority-level"
              value={seniorityLevel}
              onChange={(e) => setSeniorityLevel(normalizeSeniorityLevel(e.target.value))}
              disabled={isScanning}
              className="surface-input rounded-lg px-2.5 h-9 text-xs font-mono cursor-pointer"
            >
              {SENIORITY_LEVEL_SPECS.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  {lvl.shortLabel}
                </option>
              ))}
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
          <div className="bento-card p-5 space-y-2 text-left">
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
            className={`bento-card border-dashed p-10 text-center transition-all cursor-pointer ${
              isDragging
                ? "border-[var(--accent)] bg-[var(--bg-raised)] shadow-[var(--shadow-glow-cobalt)]"
                : "border-[var(--border-strong)] hover:border-[var(--accent)]"
            }`}
          >
            <input
              type="file"
              id="enterprise-resume-input"
              className="hidden"
              accept=".pdf,.docx,.doc,.rtf,.txt,.md"
              onChange={handleFileChange}
            />
            <label htmlFor="enterprise-resume-input" className="cursor-pointer block space-y-4">
              <div className="w-12 h-12 bg-[var(--bg-raised)] border border-[var(--border-strong)] rounded-xl flex items-center justify-center mx-auto text-[var(--accent-ink)]">
                <UploadCloud className="h-6 w-6" strokeWidth={1.5} />
              </div>
              <div className="space-y-1">
                <h3
                  className="text-sm font-semibold text-[var(--text-primary)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Drop your resume file here, or{" "}
                  <span className="text-[var(--accent-ink)] underline">browse files</span>
                </h3>
                <p className="text-xs text-[var(--text-secondary)] font-mono">
                  PDF (incl. scanned OCR), DOCX, DOC, RTF, TXT, or MD up to 10 MB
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
            <div className="bento-card p-5 space-y-3">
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
                    className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[var(--bg-app)]/85 border border-[var(--border-hairline)] neural-card-interactive cursor-pointer"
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
        <div className="p-6 bento-card space-y-6 relative overflow-hidden">
          <div className="neural-pathway-accent-line" aria-hidden="true" />
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <span className="text-xs font-mono text-[var(--accent-ink)] block">Analysis in progress</span>
              <h3
                className="text-base font-semibold text-[var(--text-primary)] mt-0.5"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Resume Processing Pipeline
              </h3>
            </div>
            <div className="text-xs font-mono text-[var(--accent-gold)] tabular-nums">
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
            baseMatch={baseMatch}
            projectedScore={projectedScore}
            previousMeasuredScore={previousMeasuredScore}
            hasWorkingEdits={hasWorkingEdits}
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

          <div className="bento-card overflow-hidden">
            <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)]/70 p-2.5 overflow-x-auto">
              <NeuralSegmentedTabs
                layoutId="resume-audit-tabs"
                activeId={activeTab}
                onChange={setActiveTab}
                className="bg-transparent border-0 p-0"
                options={[
                  { id: "roadmap", label: "Optimization Roadmap", icon: ListChecks },
                  { id: "editor", label: "Document Editor", icon: Edit3 },
                  { id: "parameters", label: "ATS Parameters", icon: Sliders },
                  { id: "grammar", label: "Grammar Check", icon: FileText },
                  { id: "keywords", label: "Skills & Keywords", icon: Layers },
                  { id: "experience", label: "Experience Rewrites", icon: Briefcase },
                  { id: "after", label: "Before vs After", icon: Eye },
                  { id: "recruiter", label: "Recruiter Review", icon: Award },
                  { id: "downloads", label: "Exports", icon: Download }
                ]}
              />
            </div>

            <div className="p-6 md:p-8">
              {activeTab === "editor" ? (
                <ResumeDocumentEditor
                  resumeId={scannedResumeId}
                  fileName={uploadedFile?.name}
                  originalFormat={originalFormat}
                  defaultExportFormat={defaultExportFormat}
                  convertedFromFormat={convertedFromFormat}
                  hasOriginalFile={hasOriginalFile}
                  ocrUsed={Boolean(realScanData?.ocrUsed)}
                  editorHtml={editorHtml}
                  onEditorHtmlChange={handleEditorHtmlChange}
                  saveStatus={saveStatus}
                  lastSavedAt={lastSavedAt}
                  onManualSave={() => void persistDocumentDraft({ createRevision: true, label: "Manual Save" })}
                  revisions={revisions}
                  onRestoreRevision={handleRestoreRevision}
                  isRestoringRevision={isRestoringRevision}
                  onReanalyzeDocument={handleRescanRevisedText}
                  isRescanning={isRescanning}
                  onExportDocument={handleExportDocument}
                  isExporting={isExporting}
                  suggestions={unifiedSuggestions}
                  suggestionStates={suggestionStates}
                  onAcceptSuggestion={handleAcceptSuggestion}
                  onRejectSuggestion={handleRejectSuggestion}
                  onRevertSuggestion={handleRevertSuggestion}
                  onUpdateCustomSuggestion={handleUpdateCustomSuggestion}
                  onApplyAllPending={handleApplyAllPending}
                />
              ) : ["roadmap", "parameters", "grammar", "keywords", "experience"].includes(activeTab) ? (
                <ScannerAuditTabs
                  activeTab={activeTab}
                  realScanData={realScanData}
                  targetRole={targetRole}
                  baseMatch={baseMatch}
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
                  resumeId={scannedResumeId}
                  uploadedFileName={uploadedFile?.name}
                  originalFormat={originalFormat}
                  defaultExportFormat={defaultExportFormat}
                  convertedFromFormat={convertedFromFormat}
                  hasOriginalFile={hasOriginalFile}
                  targetRole={targetRole}
                  baseScore={baseScore}
                  baseMatch={baseMatch}
                  projectedScore={projectedScore}
                  hasWorkingEdits={hasWorkingEdits}
                  workingRevisedText={workingRevisedText}
                  editorText={currentEditorText}
                  roadmapRecommendations={roadmapRecommendations}
                  unifiedSuggestions={unifiedSuggestions}
                  suggestionStates={suggestionStates}
                  isOptimized={isOptimized}
                  isRescanning={isRescanning}
                  isExporting={isExporting}
                  handleOptimizeAll={handleOptimizeAll}
                  handleRescanRevisedText={handleRescanRevisedText}
                  onExportDocument={handleExportDocument}
                  onOpenEditor={() => setActiveTab("editor")}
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
