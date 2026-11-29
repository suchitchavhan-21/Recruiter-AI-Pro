export interface SavedResumeRecord {
  id: string;
  resumeName: string;
  fileSize: number;
  fileMimeType?: string;
  atsScore: number;
  matchScore?: number;
  targetRole?: string;
  parsedContent?: string;
  analysis?: Record<string, any>;
  suggestions?: Array<Record<string, any>>;
  createdAt: string;
  updatedAt?: string;
}

export const PIPELINE_STAGES = [
  { key: "upload", label: "Uploading resume..." },
  { key: "extract", label: "Reading text..." },
  { key: "parse", label: "Analyzing resume sections..." },
  { key: "ats", label: "Checking resume compatibility..." },
  { key: "grammar", label: "Checking spelling and grammar..." },
  { key: "keyword", label: "Finding key skills..." },
  { key: "formatting", label: "Checking layout formatting..." },
  { key: "experience", label: "Analyzing work history..." },
  { key: "project", label: "Evaluating key projects..." },
  { key: "skills", label: "Grouping technical skills..." },
  { key: "education", label: "Verifying education details..." },
  { key: "recruiter", label: "Getting recruiter feedback..." },
  { key: "suggestions", label: "Creating customized suggestions..." },
  { key: "optimization", label: "Calculating match score..." },
  { key: "comparison", label: "Comparing layout versions..." },
  { key: "reports", label: "Preparing report..." },
  { key: "downloadable", label: "Finishing up your review..." }
];

export function mapResumeRecordToScanData(record: SavedResumeRecord) {
  const analysis: Record<string, any> = record.analysis || {};
  const suggestions = record.suggestions || analysis.suggestions || [];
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

  return {
    success: true,
    resumeId: record.id,
    atsScore: record.atsScore,
    atsMatch: record.matchScore ?? analysis.atsMatch ?? record.atsScore,
    parsedText: record.parsedContent || "",
    recruiterExecutiveSummary: analysis.summary || "",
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

export function buildMeasuredOverviewMetrics(
  realScanData: any,
  baseScore: number,
  calculatedScore: number,
  calculatedAtsMatch: number,
  appliedGrammarCount: number,
  appliedRoadmapCount: number
) {
  const sections = realScanData?.analysis?.sections || {};
  const formatting = sections.formatting?.score ?? baseScore;
  const projects = sections.projects?.score ?? baseScore;
  const skills = sections.skills?.score ?? calculatedAtsMatch;
  const education = sections.education?.score ?? baseScore;
  const experience = Math.min(100, (sections.experience?.score ?? baseScore) + appliedRoadmapCount * 4);
  const grammarIssues = realScanData?.grammarIssues || [];
  const grammar = grammarIssues.length > 0
    ? Math.min(100, Math.round((appliedGrammarCount / grammarIssues.length) * 20 + baseScore * 0.8))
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
    keywords: calculatedAtsMatch,
    projects,
    skills,
    experience,
    education,
    recruiter: calculatedScore,
    parsingCompliance: formatting,
    interviewProbability: calculatedAtsMatch,
    recruiterConfidence: calculatedScore,
    firstImpressionLabel:
      calculatedScore >= 85 ? "Strong Alignment" : calculatedScore >= 70 ? "Competitive Draft" : "Needs Revision",
    summaryText:
      realScanData?.recruiterExecutiveSummary ||
      realScanData?.analysis?.summary ||
      "Scan summary will appear here once analyzed.",
    strengths,
    gaps,
    missingSkills
  };
}
