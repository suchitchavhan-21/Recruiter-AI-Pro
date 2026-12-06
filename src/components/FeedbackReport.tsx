import React, { useState, useEffect } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  BookOpen,
  ArrowLeft,
  Award,
  ChevronRight,
  ChevronLeft,
  TrendingUp,
  Volume2,
  Square,
  MessageSquare
} from "lucide-react";
import { FeedbackReport as FeedbackType, QAHistory, Question } from "../types";
import { getPanelSpeakerForTurn, resolvePanelistVoiceSettings } from "../lib/voiceProfiles";
import { formatDisplayDateTime } from "../lib/dateUtils";

const sarahImg = "/assets/sarah.png";
const davidImg = "/assets/david.png";
const marcusImg = "/assets/marcus.png";

interface FeedbackReportProps {
  evaluation: FeedbackType;
  onBackToDashboard: () => void;
  onNavigateToStudy: () => void;
  questions: Question[];
  answers?: QAHistory[];
  sessionMeta?: {
    company?: string;
    role?: string;
    persona?: string;
    interviewerCount?: number;
    timestamp?: string;
  };
}

interface PanelistCardData {
  name: string;
  role: string;
  avatar: string;
  score: number;
  feedback: string;
  strengths: string[];
  weaknesses: string[];
}

export default function FeedbackReport({
  evaluation,
  onBackToDashboard,
  onNavigateToStudy,
  questions,
  answers = [],
  sessionMeta
}: FeedbackReportProps) {
  const [replayMode, setReplayMode] = useState<"step" | "all">("step");
  const [replayIndex, setReplayIndex] = useState(0);
  const [speakingTag, setSpeakingTag] = useState<"question" | "model" | null>(null);

  useEffect(() => {
    setReplayIndex(0);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [evaluation]);

  const stopReplayAudio = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingTag(null);
  };

  const speakReplayTurn = (text: string, speakerId: 0 | 1 | 2, tag: "question" | "model") => {
    if (!text.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const savedRate = parseFloat(localStorage.getItem("voice_calibrated_rate") || "0.95");
    const savedPitch = parseFloat(localStorage.getItem("voice_calibrated_pitch") || "1.0");
    const voices = window.speechSynthesis.getVoices();
    const profile = resolvePanelistVoiceSettings<SpeechSynthesisVoice>(
      speakerId,
      voices,
      Number.isFinite(savedRate) ? savedRate : 0.95,
      Number.isFinite(savedPitch) ? savedPitch : 1.0
    );
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = profile.rate;
    utterance.pitch = profile.pitch;
    if (profile.voice) utterance.voice = profile.voice;
    utterance.onstart = () => setSpeakingTag(tag);
    utterance.onend = () => setSpeakingTag(null);
    utterance.onerror = () => setSpeakingTag(null);
    window.speechSynthesis.speak(utterance);
  };

  let calculatedScore = Number(evaluation.score);

  if (isNaN(calculatedScore) || evaluation.score === undefined || evaluation.score === null) {
    if (evaluation.questionBreakdown && evaluation.questionBreakdown.length > 0) {
      const validScores = evaluation.questionBreakdown
        .map((q) => Number(q.score))
        .filter((s) => !isNaN(s));
      if (validScores.length > 0) {
        calculatedScore = Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length);
      }
    } else if (evaluation.panelFeedback) {
      const panelVals: number[] = [];
      if (evaluation.panelFeedback.hr?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.hr.score));
      if (evaluation.panelFeedback.technical?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.technical.score));
      if (evaluation.panelFeedback.hiringManager?.score !== undefined) panelVals.push(Number(evaluation.panelFeedback.hiringManager.score));
      const validPanel = panelVals.filter((s) => !isNaN(s));
      if (validPanel.length > 0) {
        calculatedScore = Math.round(validPanel.reduce((a, b) => a + b, 0) / validPanel.length);
      }
    }
  }

  if (isNaN(calculatedScore)) {
    const isStrong = evaluation.overallRating?.toLowerCase().includes("strong");
    const isLean = evaluation.overallRating?.toLowerCase().includes("lean");
    calculatedScore = isStrong ? 88 : isLean ? 74 : 45;
  }

  const score = Math.max(0, Math.min(100, Math.round(calculatedScore)));
  const ratingText = evaluation.overallRating || (score >= 85 ? "Strong Hire" : score >= 70 ? "Lean Hire" : "No Hire");

  const getScoreTone = (val: number) =>
    val >= 85
      ? "text-[var(--positive)] border-[var(--positive)]/30 bg-[var(--positive)]/10"
      : val >= 70
      ? "text-[var(--warning)] border-[var(--warning)]/30 bg-[var(--warning)]/10"
      : "text-[var(--negative)] border-[var(--negative)]/30 bg-[var(--negative)]/10";

  const scoreColorCss = score >= 85 ? "var(--positive)" : score >= 70 ? "var(--warning)" : "var(--negative)";

  const getQuestionType = (q: any, idx: number): string | undefined => questions[idx]?.type || q?.type;

  const techQuestions =
    evaluation.questionBreakdown?.filter((q, idx) => {
      const type = getQuestionType(q, idx);
      return type === "technical" || type === "coding" || type === "system-design";
    }) || [];

  const behavQuestions =
    evaluation.questionBreakdown?.filter((q, idx) => {
      const type = getQuestionType(q, idx);
      return type === "behavioral" || type === "situational" || type === "leadership";
    }) || [];

  const avgDomainScore = (items: typeof techQuestions, fallback: number) =>
    Math.round(
      items.reduce((acc, q) => {
        const val = Number(q.score);
        return acc + (Number.isFinite(val) ? val : fallback);
      }, 0) / items.length
    );

  const technicalAccuracy: number | null =
    techQuestions.length > 0 ? avgDomainScore(techQuestions, score) : null;

  const starConsistency: number | null =
    behavQuestions.length > 0 ? avgDomainScore(behavQuestions, score) : null;

  const panelistCards: PanelistCardData[] = [];
  if (evaluation.panelFeedback?.hr) {
    panelistCards.push({
      name: "Sarah Jenkins",
      role: "HR Manager · Behavioral",
      avatar: sarahImg,
      ...evaluation.panelFeedback.hr
    });
  }
  if (evaluation.panelFeedback?.technical) {
    panelistCards.push({
      name: "David Chen",
      role: "Technical Expert · Architecture",
      avatar: davidImg,
      ...evaluation.panelFeedback.technical
    });
  }
  if (evaluation.panelFeedback?.hiringManager) {
    panelistCards.push({
      name: "Marcus Brody",
      role: "Hiring Manager · Leadership",
      avatar: marcusImg,
      ...evaluation.panelFeedback.hiringManager
    });
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Header Navigation */}
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 border-b border-[var(--border-hairline)] pb-4">
        <button
          onClick={() => {
            stopReplayAudio();
            onBackToDashboard();
          }}
          className="h-9 px-3.5 btn-secondary rounded-lg text-[13px] font-medium flex items-center gap-2 cursor-pointer w-max"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          <span>Exit Feedback Workspace</span>
        </button>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] font-mono">
          {sessionMeta?.company && (
            <span className="px-2.5 py-1 rounded-md bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-primary)]">
              {sessionMeta.company} · {sessionMeta.role || "Engineering"}
            </span>
          )}
          {sessionMeta?.timestamp && <span>{formatDisplayDateTime(sessionMeta.timestamp)}</span>}
          {!sessionMeta?.company && <span>Hiring evaluation & session replay</span>}
        </div>
      </div>

      {/* Main Score & Summary Hero */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col justify-between items-center text-center">
          <div className="w-full text-left">
            <span className="text-xs text-[var(--text-muted)] font-mono block">Calibrated verdict</span>
            <h3 className="text-base font-medium text-[var(--text-primary)] mt-1">Assessment Score</h3>
          </div>

          <div className="relative w-28 h-28 my-6 flex items-center justify-center select-none">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="56"
                cy="56"
                r="48"
                stroke="currentColor"
                className="text-[var(--border-strong)]"
                strokeWidth="7"
                fill="transparent"
              />
              <circle
                cx="56"
                cy="56"
                r="48"
                stroke={scoreColorCss}
                strokeWidth="7"
                fill="transparent"
                strokeDasharray="301"
                strokeDashoffset={301 - (301 * score) / 100}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute text-center">
              <span className="text-2xl font-medium text-[var(--text-primary)] tabular-nums">{score}%</span>
              <span className="text-xs text-[var(--text-muted)] font-mono block">Score</span>
            </div>
          </div>

          <div className={`px-3 py-1 rounded-md border text-xs font-mono font-medium ${getScoreTone(score)}`}>
            {ratingText}
          </div>
        </div>

        <div className="md:col-span-8 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs text-[var(--text-muted)] font-mono">Board commentary</span>
              <span className="text-xs text-[var(--accent-ink)] font-mono">Evaluation rubric</span>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {evaluation.overallFeedback}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-6 pt-5 border-t border-[var(--border-hairline)]">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[var(--text-secondary)]">Technical accuracy</span>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {technicalAccuracy !== null ? `${technicalAccuracy}%` : "Not tested"}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--bg-raised)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${technicalAccuracy ?? 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-[var(--text-secondary)]">STAR consistency</span>
                <span className="text-[var(--text-primary)] font-medium tabular-nums">
                  {starConsistency !== null ? `${starConsistency}%` : "Not tested"}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--bg-raised)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${starConsistency ?? 0}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Panel Scorecards */}
      {evaluation.panelFeedback && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-base font-medium text-[var(--text-primary)] flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--text-muted)]" strokeWidth={1.5} />
              <span>Panel Scorecards</span>
            </h3>
            <span className="text-xs font-mono text-[var(--text-muted)]">Consensus metrics</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {panelistCards.map((card) => (
              <div
                key={card.name}
                className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-3 border-b border-[var(--border-hairline)] pb-3">
                    <div className="w-10 h-10 rounded-full overflow-hidden border border-[var(--border-strong)] shrink-0">
                      <img
                        src={card.avatar}
                        alt={card.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-[14px] font-medium text-[var(--text-primary)] truncate">{card.name}</h4>
                      <p className="text-xs text-[var(--text-muted)] font-mono truncate">{card.role}</p>
                    </div>
                    <span className="ml-auto text-xs font-mono font-medium text-[var(--accent-ink)] tabular-nums shrink-0">
                      {card.score}/100
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed line-clamp-4">
                    "{card.feedback}"
                  </p>
                </div>

                <div className="space-y-1.5 pt-3 border-t border-[var(--border-hairline)]">
                  <div className="flex flex-wrap gap-1.5">
                    {card.strengths.slice(0, 2).map((s, i) => (
                      <span
                        key={i}
                        className="text-xs font-mono text-[var(--positive)] bg-[var(--bg-app)] px-2 py-0.5 rounded border border-[var(--border-hairline)]"
                      >
                        + {s}
                      </span>
                    ))}
                    {card.weaknesses.slice(0, 2).map((w, i) => (
                      <span
                        key={i}
                        className="text-xs font-mono text-[var(--warning)] bg-[var(--bg-app)] px-2 py-0.5 rounded border border-[var(--border-hairline)]"
                      >
                        - {w}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}

            {!evaluation.panelFeedback.hiringManager && (
              <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-5 rounded-xl space-y-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="text-xs font-mono text-[var(--text-muted)] block">Panel consensus</span>
                  <h4 className="text-[14px] font-medium text-[var(--text-primary)]">Recommendation Summary</h4>
                  <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed line-clamp-5">
                    {evaluation.hiringRecommendation ||
                      "Panel consensus indicates solid technical execution with follow-up focus on behavioral depth."}
                  </p>
                </div>
                <div className="text-xs text-[var(--text-muted)] font-mono pt-3 border-t border-[var(--border-hairline)]">
                  Calibration complete
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Interactive Replay & Per-Question Assessment */}
      {(() => {
        const totalReplayTurns = Math.max(
          evaluation.questionBreakdown?.length || 0,
          answers.length,
          questions.length
        );
        if (totalReplayTurns === 0) return null;

        const turns = Array.from({ length: totalReplayTurns }, (_, idx) => {
          const breakdown = evaluation.questionBreakdown?.[idx];
          const recordedAnswer = answers[idx];
          const questionObj = questions[idx];
          const qScore =
            typeof breakdown?.score === "number"
              ? Math.max(0, Math.min(100, Math.round(breakdown.score)))
              : null;
          const speaker = getPanelSpeakerForTurn(
            idx,
            sessionMeta?.interviewerCount || 1,
            sessionMeta?.persona || "mentor"
          );

          return {
            idx,
            questionText:
              breakdown?.questionText ||
              recordedAnswer?.questionText ||
              questionObj?.text ||
              `Question ${idx + 1}`,
            questionType: recordedAnswer?.type || questionObj?.type || "technical",
            userAnswer: recordedAnswer?.answerText || "",
            followUpQuestion: recordedAnswer?.followUpQuestion || "",
            followUpGap: recordedAnswer?.followUpGap || "",
            qScore,
            critique:
              breakdown?.critique ||
              breakdown?.feedback ||
              "No per-question critique recorded for this turn.",
            modelAnswer: breakdown?.modelAnswer || evaluation.idealAnswers?.[idx] || "",
            speaker
          };
        });

        const safeIndex = Math.max(0, Math.min(turns.length - 1, replayIndex));
        const activeTurn = turns[safeIndex];
        const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

        return (
          <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div className="space-y-1">
                <h4 className="text-base font-medium text-[var(--text-primary)]">
                  Interview Q&A replay & scorecard
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Review your recorded answers, panelist audio, scores, and benchmark responses turn by turn.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div className="inline-flex rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] p-1 text-xs font-mono">
                  <button
                    type="button"
                    onClick={() => setReplayMode("step")}
                    className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      replayMode === "step"
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
                    }`}
                  >
                    Step Replay
                  </button>
                  <button
                    type="button"
                    onClick={() => setReplayMode("all")}
                    className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      replayMode === "all"
                        ? "bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border-strong)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent"
                    }`}
                  >
                    All Turns ({turns.length})
                  </button>
                </div>
                <span className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
                  Avg: <strong className="font-medium text-[var(--text-primary)]">{score}%</strong>
                </span>
              </div>
            </div>

            {replayMode === "step" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {turns.map((turn) => {
                      const active = turn.idx === safeIndex;
                      const pillScoreColor =
                        turn.qScore === null
                          ? "bg-[var(--text-muted)]"
                          : turn.qScore >= 85
                          ? "bg-[var(--positive)]"
                          : turn.qScore >= 70
                          ? "bg-[var(--warning)]"
                          : "bg-[var(--negative)]";
                      return (
                        <button
                          key={turn.idx}
                          type="button"
                          onClick={() => {
                            stopReplayAudio();
                            setReplayIndex(turn.idx);
                          }}
                          className={`h-8 px-2.5 rounded-lg text-xs font-mono font-medium border flex items-center gap-1.5 cursor-pointer transition-colors ${
                            active
                              ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                              : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${pillScoreColor}`} />
                          <span>Q{turn.idx + 1}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 text-xs font-mono">
                    <button
                      type="button"
                      disabled={safeIndex === 0}
                      onClick={() => {
                        stopReplayAudio();
                        setReplayIndex((i) => Math.max(0, i - 1));
                      }}
                      className="h-8 px-2.5 rounded-lg btn-secondary disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                      <span>Prev</span>
                    </button>
                    <span className="text-[var(--text-muted)] px-1 tabular-nums">
                      Turn {safeIndex + 1}/{turns.length}
                    </span>
                    <button
                      type="button"
                      disabled={safeIndex === turns.length - 1}
                      onClick={() => {
                        stopReplayAudio();
                        setReplayIndex((i) => Math.min(turns.length - 1, i + 1));
                      }}
                      className="h-8 px-2.5 rounded-lg btn-secondary disabled:opacity-40 cursor-pointer flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={activeTurn.speaker.avatarUrl}
                        alt={activeTurn.speaker.name}
                        className="w-9 h-9 rounded-full object-cover border border-[var(--border-strong)] shrink-0"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-medium text-[var(--text-primary)]">
                            {activeTurn.speaker.name}
                          </span>
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-[var(--bg-raised)] text-[var(--text-secondary)] border border-[var(--border-hairline)]">
                            {activeTurn.questionType}
                          </span>
                        </div>
                        <span className="text-xs font-mono text-[var(--text-muted)]">{activeTurn.speaker.role}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {canSpeak &&
                        (speakingTag ? (
                          <button
                            type="button"
                            onClick={stopReplayAudio}
                            className="h-8 px-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
                          >
                            <Square className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Stop Audio</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                speakReplayTurn(activeTurn.questionText, activeTurn.speaker.id, "question")
                              }
                              className="h-8 px-3 rounded-lg btn-secondary text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                            >
                              <Volume2 className="h-3.5 w-3.5 text-[var(--accent-ink)]" strokeWidth={1.5} />
                              <span>Play Prompt</span>
                            </button>
                            {activeTurn.modelAnswer && (
                              <button
                                type="button"
                                onClick={() =>
                                  speakReplayTurn(activeTurn.modelAnswer, activeTurn.speaker.id, "model")
                                }
                                className="h-8 px-3 rounded-lg btn-secondary text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5 text-[var(--positive)]" strokeWidth={1.5} />
                                <span>Play Model</span>
                              </button>
                            )}
                          </>
                        ))}

                      {activeTurn.qScore !== null && (
                        <span
                          className={`text-xs font-mono font-medium px-2.5 py-1 rounded-md border tabular-nums ${getScoreTone(
                            activeTurn.qScore
                          )}`}
                        >
                          {activeTurn.qScore}/100 Score
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] leading-relaxed space-y-3">
                    <p>"{activeTurn.questionText}"</p>
                    {activeTurn.followUpQuestion && (
                      <div className="p-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] space-y-1 text-[13px] font-normal">
                        <span className="text-xs font-mono text-[var(--accent-ink)] block">
                          Follow-up probe
                        </span>
                        <p className="text-[var(--text-primary)]">"{activeTurn.followUpQuestion}"</p>
                        {activeTurn.followUpGap && (
                          <span className="text-xs font-mono text-[var(--text-muted)] block">
                            Gap probed: {activeTurn.followUpGap}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-[var(--text-muted)] flex items-center gap-1.5">
                          <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Your recorded response</span>
                        </span>
                        {activeTurn.userAnswer && (
                          <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                            {activeTurn.userAnswer.trim().split(/\s+/).length} words
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                        {activeTurn.userAnswer || "No candidate response transcript stored for this turn."}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="p-4 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg space-y-1.5">
                        <span className="text-xs font-mono text-[var(--text-muted)] block">
                          Recruiter evaluation
                        </span>
                        <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{activeTurn.critique}</p>
                      </div>

                      {activeTurn.modelAnswer && (
                        <div className="p-4 bg-[var(--bg-raised)] border border-[var(--border-strong)] rounded-lg space-y-1.5">
                          <span className="text-xs font-mono text-[var(--accent-ink)] block">
                            Benchmark response
                          </span>
                          <p className="text-[13px] text-[var(--text-primary)] leading-relaxed">{activeTurn.modelAnswer}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {turns.map((turn) => (
                  <div
                    key={turn.idx}
                    className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-md bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--text-secondary)] text-xs font-mono flex items-center justify-center tabular-nums">
                          {turn.idx + 1}
                        </span>
                        <h5 className="text-[14px] font-medium text-[var(--text-primary)] line-clamp-1">
                          {turn.questionText}
                        </h5>
                      </div>
                      {turn.qScore !== null && (
                        <span
                          className={`text-xs font-mono font-medium px-2.5 py-0.5 rounded-md border shrink-0 tabular-nums ${getScoreTone(
                            turn.qScore
                          )}`}
                        >
                          {turn.qScore}/100 Score
                        </span>
                      )}
                    </div>

                    {turn.followUpQuestion && (
                      <div className="p-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-strong)] text-[13px] space-y-0.5">
                        <span className="text-xs font-mono text-[var(--accent-ink)] block">
                          Follow-up probe
                        </span>
                        <p className="text-[var(--text-primary)]">"{turn.followUpQuestion}"</p>
                      </div>
                    )}

                    {turn.userAnswer && (
                      <div className="p-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg text-[13px] text-[var(--text-secondary)] leading-relaxed">
                        <span className="text-xs font-mono text-[var(--text-muted)] block mb-1">
                          Your response
                        </span>
                        <p>{turn.userAnswer}</p>
                      </div>
                    )}

                    <div className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                      <span className="text-xs font-mono text-[var(--text-muted)] block mb-1">
                        Evaluation ({turn.speaker.name})
                      </span>
                      <p>{turn.critique}</p>
                    </div>

                    {turn.modelAnswer && (
                      <div className="p-3 bg-[var(--bg-raised)] border border-[var(--border-strong)] rounded-lg text-[13px] text-[var(--text-primary)] leading-relaxed">
                        <span className="text-xs font-mono text-[var(--accent-ink)] block mb-1">
                          Benchmark response
                        </span>
                        <p>{turn.modelAnswer}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Strengths & Improvement Gaps */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
          <h4 className="text-base font-medium text-[var(--text-primary)] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-[var(--positive)]" strokeWidth={1.5} />
            <span>Identified domain strengths</span>
          </h4>

          <div className="space-y-2.5">
            {evaluation.strengths.map((str, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg text-[13px] text-[var(--text-secondary)] leading-relaxed flex gap-3"
              >
                <span className="text-[var(--positive)] shrink-0 font-mono">+</span>
                <p>{str}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
          <h4 className="text-base font-medium text-[var(--text-primary)] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[var(--warning)]" strokeWidth={1.5} />
            <span>Core improvement gaps</span>
          </h4>

          <div className="space-y-2.5">
            {evaluation.improvements.map((gap, idx) => (
              <div
                key={idx}
                className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg text-[13px] text-[var(--text-secondary)] leading-relaxed flex gap-3"
              >
                <span className="text-[var(--warning)] shrink-0 font-mono">-</span>
                <p>{gap}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Mistakes Made & Practice Plan */}
      {((evaluation.mistakesMade && evaluation.mistakesMade.length > 0) ||
        (evaluation.practicePlan && evaluation.practicePlan.length > 0)) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {evaluation.mistakesMade && evaluation.mistakesMade.length > 0 && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
              <h4 className="text-base font-medium text-[var(--text-primary)] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[var(--negative)]" strokeWidth={1.5} />
                <span>Critical mistakes detected</span>
              </h4>
              <div className="space-y-2.5">
                {evaluation.mistakesMade.map((mistake, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-[var(--bg-app)] border border-[var(--negative)]/25 rounded-lg text-[13px] text-[var(--text-secondary)] leading-relaxed flex gap-3"
                  >
                    <span className="text-[var(--negative)] shrink-0 font-mono">x</span>
                    <p>{mistake}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {evaluation.practicePlan && evaluation.practicePlan.length > 0 && (
            <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
              <h4 className="text-base font-medium text-[var(--text-primary)] flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--positive)]" strokeWidth={1.5} />
                <span>Targeted practice roadmap</span>
              </h4>
              <div className="space-y-2.5">
                {evaluation.practicePlan.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg text-[13px] text-[var(--text-secondary)] leading-relaxed flex gap-3"
                  >
                    <span className="text-[var(--accent-ink)] shrink-0 font-mono tabular-nums">{idx + 1}.</span>
                    <p>{step}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ideal Answers Breakdown */}
      {evaluation.idealAnswers && evaluation.idealAnswers.length > 0 && (
        <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl space-y-4">
          <h4 className="text-base font-medium text-[var(--text-primary)]">
            Suggested benchmark structures
          </h4>
          <div className="space-y-3">
            {evaluation.idealAnswers.map((answer, idx) => (
              <div
                key={idx}
                className="p-4 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg space-y-1.5"
              >
                <span className="text-xs font-mono text-[var(--text-muted)]">
                  Question {idx + 1} suggested structure
                </span>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">{answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Study Hub CTA */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] p-6 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h4 className="text-sm font-medium text-[var(--text-primary)]">Refine missing keyword gaps</h4>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Use the STAR Builder worksheets to tighten your project examples.
          </p>
        </div>

        <button
          onClick={onNavigateToStudy}
          className="h-9 px-4 btn-primary rounded-lg text-[13px] font-medium flex items-center gap-2 cursor-pointer shrink-0"
        >
          <BookOpen className="h-4 w-4" strokeWidth={1.5} />
          <span>Launch STAR Worksheet</span>
        </button>
      </div>
    </div>
  );
}
