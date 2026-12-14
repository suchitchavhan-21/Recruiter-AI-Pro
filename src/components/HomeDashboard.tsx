import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Mic,
  MicOff,
  Briefcase,
  FileText,
  BookOpen,
  Sliders,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { UserProfile, InterviewSession } from "../types";

interface HomeDashboardProps {
  currentUser?: UserProfile | null;
  sessionsHistory?: InterviewSession[];
  onStartInterview: () => void;
  onExploreCompanies?: (company?: string, focus?: string) => void;
  onNavigateToStudy?: () => void;
  onNavigateToResume?: () => void;
  onNavigateToCalibrate?: () => void;
}

type MicConnectionState = "idle" | "connecting" | "active" | "denied" | "unavailable";

interface SavedVoiceTelemetry {
  calibrated: boolean;
  measuredWpm: number | null;
  fidelity: number | null;
}

function readSavedVoiceTelemetry(): SavedVoiceTelemetry {
  if (typeof window === "undefined" || !window.localStorage) {
    return { calibrated: false, measuredWpm: null, fidelity: null };
  }
  try {
    const calibrated = window.localStorage.getItem("voice_calibrated_active") === "true";
    const rawWpm = Number(window.localStorage.getItem("voice_calibrated_wpm"));
    const rawFidelity = Number(window.localStorage.getItem("voice_calibrated_fidelity"));
    return {
      calibrated,
      measuredWpm: Number.isFinite(rawWpm) && rawWpm > 0 ? Math.round(rawWpm) : null,
      fidelity: Number.isFinite(rawFidelity) && rawFidelity > 0 ? Math.round(rawFidelity) : null
    };
  } catch {
    return { calibrated: false, measuredWpm: null, fidelity: null };
  }
}

function getLatestSessionWithOrder(sessions: InterviewSession[]): InterviewSession | null {
  if (!sessions.length) return null;
  let best = sessions[0];
  let bestTs = Date.parse(best.timestamp || "");
  for (let i = 1; i < sessions.length; i += 1) {
    const candidate = sessions[i];
    const candidateTs = Date.parse(candidate.timestamp || "");
    if (!Number.isNaN(candidateTs) && (Number.isNaN(bestTs) || candidateTs > bestTs)) {
      best = candidate;
      bestTs = candidateTs;
    }
  }
  return best;
}

function getLatestScoredSession(sessions: InterviewSession[]): InterviewSession | null {
  const scored = sessions.filter((s) => {
    const n = Number(s.score);
    return Number.isFinite(n) && n >= 0 && n <= 100;
  });
  return getLatestSessionWithOrder(scored);
}

export default function HomeDashboard({
  currentUser,
  sessionsHistory = [],
  onStartInterview,
  onExploreCompanies,
  onNavigateToStudy,
  onNavigateToResume,
  onNavigateToCalibrate
}: HomeDashboardProps) {
  const validScores = useMemo(
    () =>
      sessionsHistory
        .map((s) => Number(s.score))
        .filter((s) => Number.isFinite(s) && s >= 0 && s <= 100),
    [sessionsHistory]
  );

  const averageScore = useMemo(
    () =>
      validScores.length > 0
        ? Math.round(validScores.reduce((sum, val) => sum + val, 0) / validScores.length)
        : null,
    [validScores]
  );

  const latestSession = useMemo(() => getLatestSessionWithOrder(sessionsHistory), [sessionsHistory]);
  const latestScoredSession = useMemo(() => getLatestScoredSession(sessionsHistory), [sessionsHistory]);
  const latestBenchmarkScore =
    latestScoredSession !== null ? Math.round(Number(latestScoredSession.score)) : null;

  const firstName = (currentUser?.name || "Candidate").trim().split(/\s+/)[0] || "Candidate";

  const hasMediaDevices =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function";

  const speechRecognitionSupported =
    typeof window !== "undefined" &&
    Boolean(
      (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as Window & { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const [savedVoice, setSavedVoice] = useState<SavedVoiceTelemetry>(() => readSavedVoiceTelemetry());
  const [micState, setMicState] = useState<MicConnectionState>(() =>
    hasMediaDevices ? "idle" : "unavailable"
  );
  const [liveAudioLevel, setLiveAudioLevel] = useState<number>(0);

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopLiveMicCheck = () => {
    if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setLiveAudioLevel(0);
    setMicState(hasMediaDevices ? "idle" : "unavailable");
  };

  useEffect(() => {
    setSavedVoice(readSavedVoiceTelemetry());

    let cancelled = false;
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          if (!cancelled && status.state === "denied") {
            setMicState("denied");
          }
        })
        .catch(() => {
          // Permissions API for microphone is not supported in all browsers
        });
    }

    return () => {
      cancelled = true;
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  const handleToggleMicCheck = async () => {
    if (micState === "active" || micState === "connecting") {
      stopLiveMicCheck();
      return;
    }
    if (!hasMediaDevices) {
      setMicState("unavailable");
      return;
    }

    setMicState("connecting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const sampleLevel = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSquares += normalized * normalized;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          const percent = Math.min(100, Math.round(rms * 240));
          setLiveAudioLevel(percent);
          rafRef.current = requestAnimationFrame(sampleLevel);
        };
        sampleLevel();
      }

      setMicState("active");
    } catch {
      stopLiveMicCheck();
      setMicState("denied");
    }
  };

  const targetCompanies = [
    { name: "Google", code: "G", focus: "L5/L6 Systems" },
    { name: "Stripe", code: "S", focus: "API & Reliability" },
    { name: "OpenAI", code: "O", focus: "Applied ML & Scale" },
    { name: "Amazon", code: "A", focus: "Leadership & Distributed" },
    { name: "Meta", code: "M", focus: "Product Architecture" },
    { name: "Netflix", code: "N", focus: "Streaming & Edge" }
  ];

  const workflows = [
    {
      title: "Mock interview boardroom",
      description: "Voice-driven technical, system design, and behavioral rounds with adaptive follow-ups.",
      meta: "Voice & STAR",
      icon: Mic,
      action: onStartInterview
    },
    {
      title: "ATS resume audit",
      description: "Benchmark your resume against a target job description and uncover missing role signals.",
      meta: "PDF / DOCX",
      icon: FileText,
      action: onNavigateToResume
    },
    {
      title: "Roles & application tracker",
      description: "Launch role-calibrated practice templates and track application stages in one view.",
      meta: "Pipeline",
      icon: Briefcase,
      action: () => onExploreCompanies?.()
    },
    {
      title: "STAR story bank & study hub",
      description: "Organize structured behavioral examples and domain rubrics ahead of live rounds.",
      meta: "Study notes",
      icon: BookOpen,
      action: onNavigateToStudy
    }
  ];

  const micStatusLabel =
    micState === "active"
      ? "Microphone active"
      : micState === "connecting"
        ? "Connecting microphone…"
        : micState === "denied"
          ? "Microphone permission denied"
          : micState === "unavailable"
            ? "Microphone unavailable"
            : "Microphone not connected";

  const footerReadinessLabel =
    micState === "active"
      ? "Live microphone signal active"
      : savedVoice.calibrated
        ? "Audio profile calibrated"
        : micState === "denied"
          ? "Microphone access blocked"
          : "Run Audio check before live voice rounds";

  const runCountLabel = `${validScores.length} ${validScores.length === 1 ? "run" : "runs"}`;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Editorial Greeting Header + Quiet Hairline KPI Strip */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-1">
        <div className="space-y-2 max-w-2xl">
          <p className="text-[14px] text-[var(--text-secondary)]">
            Welcome back, <span className="font-medium text-[var(--text-primary)]">{firstName}</span>
          </p>
          <h1
            className="text-[28px] sm:text-[34px] lg:text-[38px] font-semibold text-[var(--text-primary)] tracking-[-0.03em] leading-[1.1]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Your next interview, engineered for success.
          </h1>
          <p className="text-[14.5px] text-[var(--text-secondary)] leading-[1.55] max-w-xl">
            Structured mock interviews, ATS resume audits, and rubric-grounded feedback tailored to your target role.
          </p>
        </div>

        {/* Hairline-divided KPI panel backed solely by completed sessions */}
        <div
          aria-label="Session performance summary"
          className="relative overflow-hidden grid grid-cols-2 divide-x divide-[var(--border-hairline)] rounded-2xl neural-surface px-1 py-3.5 shrink-0 w-full sm:w-auto"
        >
          <div className="neural-pathway-accent-line opacity-75" aria-hidden="true" />
          <div className="px-4 sm:px-5 min-w-[132px]">
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span>Mock runs</span>
            </p>
            <p
              className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums tracking-[-0.02em] mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {validScores.length}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {validScores.length === 0 ? "No sessions yet" : "Completed sessions"}
            </p>
          </div>
          <div className="px-4 sm:px-5 min-w-[144px]">
            <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-gold)]" aria-hidden="true" />
              <span>Average score</span>
            </p>
            <p
              className="text-2xl font-semibold text-[var(--accent-gold)] tabular-nums tracking-[-0.02em] mt-0.5"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {averageScore !== null ? `${averageScore}%` : "—"}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {averageScore !== null ? "Mean rubric score" : "Not assessed"}
            </p>
          </div>
        </div>
      </header>

      {/* Primary Asymmetric Split: Studio Hero (7) + Studio Telemetry (5) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          aria-labelledby="heading-interview-studio"
          className="lg:col-span-7 bento-card p-6 sm:p-7 md:p-8 flex flex-col justify-between gap-7 relative overflow-hidden"
        >
          <div
            className="neural-pathway-accent-line absolute inset-x-0 top-0 pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 pointer-events-none bg-[radial-gradient(62%_48%_at_0%_0%,rgba(59,130,246,0.085),transparent_70%)]"
            aria-hidden="true"
          />

          <div className="space-y-5 relative z-10">
            <div className="space-y-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent-ink)]">
                Primary workspace
              </p>
              <h2
                id="heading-interview-studio"
                className="text-[22px] sm:text-[24px] font-semibold text-[var(--text-primary)] tracking-[-0.022em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Interview studio
              </h2>
              <p className="text-[14.5px] sm:text-[15px] text-[var(--text-secondary)] leading-[1.6] max-w-xl">
                Practice technical, system design, and behavioral rounds with structured follow-ups and hiring-bar rubric scoring calibrated to your target track.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartInterview}
                className="min-h-[44px] h-11 px-5 btn-primary rounded-xl text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                id="btn-start-simulation"
              >
                <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Start mock interview</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onNavigateToResume}
                className="min-h-[44px] h-11 px-5 btn-secondary rounded-xl text-[14px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="h-4 w-4 text-[var(--text-secondary)]" strokeWidth={1.65} aria-hidden="true" />
                <span>Audit resume</span>
              </button>

              <button
                type="button"
                onClick={() => onExploreCompanies?.()}
                className="min-h-[44px] h-11 px-4 rounded-xl text-[14px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-raised)]/80 border border-transparent hover:border-[var(--border-hairline)] transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                id="btn-explore-companies"
              >
                <span>Explore roles</span>
                <ArrowUpRight className="h-4 w-4" strokeWidth={1.65} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Factual capability summary strip — clean hairline dividers */}
          <div className="pt-5 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-5 relative z-10">
            <div className="space-y-1">
              <h3 className="text-[13px] font-medium text-[var(--text-primary)]">Voice &amp; STAR</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Live transcription and structured behavioral follow-ups
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="text-[13px] font-medium text-[var(--text-primary)]">ATS audit</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                PDF and DOCX alignment against target job descriptions
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="text-[13px] font-medium text-[var(--text-primary)]">RAG grounding</h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                Role rubrics anchored to your indexed engineering notes
              </p>
            </div>
          </div>
        </section>

        {/* Right Telemetry Console — strictly real session + hardware data */}
        <section
          aria-labelledby="heading-studio-telemetry"
          className="lg:col-span-5 bento-card-dark p-6 sm:p-7 flex flex-col justify-between gap-5 relative overflow-hidden"
        >
          <div
            className="neural-pathway-accent-line absolute inset-x-0 top-0 pointer-events-none"
            aria-hidden="true"
          />

          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
            <h2
              id="heading-studio-telemetry"
              className="text-[13px] font-medium text-[var(--text-secondary)]"
            >
              Studio telemetry
            </h2>
            <span className="text-xs font-mono text-[var(--accent-ink)] tabular-nums">
              {averageScore !== null ? `${averageScore}% Avg (${runCountLabel})` : "No sessions yet"}
            </span>
          </div>

          {/* Latest Benchmark (distinct from average) + Active Track */}
          <div className="grid grid-cols-2 gap-4 items-start">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Latest benchmark</p>
              <p
                data-testid="latest-benchmark-value"
                className="text-[36px] sm:text-[40px] font-semibold text-[var(--text-primary)] tabular-nums leading-none mt-1.5 tracking-[-0.03em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {latestBenchmarkScore !== null ? `${latestBenchmarkScore}%` : "—"}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                {latestBenchmarkScore !== null ? "Most recent completed run" : "Not assessed"}
              </p>
            </div>

            <div className="text-right min-w-0">
              <p className="text-xs text-[var(--text-muted)]">Active track</p>
              <p
                data-testid="active-track-value"
                className="text-sm font-medium text-[var(--text-primary)] mt-1.5 truncate"
                title={
                  latestSession
                    ? `${latestSession.company} · ${latestSession.role}`
                    : "Not assessed"
                }
              >
                {latestSession ? `${latestSession.company} · ${latestSession.role}` : "Not assessed"}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-1">
                {latestSession ? "From latest interview" : "Start a session to set track"}
              </p>
            </div>
          </div>

          {/* Honest Audio & Speaking Pace Readiness Module (zero fake waveforms) */}
          <div className="rounded-xl bg-[var(--bg-app)]/85 border border-[var(--border-hairline)] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <span>Target speaking pace</span>
                <span className="font-mono tabular-nums text-[var(--accent-gold)] font-medium">
                  130–160 WPM
                </span>
              </div>
              <span className="font-mono tabular-nums text-[var(--text-muted)]">
                Measured:{" "}
                <strong className="font-medium text-[var(--text-primary)]">
                  {savedVoice.measuredWpm !== null ? `${savedVoice.measuredWpm} WPM` : "Not assessed"}
                </strong>
              </span>
            </div>

            <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  {micState === "active" ? (
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[var(--positive)] shrink-0"
                      aria-hidden="true"
                    />
                  ) : micState === "denied" ? (
                    <AlertCircle
                      className="h-3.5 w-3.5 text-[var(--negative)] shrink-0"
                      aria-hidden="true"
                    />
                  ) : (
                    <MicOff
                      className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    data-testid="mic-status-label"
                    className={
                      micState === "active"
                        ? "text-[var(--positive)] font-medium truncate"
                        : micState === "denied"
                          ? "text-[var(--negative)] font-medium truncate"
                          : "text-[var(--text-secondary)] truncate"
                    }
                  >
                    {micStatusLabel}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleMicCheck}
                  disabled={!hasMediaDevices || micState === "connecting"}
                  className="h-7 px-2.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-raised)]/80 hover:border-[var(--border-luminous)] text-[11.5px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {micState === "active" ? "Stop mic" : "Test mic"}
                </button>
              </div>

              {micState === "active" ? (
                <div className="space-y-1">
                  <div
                    role="meter"
                    aria-label="Live microphone input level"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={liveAudioLevel}
                    className="h-2 w-full rounded-full bg-[#131d33] overflow-hidden border border-[var(--border-hairline)]"
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3b82f6] to-[#34d399] transition-[width] duration-75"
                      style={{ width: `${Math.max(4, liveAudioLevel)}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    Live input signal: {liveAudioLevel}%
                  </p>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                  <span>
                    Calibration:{" "}
                    <span className="text-[var(--text-secondary)]">
                      {savedVoice.calibrated ? "Calibrated" : "Not calibrated"}
                    </span>
                  </span>
                  <span>
                    Speech API:{" "}
                    <span className="text-[var(--text-secondary)]">
                      {speechRecognitionSupported ? "Supported" : "Unavailable"}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
            <span className="min-w-0 truncate">{footerReadinessLabel}</span>
            <div className="flex items-center gap-2 shrink-0">
              {onNavigateToCalibrate && (
                <button
                  type="button"
                  onClick={onNavigateToCalibrate}
                  className="min-h-[38px] h-9 px-3 rounded-lg btn-secondary text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sliders className="h-3.5 w-3.5" strokeWidth={1.65} aria-hidden="true" />
                  <span>Audio check</span>
                </button>
              )}
              <button
                type="button"
                onClick={onStartInterview}
                className="min-h-[38px] h-9 px-3.5 rounded-lg btn-primary text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                Open boardroom
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Secondary Asymmetric Grid: Preparation Tools (8) + Role Patterns (4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section
          aria-labelledby="heading-preparation-tools"
          className="lg:col-span-8 bento-card p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2
                id="heading-preparation-tools"
                className="text-[18px] font-semibold text-[var(--text-primary)] tracking-[-0.02em]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Preparation tools
              </h2>
              <p className="text-[13px] text-[var(--text-muted)] mt-0.5">
                Core practice, auditing, and study workflows
              </p>
            </div>
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums shrink-0">
              4 modules
            </span>
          </div>

          {/* Clean single-surface grid without nested card clutter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {workflows.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={item.action}
                  className="relative overflow-hidden p-4 rounded-xl bg-[rgba(10,16,32,0.52)] hover:bg-[rgba(17,26,46,0.74)] border border-[var(--border-hairline)] hover:border-[var(--border-luminous)]/70 hover:shadow-[0_12px_30px_rgba(37,99,235,0.12)] transition-all flex flex-col justify-between gap-3 text-left cursor-pointer group min-h-[122px]"
                >
                  <div
                    className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-[radial-gradient(60%_55%_at_0%_0%,rgba(59,130,246,0.09),transparent_70%)]"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 flex items-center justify-between w-full gap-2">
                    <span className="w-8 h-8 rounded-lg bg-[var(--bg-app)]/95 border border-[var(--border-hairline)] group-hover:border-[var(--accent)]/50 flex items-center justify-center shrink-0 transition-colors">
                      <Icon
                        className="h-4 w-4 text-[var(--accent-ink)]"
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--bg-app)]/70 border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--text-muted)] group-hover:text-[var(--accent-ink)] transition-colors">
                      {item.meta}
                    </span>
                  </div>

                  <div className="relative z-10 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14.5px] font-medium text-[var(--text-primary)] group-hover:text-white transition-colors">
                        {item.title}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent-ink)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                        strokeWidth={1.65}
                        aria-hidden="true"
                      />
                    </div>
                    <p className="text-[12.5px] text-[var(--text-secondary)] line-clamp-2 leading-[1.5]">
                      {item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Practice Role Templates (4 cols) */}
        <section
          aria-labelledby="heading-role-patterns"
          className="lg:col-span-4 bento-card p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="heading-role-patterns"
                  className="text-[18px] font-semibold text-[var(--text-primary)] tracking-[-0.02em]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Role patterns
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Practice templates by engineering bar
                </p>
              </div>
              <Briefcase className="h-4 w-4 text-[var(--text-muted)] mt-1 shrink-0" strokeWidth={1.65} aria-hidden="true" />
            </div>

            <div className="divide-y divide-[var(--border-hairline)]">
              {targetCompanies.map((company) => (
                <button
                  key={company.name}
                  type="button"
                  onClick={() =>
                    onExploreCompanies ? onExploreCompanies(company.name, company.focus) : onStartInterview()
                  }
                  aria-label={`Explore ${company.name} practice template (${company.focus})`}
                  className="w-full min-h-[44px] py-2.5 px-3 hover:bg-[rgba(17,26,46,0.68)] rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer text-left group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[var(--bg-app)] border border-[rgba(123,176,255,0.22)] group-hover:border-[var(--accent)]/70 flex items-center justify-center text-xs font-mono font-medium text-[var(--accent-ink)] shrink-0 transition-colors">
                      {company.code}
                    </span>
                    <span className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {company.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs text-[var(--text-muted)] group-hover:text-[var(--text-secondary)] truncate transition-colors">
                      {company.focus}
                    </span>
                    <ArrowRight
                      className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0"
                      strokeWidth={1.65}
                      aria-hidden="true"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => (onExploreCompanies ? onExploreCompanies() : onStartInterview())}
            className="w-full min-h-[44px] h-11 btn-secondary rounded-xl text-[13.5px] font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Browse all role templates</span>
            <ArrowRight className="h-3.5 w-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </section>
      </div>
    </div>
  );
}
