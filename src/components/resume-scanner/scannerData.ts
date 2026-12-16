import { htmlToPlainTextClient, plainTextToEditorHtmlClient, type SuggestionStateEntry } from "./editorUtils";

export interface SavedResumeRecord {
  id: string;
  resumeName: string;
  fileSize: number;
  fileMimeType?: string;
  originalFormat?: "pdf" | "docx" | "doc" | "rtf" | "txt" | "md";
  originalExtension?: string;
  originalStorageKey?: string;
  editedStorageKey?: string;
  atsScore: number;
  matchScore?: number;
  baselineAtsScore?: number;
  baselineMatchScore?: number;
  targetRole?: string;
  parsedContent?: string;
  editorHtml?: string;
  editorText?: string;
  suggestionStates?: Record<string, SuggestionStateEntry>;
  analysis?: Record<string, any>;
  suggestions?: Array<Record<string, any>>;
  lastSavedAt?: string;
  lastExportFormat?: string;
  lastExportedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export const PIPELINE_STAGES = [
  { key: "upload", label: "Uploading, preserving original & parsing..." },
  { key: "audit", label: "Running deterministic + Gemini ATS audit..." },
  { key: "save", label: "Saving report, document draft & revision..." }
];

export function inferFormatFromFilename(fileName?: string, mimeType?: string): "pdf" | "docx" | "doc" | "rtf" | "txt" | "md" {
  const lower = (fileName || "").toLowerCase();
  const mime = (mimeType || "").toLowerCase();
  if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) return "docx";
  if (lower.endsWith(".doc") || mime === "application/msword") return "doc";
  if (lower.endsWith(".rtf") || mime.includes("rtf")) return "rtf";
  if (lower.endsWith(".md") || mime === "text/markdown") return "md";
  if (lower.endsWith(".txt") || mime === "text/plain") return "txt";
  return "pdf";
}

export function mapResumeRecordToScanData(record: SavedResumeRecord) {
  const analysis: Record<string, any> = record.analysis || {};
  const suggestions = record.suggestions || analysis.suggestions || [];
  const rawGrammar = Array.isArray(analysis.grammarIssues) ? analysis.grammarIssues : [];
  const grammarIssues = rawGrammar.map((g: any, idx: number) => ({
    id: g.id || `g-${idx + 1}`,
    category: g.category || "Grammar & Clarity",
    current: g.current || g.original || "",
    suggested: g.suggested || g.corrected || "",
    reason: g.reason || ""
  }));

  const roadmapRecommendations = suggestions.map((s: any, idx: number) => ({
    id: s.id || `r-${idx + 1}`,
    priority: (s.points ?? 0) >= 6 ? "High Priority" : (s.points ?? 0) >= 4 ? "Medium Priority" : "Low Priority",
    issue: s.title || s.issue || "Optimization Opportunity",
    explanation: s.short || s.explanation || "",
    current: s.before || s.current || "",
    suggested: s.after || s.suggested || "",
    atsGain: s.atsGain || `+${s.points ?? 0}%`,
    recruiterBenefit: s.short || s.recruiterBenefit || ""
  }));

  const keywordSource: "job_description" | "role_preset" =
    analysis.keywordSource === "job_description" ||
    analysis.deterministicMetrics?.keywordSource === "job_description"
      ? "job_description"
      : "role_preset";

  const originalFormat =
    record.originalFormat ||
    analysis.originalFormat ||
    inferFormatFromFilename(record.resumeName, record.fileMimeType);
  const defaultExportFormat = originalFormat === "doc" ? "docx" : originalFormat;
  const convertedFromFormat = originalFormat === "doc" ? "doc" : undefined;
  const parsedText = record.parsedContent || "";
  const editorHtml = record.editorHtml || plainTextToEditorHtmlClient(record.editorText || parsedText);
  const editorText = record.editorText || htmlToPlainTextClient(editorHtml) || parsedText;

  return {
    success: true,
    resumeId: record.id,
    seniorityLevel: analysis.seniorityLevel || analysis.deterministicMetrics?.seniorityLevel || "Senior",
    keywordSource,
    jobDescription: typeof analysis.jobDescription === "string" ? analysis.jobDescription : "",
    originalFormat,
    originalExtension: record.originalExtension || originalFormat,
    hasOriginalFile: Boolean(record.originalStorageKey),
    ocrUsed: Boolean(analysis.ocrUsed),
    defaultExportFormat,
    ...(convertedFromFormat ? { convertedFromFormat } : {}),
    atsScore: record.atsScore,
    atsMatch: record.matchScore ?? analysis.atsMatch ?? record.atsScore,
    baselineAtsScore: record.baselineAtsScore ?? analysis.baselineAtsScore ?? record.atsScore,
    baselineMatchScore: record.baselineMatchScore ?? analysis.baselineMatchScore ?? record.matchScore ?? record.atsScore,
    parsedText,
    editorHtml,
    editorText,
    suggestionStates: record.suggestionStates || {},
    lastSavedAt: record.lastSavedAt || record.updatedAt || record.createdAt,
    recruiterExecutiveSummary: analysis.summary || "",
    optimizedResumeText: analysis.optimizedResumeText || "",
    deterministicMetrics: analysis.deterministicMetrics,
    grammarIssues,
    roadmapRecommendations,
    roleAlignment: {
      targetRoleAlignmentScore: record.matchScore ?? analysis.atsMatch ?? record.atsScore,
      detectedCurrentRole: analysis.targetRole || record.targetRole || "Candidate",
      targetRoleAlignmentFeedback: analysis.summary || "",
      presentTechSkills: analysis.sections?.skills?.found || [],
      missingTechSkills: analysis.sections?.skills?.missing || []
    },
    resume: record,
    analysis
  };
}

export function buildWorkingRevisedResumeText(params: {
  parsedText: string;
  optimizedResumeText?: string;
  grammarIssues: Array<{ id: string; current?: string; suggested?: string }>;
  roadmapRecommendations: Array<{ id: string; current?: string; suggested?: string }>;
  appliedGrammar: string[];
  appliedRoadmap: string[];
}): string {
  const baseText = (params.parsedText || "").trim();
  if (!baseText) return (params.optimizedResumeText || "").trim();

  const selectedEdits = [
    ...params.grammarIssues.filter((g) => params.appliedGrammar.includes(g.id)),
    ...params.roadmapRecommendations.filter((r) => params.appliedRoadmap.includes(r.id))
  ];

  if (selectedEdits.length === 0) {
    return baseText;
  }

  let working = baseText;
  const unmatchedAppends: string[] = [];

  for (const edit of selectedEdits) {
    const current = (edit.current || "").trim();
    const suggested = (edit.suggested || "").trim();
    if (!suggested) continue;

    if (current && working.includes(current)) {
      working = working.replace(current, suggested);
    } else {
      unmatchedAppends.push(`- ${suggested}`);
    }
  }

  if (unmatchedAppends.length > 0) {
    const allSelected =
      selectedEdits.length === params.grammarIssues.length + params.roadmapRecommendations.length;
    if (allSelected && params.optimizedResumeText && params.optimizedResumeText.trim().length > 40) {
      return params.optimizedResumeText.trim();
    }
    working = `${working}\n\n[APPLIED REWRITE DRAFTS]\n${unmatchedAppends.join("\n")}`;
  }

  return working;
}

export function buildMeasuredOverviewMetrics(
  realScanData: any,
  baseScore: number,
  baseMatch: number
) {
  const sections = realScanData?.analysis?.sections || {};
  const formatting = sections.formatting?.score ?? baseScore;
  const projects = sections.projects?.score ?? baseScore;
  const skills = sections.skills?.score ?? baseMatch;
  const education = sections.education?.score ?? baseScore;
  const experience = sections.experience?.score ?? baseScore;
  const grammarIssues = realScanData?.grammarIssues || [];
  const grammar =
    grammarIssues.length > 0
      ? Math.max(40, Math.min(100, Math.round(baseScore - Math.min(20, grammarIssues.length * 3))))
      : baseScore;

  const strengths: string[] = [];
  if (sections.skills?.found?.length) {
    strengths.push(`Matched skills: ${sections.skills.found.slice(0, 6).join(", ")}`);
  }
  if (sections.experience?.feedback) strengths.push(sections.experience.feedback);
  if (sections.education?.feedback) strengths.push(sections.education.feedback);
  if (strengths.length === 0 && realScanData?.recruiterExecutiveSummary) {
    strengths.push(realScanData.recruiterExecutiveSummary);
  }

  const gaps: string[] = [];
  if (sections.skills?.missing?.length) {
    gaps.push(`Missing role skills: ${sections.skills.missing.slice(0, 6).join(", ")}`);
  }
  if (sections.formatting?.feedback) gaps.push(sections.formatting.feedback);
  if (sections.projects?.feedback) gaps.push(sections.projects.feedback);

  const missingSkills: string[] =
    realScanData?.roleAlignment?.missingTechSkills ||
    sections.skills?.missing ||
    [];

  return {
    formatting,
    grammar,
    keywords: baseMatch,
    projects,
    skills,
    experience,
    education,
    recruiter: baseScore,
    parsingCompliance: formatting,
    interviewProbability: baseMatch,
    recruiterConfidence: baseScore,
    firstImpressionLabel:
      baseScore >= 85 ? "Strong Alignment" : baseScore >= 70 ? "Competitive Draft" : "Needs Revision",
    summaryText:
      realScanData?.recruiterExecutiveSummary ||
      realScanData?.analysis?.summary ||
      "Scan summary will appear here once analyzed.",
    strengths,
    gaps,
    missingSkills
  };
}
