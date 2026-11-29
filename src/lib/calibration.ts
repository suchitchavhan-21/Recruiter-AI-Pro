import { InterviewSession } from "../types";

export type WizardDifficulty = "easy" | "medium" | "hard" | "faang" | "staff" | "principal";

export interface DifficultyRecommendation {
  wizardDifficulty: WizardDifficulty;
  targetDifficulty: "Entry" | "Mid" | "Senior" | "Expert";
  averageScore: number | null;
  sessionCount: number;
  label: string;
  reason: string;
}

export function computeCalibratedDifficulty(
  sessions: Pick<InterviewSession, "score">[]
): DifficultyRecommendation {
  const validScores = sessions
    .map((s) => s.score)
    .filter((score) => typeof score === "number" && Number.isFinite(score) && score >= 0);

  if (validScores.length === 0) {
    return {
      wizardDifficulty: "hard",
      targetDifficulty: "Senior",
      averageScore: null,
      sessionCount: 0,
      label: "Baseline Calibration (Senior / L5)",
      reason: "Complete your first scored interview session to unlock adaptive difficulty calibration."
    };
  }

  const avg = Math.round(validScores.reduce((acc, s) => acc + s, 0) / validScores.length);
  if (avg < 60) {
    return {
      wizardDifficulty: "easy",
      targetDifficulty: "Entry",
      averageScore: avg,
      sessionCount: validScores.length,
      label: "Foundational Drill (Easy / Associate)",
      reason: `Based on ${validScores.length} session(s) averaging ${avg}%, consolidate core fundamentals before stepping up.`
    };
  }
  if (avg < 75) {
    return {
      wizardDifficulty: "medium",
      targetDifficulty: "Mid",
      averageScore: avg,
      sessionCount: validScores.length,
      label: "Progressive Calibration (Medium / L4)",
      reason: `Based on ${validScores.length} session(s) averaging ${avg}%, sharpen architectural clarity and concrete STAR metrics.`
    };
  }
  if (avg < 88) {
    return {
      wizardDifficulty: "hard",
      targetDifficulty: "Senior",
      averageScore: avg,
      sessionCount: validScores.length,
      label: "Senior Benchmark (Hard / L5)",
      reason: `Based on ${validScores.length} session(s) averaging ${avg}%, you are calibrated for distributed trade-offs and system limits.`
    };
  }
  return {
    wizardDifficulty: "staff",
    targetDifficulty: "Expert",
    averageScore: avg,
    sessionCount: validScores.length,
    label: "Staff Stretch Bar (L6 Leadership)",
    reason: `With a ${avg}% average across ${validScores.length} session(s), step up to Staff/Principal multi-team architectural rigor.`
  };
}
