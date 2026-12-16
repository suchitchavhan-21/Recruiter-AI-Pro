import { Response } from "express";
import { 
  listInterviewsByUserId, 
  listResumesByUserId, 
  listApplicationsByUserId, 
  listSTARStoriesByUserId, 
  listActivitiesByUserId,
  getLearningSummaryByUserId
} from "../db/repository";
import { AuthenticatedRequest } from "../middleware/auth";

function averageNumbers(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round(values.reduce((acc, v) => acc + v, 0) / values.length);
}

export async function getDashboardAnalyticsHandler(req: AuthenticatedRequest, res: Response) {
  if (!req.user?.userId) {
    return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Unauthorized" } });
  }

  const userId = req.user.userId;

  const [interviews, resumes, applications, stories, activities, learningSummary] = await Promise.all([
    listInterviewsByUserId(userId, { limit: 500 }),
    listResumesByUserId(userId, { limit: 200 }),
    listApplicationsByUserId(userId, { limit: 500 }),
    listSTARStoriesByUserId(userId, { limit: 500 }),
    listActivitiesByUserId(userId, { limit: 500 }),
    getLearningSummaryByUserId(userId)
  ]);

  // Real Database-driven Aggregations (zero synthetic offsets or guessing)
  const totalInterviews = interviews.length;
  const avgScore = averageNumbers(interviews.map((i) => i.score || 0)) ?? 0;

  const latestResume = resumes[0] || null;
  const atsScore = latestResume ? latestResume.atsScore : 0;
  const matchScore = latestResume ? (latestResume.matchScore ?? latestResume.atsScore) : 0;
  const totalApplications = applications.length;
  const totalStories = stories.length;

  // Timeline score history
  const scoreHistory = interviews.slice(0, 10).reverse().map((i) => ({
    id: i.id,
    date: new Date(i.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    score: i.score,
    role: i.role,
    company: i.company
  }));

  // Aggregated Strengths & Weaknesses + measured question-level breakdown
  const allStrengths = new Set<string>();
  const allImprovements = new Set<string>();
  const technicalScores: number[] = [];
  const behavioralScores: number[] = [];
  const architectureSessionScores: number[] = [];
  const mentorSessionScores: number[] = [];
  const leadershipSessionScores: number[] = [];

  for (const i of interviews) {
    if (Array.isArray(i.evaluation?.strengths)) {
      i.evaluation.strengths.forEach((s) => allStrengths.add(s));
    }
    if (Array.isArray(i.evaluation?.improvements)) {
      i.evaluation.improvements.forEach((imp) => allImprovements.add(imp));
    }

    if (i.persona === "architect") architectureSessionScores.push(i.score);
    else if (i.persona === "product_leader") leadershipSessionScores.push(i.score);
    else mentorSessionScores.push(i.score);

    const breakdown = Array.isArray(i.evaluation?.questionBreakdown) ? i.evaluation.questionBreakdown : [];
    for (let idx = 0; idx < breakdown.length; idx++) {
      const qScore = Number(breakdown[idx]?.score);
      if (!Number.isFinite(qScore)) continue;
      const qType = i.answers?.[idx]?.type || i.questions?.[idx]?.type;
      if (qType === "behavioral" || qType === "leadership" || qType === "situational") behavioralScores.push(qScore);
      else technicalScores.push(qScore);
    }
  }

  // Grounded competencies: return measured averages when assessed, null when zero samples exist
  const competencies = [
    {
      subject: "Technical Depth",
      score: averageNumbers(technicalScores),
      sampleCount: technicalScores.length,
      fullMark: 100
    },
    {
      subject: "Behavioral STAR",
      score: averageNumbers(behavioralScores),
      sampleCount: behavioralScores.length,
      fullMark: 100
    },
    {
      subject: "System Architecture",
      score: averageNumbers(architectureSessionScores),
      sampleCount: architectureSessionScores.length,
      fullMark: 100
    },
    {
      subject: "Product & Leadership",
      score: averageNumbers(leadershipSessionScores),
      sampleCount: leadershipSessionScores.length,
      fullMark: 100
    },
    {
      subject: "Resume ATS Readiness",
      score: resumes.length > 0 ? atsScore : null,
      sampleCount: resumes.length,
      fullMark: 100
    }
  ];

  const averageNumbersList = averageNumbers;
  void averageNumbersList;

  // Compute full-DB streak across all persisted interview timestamps
  let currentStreak = 0;
  try {
    const dayTimestamps = Array.from(
      new Set(
        interviews
          .map((i) => {
            const d = new Date(i.createdAt);
            return Number.isNaN(d.getTime())
              ? Number.NaN
              : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
          })
          .filter((ts) => Number.isFinite(ts))
      )
    ).sort((a, b) => b - a);

    if (dayTimestamps.length > 0) {
      const today = new Date();
      const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
      const oneDayMs = 24 * 60 * 60 * 1000;
      if (todayMidnight - dayTimestamps[0] <= oneDayMs) {
        currentStreak = 1;
        for (let idx = 0; idx < dayTimestamps.length - 1; idx++) {
          if (dayTimestamps[idx] - dayTimestamps[idx + 1] === oneDayMs) currentStreak++;
          else if (dayTimestamps[idx] - dayTimestamps[idx + 1] > oneDayMs) break;
        }
      }
    }
  } catch {
    currentStreak = interviews.length > 0 ? 1 : 0;
  }

  let weakArea = "Not assessed yet";
  if (interviews.length > 0) {
    const sortedLowest = [...interviews].sort((a, b) => (a.score || 0) - (b.score || 0));
    const lowest = sortedLowest[0];
    if (lowest?.persona === "architect") weakArea = "System Design";
    else if (lowest?.persona === "mentor") weakArea = "Behavioral Pitch";
    else if (lowest?.persona === "product_leader") weakArea = "Product Strategy";
    else weakArea = "Technical Depth";
  }

  return res.status(200).json({
    success: true,
    stats: {
      totalInterviews,
      avgScore,
      atsScore,
      matchScore,
      currentStreak,
      weakArea,
      resumeCount: resumes.length,
      latestResumeName: latestResume?.resumeName || null,
      latestResumeTargetRole: latestResume?.targetRole || null,
      totalApplications,
      totalStories,
      recentActivityCount: activities.length
    },
    scoreHistory,
    competencies,
    learningSummary,
    strengths: Array.from(allStrengths).slice(0, 5),
    improvements: Array.from(allImprovements).slice(0, 5),
    recentInterviews: interviews.slice(0, 5)
  });
}

