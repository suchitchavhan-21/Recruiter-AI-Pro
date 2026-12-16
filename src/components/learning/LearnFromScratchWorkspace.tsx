import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Compass,
  HelpCircle,
  Lightbulb,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2
} from "lucide-react";
import { apiFetch } from "../../lib/api";

type StartingLevel = "absolute_beginner" | "some_basics" | "intermediate";
type LessonStatus = "locked" | "not_started" | "in_progress" | "mastered";

interface ModuleOutline {
  moduleIndex: number;
  title: string;
  objective: string;
  prerequisites: string[];
  keyConcepts: string[];
  estimatedMinutes: number;
}

interface LessonContent {
  plainIntuition: string;
  realWorldAnalogy: string;
  coreBlocks: Array<{
    heading: string;
    explanation: string;
    exampleCode?: string;
    codeLanguage?: string;
    walkthrough?: string;
  }>;
  commonMistakes: string[];
  practiceChecks: Array<{
    prompt: string;
    kind: "conceptual" | "explain_back" | "snippet_debug";
    expectedFocus: string;
    hint: string;
  }>;
}

interface LearningPathItem {
  id: string;
  topic: string;
  startingLevel: StartingLevel;
  goal: string;
  summary: string;
  modulesOutline: ModuleOutline[];
  progressPercent: number;
  currentModuleIndex: number;
  updatedAt: string;
}

interface LearningLessonItem {
  id: string;
  pathId: string;
  moduleIndex: number;
  title: string;
  status: LessonStatus;
  lessonContent: LessonContent | null;
  bestScore: number;
  attemptsCount: number;
}

interface LearningAttemptItem {
  id: string;
  promptIndex: number;
  promptText: string;
  userAnswer: string;
  score: number;
  aiFeedback: {
    score: number;
    isCorrect: boolean;
    conceptGaps: string[];
    socraticHint: string;
    modelExplanation: string;
  };
  createdAt: string;
}

interface LearnFromScratchWorkspaceProps {
  onUseTemplate?: (company: string, role: string, jdText: string) => void;
  onNotify?: (text: string, type?: "success" | "error" | "info") => void;
}

const QUICK_STARTER_TOPICS = [
  { label: "C++ from Scratch", topic: "Modern C++ (Memory, RAII, OOP, Concurrency)", goal: "Build strong foundations from zero to C++ systems interviews" },
  { label: "SQL & DB Internals", topic: "Relational Databases, SQL Queries, Indexing & Transactions", goal: "Understand joins, B-trees, locks, and query planning from scratch" },
  { label: "System Design Basics", topic: "Distributed Systems & Scalable Architecture", goal: "Learn load balancers, caching, queues, sharding, and reliability from zero" }
];

const LEVEL_LABELS: Record<StartingLevel, string> = {
  absolute_beginner: "Absolute Beginner",
  some_basics: "Some Basics",
  intermediate: "Intermediate"
};

export default function LearnFromScratchWorkspace({
  onUseTemplate,
  onNotify
}: LearnFromScratchWorkspaceProps) {
  const [paths, setPaths] = useState<LearningPathItem[]>([]);
  const [isLoadingPaths, setIsLoadingPaths] = useState(false);

  const [topicInput, setTopicInput] = useState("");
  const [startingLevel, setStartingLevel] = useState<StartingLevel>("absolute_beginner");
  const [goalInput, setGoalInput] = useState("");
  const [isCreatingPath, setIsCreatingPath] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [activePath, setActivePath] = useState<LearningPathItem | null>(null);
  const [lessons, setLessons] = useState<LearningLessonItem[]>([]);
  const [selectedModuleIndex, setSelectedModuleIndex] = useState<number>(0);
  const [activeLesson, setActiveLesson] = useState<LearningLessonItem | null>(null);
  const [isLoadingLesson, setIsLoadingLesson] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);

  const [innerMode, setInnerMode] = useState<"concept" | "practice" | "tutor">("concept");
  const [selectedCheckIndex, setSelectedCheckIndex] = useState<number>(0);
  const [practiceAnswer, setPracticeAnswer] = useState<string>("");
  const [isGrading, setIsGrading] = useState(false);
  const [attempts, setAttempts] = useState<LearningAttemptItem[]>([]);
  const [latestFeedback, setLatestFeedback] = useState<LearningAttemptItem["aiFeedback"] | null>(null);

  const [tutorQuestion, setTutorQuestion] = useState("");
  const [tutorHistory, setTutorHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [isAskingTutor, setIsAskingTutor] = useState(false);

  useEffect(() => {
    let active = true;
    const loadPaths = async () => {
      setIsLoadingPaths(true);
      try {
        const res = await apiFetch("/api/learn/paths");
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (active && Array.isArray(data?.paths)) {
          setPaths(data.paths);
        }
      } catch {
        // Ignore initial load failure when logged out
      } finally {
        if (active) setIsLoadingPaths(false);
      }
    };
    void loadPaths();
    return () => {
      active = false;
    };
  }, []);

  const loadModuleLesson = async (pathId: string, moduleIndex: number, regenerate = false) => {
    setSelectedModuleIndex(moduleIndex);
    setLessonError(null);
    setLatestFeedback(null);
    setPracticeAnswer("");
    setSelectedCheckIndex(0);
    setTutorHistory([]);
    setIsLoadingLesson(true);
    try {
      const res = await apiFetch(
        `/api/learn/paths/${encodeURIComponent(pathId)}/modules/${moduleIndex}/generate${
          regenerate ? "?regenerate=true" : ""
        }`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.lesson) {
        throw new Error(data?.error?.message || "Failed to load module lesson.");
      }
      setActiveLesson(data.lesson);
      setAttempts(Array.isArray(data.attempts) ? data.attempts : []);
      setLessons((prev) =>
        prev.map((l) => (l.id === data.lesson.id ? data.lesson : l))
      );
    } catch (err: any) {
      setLessonError(err?.message || "Unable to load lesson content.");
    } finally {
      setIsLoadingLesson(false);
    }
  };

  const handleOpenPath = async (pathId: string) => {
    setCreateError(null);
    setLessonError(null);
    try {
      const res = await apiFetch(`/api/learn/paths/${encodeURIComponent(pathId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.path) {
        throw new Error(data?.error?.message || "Failed to open learning path.");
      }
      setActivePath(data.path);
      setLessons(Array.isArray(data.lessons) ? data.lessons : []);
      const startIdx = Number(data.path.currentModuleIndex || 0);
      await loadModuleLesson(data.path.id, startIdx);
    } catch (err: any) {
      onNotify?.(err?.message || "Could not load learning path.", "error");
    }
  };

  const handleCreatePath = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (topicInput.trim().length < 2) {
      setCreateError("Enter a topic or skill you want to learn from scratch.");
      return;
    }

    setIsCreatingPath(true);
    try {
      const res = await apiFetch("/api/learn/paths", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicInput.trim(),
          startingLevel,
          ...(goalInput.trim() ? { goal: goalInput.trim() } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.path) {
        throw new Error(data?.error?.message || "Could not generate curriculum.");
      }
      setPaths((prev) => [data.path, ...prev.filter((p) => p.id !== data.path.id)]);
      setActivePath(data.path);
      setLessons(Array.isArray(data.lessons) ? data.lessons : []);
      setTopicInput("");
      setGoalInput("");
      onNotify?.(`Created "${data.path.topic}" curriculum.`, "success");
      await loadModuleLesson(data.path.id, 0);
    } catch (err: any) {
      setCreateError(err?.message || "Curriculum generation failed.");
    } finally {
      setIsCreatingPath(false);
    }
  };

  const handleDeletePath = async (pathId: string) => {
    try {
      const res = await apiFetch(`/api/learn/paths/${encodeURIComponent(pathId)}`, { method: "DELETE" });
      if (!res.ok) return;
      setPaths((prev) => prev.filter((p) => p.id !== pathId));
      if (activePath?.id === pathId) {
        setActivePath(null);
        setLessons([]);
        setActiveLesson(null);
      }
      onNotify?.("Deleted learning path.", "info");
    } catch {
      onNotify?.("Failed to delete learning path.", "error");
    }
  };

  const handleSubmitPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson?.lessonContent || !practiceAnswer.trim()) return;
    const check = activeLesson.lessonContent.practiceChecks[selectedCheckIndex];
    if (!check) return;

    setIsGrading(true);
    setLessonError(null);
    try {
      const res = await apiFetch(`/api/learn/lessons/${encodeURIComponent(activeLesson.id)}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptIndex: selectedCheckIndex,
          promptText: check.prompt,
          expectedFocus: check.expectedFocus,
          userAnswer: practiceAnswer.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.attempt) {
        throw new Error(data?.error?.message || "Failed to grade response.");
      }
      setLatestFeedback(data.attempt.aiFeedback);
      setAttempts((prev) => [data.attempt, ...prev]);
      if (data.lesson) {
        setActiveLesson(data.lesson);
        setLessons((prev) => prev.map((l) => (l.id === data.lesson.id ? data.lesson : l)));
      }
      if (data.path) {
        setActivePath(data.path);
        setPaths((prev) => prev.map((p) => (p.id === data.path.id ? data.path : p)));
      }
    } catch (err: any) {
      setLessonError(err?.message || "Grading failed.");
    } finally {
      setIsGrading(false);
    }
  };

  const handleAskTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLesson || tutorQuestion.trim().length < 2) return;
    const q = tutorQuestion.trim();
    setIsAskingTutor(true);
    setLessonError(null);
    try {
      const res = await apiFetch(`/api/learn/lessons/${encodeURIComponent(activeLesson.id)}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.answer) {
        throw new Error(data?.error?.message || "Tutor could not respond.");
      }
      setTutorHistory((prev) => [...prev, { q, a: data.answer }]);
      setTutorQuestion("");
    } catch (err: any) {
      setLessonError(err?.message || "Tutor request failed.");
    } finally {
      setIsAskingTutor(false);
    }
  };

  const activeOutline =
    activePath?.modulesOutline.find((m) => m.moduleIndex === selectedModuleIndex) || null;
  const activeChecks = activeLesson?.lessonContent?.practiceChecks || [];
  const currentCheck = activeChecks[selectedCheckIndex] || activeChecks[0];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Path Creation & Saved Paths Bar */}
      <div className="bento-card relative overflow-hidden p-6 space-y-5">
        <div className="neural-pathway-accent-line" />
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-mono text-[var(--accent-ink)]">
              Adaptive Guided Learning Studio · Grounded in SQLite &amp; RAG
            </span>
            <h3
              className="text-[var(--text-primary)] text-base font-semibold tracking-tight mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Learn Anything From Scratch
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-2xl">
              Generate an ordered beginner-to-mastery syllabus on any subject, learn with zero-jargon analogies &amp; walkthroughs, verify understanding via Socratic practice checks, and transition into mock interviews.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {QUICK_STARTER_TOPICS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setTopicInput(preset.topic);
                  setGoalInput(preset.goal);
                  setCreateError(null);
                }}
                className="h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-app)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleCreatePath} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              What do you want to learn?
            </label>
            <input
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="e.g., C++ from zero, Distributed Systems, Linear Algebra, Rust..."
              className="w-full surface-input rounded-lg py-2 px-3 text-sm"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              Starting Level
            </label>
            <select
              value={startingLevel}
              onChange={(e) => setStartingLevel(e.target.value as StartingLevel)}
              className="w-full surface-input rounded-lg py-2 px-3 text-sm"
            >
              <option value="absolute_beginner">Absolute Beginner (Zero prior knowledge)</option>
              <option value="some_basics">Some Basics (Know terminology)</option>
              <option value="intermediate">Intermediate (Deepen mastery)</option>
            </select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
              Goal (optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="e.g., Pass systems interviews"
                className="flex-1 surface-input rounded-lg py-2 px-3 text-sm"
              />
              <button
                type="submit"
                disabled={isCreatingPath}
                className="h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>{isCreatingPath ? "Building..." : "Start Path"}</span>
              </button>
            </div>
          </div>
        </form>

        {createError && (
          <div className="p-3 rounded-lg bg-[var(--negative-soft)] border border-[var(--negative)]/40 text-xs text-[var(--negative)]">
            {createError}
          </div>
        )}

        {/* Saved Learning Paths List */}
        {(isLoadingPaths || paths.length > 0) && (
          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
            <span className="text-[11px] font-mono text-[var(--text-muted)] block">
              Saved Learning Paths ({paths.length})
            </span>
            {isLoadingPaths && paths.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] font-mono">Loading saved paths...</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {paths.map((p) => {
                  const isSelected = activePath?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                        isSelected
                          ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                          : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenPath(p.id)}
                        className="flex items-center gap-2 text-left cursor-pointer"
                      >
                        <span className="font-medium text-[var(--text-primary)]">{p.topic}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--accent-ink)] tabular-nums">
                          {p.progressPercent}%
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePath(p.id)}
                        aria-label={`Delete ${p.topic}`}
                        className="text-[var(--text-muted)] hover:text-[var(--negative)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Path Studio */}
      {activePath && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Module Roadmap Rail */}
          <div className="lg:col-span-4 bento-card p-5 space-y-4">
            <div className="space-y-1.5 border-b border-[var(--border-hairline)] pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-mono text-[var(--accent-ink)]">
                  {LEVEL_LABELS[activePath.startingLevel]}
                </span>
                <span className="text-xs font-mono text-[var(--positive)] tabular-nums">
                  {activePath.progressPercent}% Mastered
                </span>
              </div>
              <h4
                className="text-sm font-semibold text-[var(--text-primary)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {activePath.topic}
              </h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{activePath.summary}</p>
              <div className="w-full h-1.5 rounded-full bg-[var(--bg-app)] overflow-hidden mt-2">
                <div
                  className="h-full bg-[var(--positive)] transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, activePath.progressPercent))}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              {lessons.map((l) => {
                const isSelected = l.moduleIndex === selectedModuleIndex;
                const outline = activePath.modulesOutline.find((m) => m.moduleIndex === l.moduleIndex);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => void loadModuleLesson(activePath.id, l.moduleIndex)}
                    className={`w-full p-3 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                      isSelected
                        ? "bg-[var(--bg-raised)] border-[var(--accent)]"
                        : "bg-[var(--bg-app)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        Module {l.moduleIndex + 1} · {outline?.estimatedMinutes || 25}m
                      </span>
                      {l.status === "mastered" ? (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--positive-soft)] text-[var(--positive)] flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" strokeWidth={1.6} />
                          <span>Mastered ({l.bestScore}%)</span>
                        </span>
                      ) : l.status === "in_progress" ? (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-card)] text-[var(--accent-ink)]">
                          In Progress ({l.bestScore}%)
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono text-[var(--text-muted)]">Not Started</span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-[var(--text-primary)]">{l.title}</div>
                  </button>
                );
              })}
            </div>

            {onUseTemplate && (
              <button
                type="button"
                onClick={() =>
                  onUseTemplate(
                    "Mastery Mock Interview",
                    activePath.topic,
                    `Assess candidate mastery on "${activePath.topic}" (${LEVEL_LABELS[activePath.startingLevel]}). Core modules: ${activePath.modulesOutline
                      .map((m) => m.title)
                      .join(", ")}. Objective: ${activePath.goal || activePath.summary}`
                  )
                }
                className="w-full h-9 btn-secondary rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Test Mastery in Mock Interview</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            )}
          </div>

          {/* Interactive Lesson Workspace */}
          <div className="lg:col-span-8 bento-card p-6 space-y-5">
            {isLoadingLesson ? (
              <div className="py-16 text-center space-y-3">
                <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-mono text-[var(--text-secondary)]">
                  Preparing structured lesson from first principles...
                </p>
              </div>
            ) : lessonError ? (
              <div className="p-4 rounded-xl bg-[var(--negative-soft)] border border-[var(--negative)]/40 text-xs text-[var(--negative)] space-y-2">
                <p>{lessonError}</p>
                <button
                  type="button"
                  onClick={() => void loadModuleLesson(activePath.id, selectedModuleIndex)}
                  className="h-8 px-3 btn-secondary rounded-lg text-xs font-mono cursor-pointer"
                >
                  Retry Lesson Load
                </button>
              </div>
            ) : activeLesson?.lessonContent ? (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <span className="text-[11px] font-mono text-[var(--accent-ink)]">
                      Module {activeLesson.moduleIndex + 1} · {activeLesson.status.replace(/_/g, " ")}
                    </span>
                    <h4
                      className="text-lg font-semibold text-[var(--text-primary)] mt-0.5"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {activeLesson.title}
                    </h4>
                    {activeOutline?.objective && (
                      <p className="text-xs text-[var(--text-secondary)] mt-1">{activeOutline.objective}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void loadModuleLesson(activePath.id, activeLesson.moduleIndex, true)}
                      title="Regenerate lesson"
                      className="h-8 px-2.5 btn-secondary rounded-lg text-xs font-mono flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* Inner Mode Selector */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "concept", label: "Concept & Examples", icon: BookOpen },
                    { id: "practice", label: "Active Recall Check", icon: Compass },
                    { id: "tutor", label: "Ask Tutor", icon: MessageSquare }
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = innerMode === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setInnerMode(tab.id as any)}
                        className={`h-8 px-3.5 rounded-lg text-xs font-medium flex items-center gap-1.5 border cursor-pointer ${
                          active
                            ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--text-primary)]"
                            : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 1. CONCEPT & EXAMPLES VIEW */}
                {innerMode === "concept" && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] space-y-1.5">
                        <span className="text-[11px] font-mono text-[var(--accent-ink)] flex items-center gap-1.5">
                          <Lightbulb className="h-3.5 w-3.5" strokeWidth={1.6} />
                          <span>Plain-English Intuition</span>
                        </span>
                        <p className="text-xs text-[var(--text-primary)] leading-relaxed whitespace-pre-line">
                          {activeLesson.lessonContent.plainIntuition}
                        </p>
                      </div>
                      {activeLesson.lessonContent.realWorldAnalogy && (
                        <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] space-y-1.5">
                          <span className="text-[11px] font-mono text-[var(--positive)] block">
                            Everyday Analogy
                          </span>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                            {activeLesson.lessonContent.realWorldAnalogy}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      {activeLesson.lessonContent.coreBlocks.map((block, bIdx) => (
                        <div
                          key={bIdx}
                          className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border-hairline)] space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <h5 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                              <Code2 className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
                              <span>{block.heading}</span>
                            </h5>
                            {block.codeLanguage && (
                              <span className="text-[10px] font-mono text-[var(--text-muted)] uppercase">
                                {block.codeLanguage}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                            {block.explanation}
                          </p>
                          {block.exampleCode && (
                            <pre className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)] overflow-x-auto leading-relaxed">
                              <code>{block.exampleCode}</code>
                            </pre>
                          )}
                          {block.walkthrough && (
                            <p className="text-xs text-[var(--text-secondary)] bg-[var(--bg-app)]/70 p-2.5 rounded-lg border border-[var(--border-hairline)] whitespace-pre-line">
                              <strong className="text-[var(--text-primary)] font-medium">Walkthrough: </strong>
                              {block.walkthrough}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {activeLesson.lessonContent.commonMistakes.length > 0 && (
                      <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--warning)]/35 space-y-2">
                        <span className="text-[11px] font-mono text-[var(--warning)] block">
                          Common Beginner Traps to Avoid
                        </span>
                        <ul className="space-y-1">
                          {activeLesson.lessonContent.commonMistakes.map((mistake, mIdx) => (
                            <li key={mIdx} className="text-xs text-[var(--text-secondary)] flex items-start gap-2">
                              <span className="text-[var(--warning)] mt-0.5">•</span>
                              <span>{mistake}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setInnerMode("practice")}
                        className="h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Verify Understanding (Practice Check)</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. ACTIVE RECALL PRACTICE VIEW */}
                {innerMode === "practice" && currentCheck && (
                  <div className="space-y-4">
                    {activeChecks.length > 1 && (
                      <div className="flex flex-wrap gap-2">
                        {activeChecks.map((_, cIdx) => (
                          <button
                            key={cIdx}
                            type="button"
                            onClick={() => {
                              setSelectedCheckIndex(cIdx);
                              setLatestFeedback(null);
                            }}
                            className={`h-7 px-3 rounded-md text-xs font-mono border cursor-pointer ${
                              selectedCheckIndex === cIdx
                                ? "bg-[var(--bg-raised)] border-[var(--accent)] text-[var(--accent-ink)]"
                                : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-muted)]"
                            }`}
                          >
                            Exercise {cIdx + 1}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[var(--accent-ink)] uppercase">
                          {currentCheck.kind.replace(/_/g, " ")} Check
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)]">
                          Mastery threshold: &gt;= 75%
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                        {currentCheck.prompt}
                      </p>
                      <details className="text-xs text-[var(--text-secondary)] pt-1">
                        <summary className="cursor-pointer font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--accent-ink)]">
                          Show starter hint
                        </summary>
                        <p className="mt-1.5 p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)]">
                          {currentCheck.hint}
                        </p>
                      </details>
                    </div>

                    <form onSubmit={handleSubmitPractice} className="space-y-3">
                      <textarea
                        rows={5}
                        value={practiceAnswer}
                        onChange={(e) => setPracticeAnswer(e.target.value)}
                        placeholder="Write your explanation or short code answer here..."
                        className="w-full surface-input rounded-lg p-3 text-xs leading-relaxed font-mono"
                      />
                      <button
                        type="submit"
                        disabled={isGrading || !practiceAnswer.trim()}
                        className="h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>{isGrading ? "Evaluating Response..." : "Check My Understanding"}</span>
                      </button>
                    </form>

                    {latestFeedback && (
                      <div className="p-4 rounded-xl bg-[var(--bg-app)] border border-[var(--border-strong)] space-y-3">
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-mono font-medium px-2.5 py-1 rounded border tabular-nums ${
                              latestFeedback.isCorrect
                                ? "bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive)]/40"
                                : "bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/40"
                            }`}
                          >
                            {latestFeedback.isCorrect
                              ? `Passed · ${latestFeedback.score}/100`
                              : `Needs Refinement · ${latestFeedback.score}/100`}
                          </span>
                        </div>
                        {latestFeedback.socraticHint && (
                          <div className="text-xs text-[var(--text-primary)] leading-relaxed">
                            <strong className="font-mono text-[var(--accent-ink)] block mb-0.5">
                              Tutor Guidance
                            </strong>
                            <p>{latestFeedback.socraticHint}</p>
                          </div>
                        )}
                        {latestFeedback.conceptGaps.length > 0 && (
                          <div className="text-xs text-[var(--text-secondary)]">
                            <strong className="font-mono text-[var(--warning)] block mb-1">
                              Concept Gaps Spotted
                            </strong>
                            <ul className="space-y-0.5">
                              {latestFeedback.conceptGaps.map((g, gi) => (
                                <li key={gi}>• {g}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {latestFeedback.modelExplanation && (
                          <div className="p-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                            <strong className="font-mono text-[var(--positive)] block mb-1">
                              Clear Benchmark Explanation
                            </strong>
                            {latestFeedback.modelExplanation}
                          </div>
                        )}
                      </div>
                    )}

                    {attempts.length > 0 && (
                      <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1.5">
                        <span className="text-[11px] font-mono text-[var(--text-muted)] block">
                          Saved Attempt History ({attempts.length})
                        </span>
                        {attempts.slice(0, 3).map((a) => (
                          <div
                            key={a.id}
                            className="p-2.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-hairline)] flex items-center justify-between text-xs"
                          >
                            <span className="text-[var(--text-secondary)] truncate max-w-[75%]">
                              {a.userAnswer}
                            </span>
                            <span className="font-mono text-[var(--accent-ink)] tabular-nums">{a.score}/100</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. INTERACTIVE LESSON TUTOR VIEW */}
                {innerMode === "tutor" && (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[var(--bg-app)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
                      <HelpCircle className="h-4 w-4 text-[var(--accent-ink)] shrink-0 mt-0.5" strokeWidth={1.6} />
                      <span>
                        Ask any beginner or deep-dive question about <strong className="text-[var(--text-primary)]">{activeLesson.title}</strong>. Answers stay grounded in this module and your uploaded RAG notes.
                      </span>
                    </div>

                    <div className="space-y-3 max-h-80 overflow-y-auto">
                      {tutorHistory.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)] font-mono py-4 text-center">
                          No questions asked on this module yet.
                        </p>
                      ) : (
                        tutorHistory.map((item, idx) => (
                          <div key={idx} className="space-y-2">
                            <div className="p-3 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]">
                              <span className="font-mono text-[10px] text-[var(--text-muted)] block mb-1">You</span>
                              {item.q}
                            </div>
                            <div className="p-3 rounded-lg bg-[var(--bg-app)] border border-[var(--border-strong)] text-xs text-[var(--text-secondary)] whitespace-pre-line leading-relaxed">
                              <span className="font-mono text-[10px] text-[var(--accent-ink)] block mb-1">
                                AI Tutor
                              </span>
                              {item.a}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <form onSubmit={handleAskTutor} className="flex gap-2">
                      <input
                        type="text"
                        value={tutorQuestion}
                        onChange={(e) => setTutorQuestion(e.target.value)}
                        placeholder={`Ask a question about ${activeLesson.title}...`}
                        className="flex-1 surface-input rounded-lg py-2 px-3 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={isAskingTutor || tutorQuestion.trim().length < 2}
                        className="h-9 px-4 btn-primary rounded-lg text-xs font-medium flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" strokeWidth={1.6} />
                        <span>{isAskingTutor ? "Thinking..." : "Ask"}</span>
                      </button>
                    </form>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
