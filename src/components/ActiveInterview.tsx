import React, { useEffect, useState, useRef } from "react";
import { apiFetch } from "../lib/api";
import type { GeminiLiveVoiceController } from "../lib/geminiLiveClient";
import { getPanelSpeakerForTurn, resolvePanelistVoiceSettings } from "../lib/voiceProfiles";
import { Question, SavedSTARStory } from "../types";
import { 
  FacialExpression, 
  Panelist, 
  SidebarTab 
} from "./boardroom/types";
import { HumanAvatar } from "./boardroom/HumanAvatar";
import { CandidateVideoTile } from "./boardroom/CandidateVideoTile";
import { BoardroomTopBar } from "./boardroom/BoardroomTopBar";
import { QuestionGlassCard, FollowUpProbeData } from "./boardroom/QuestionGlassCard";
import { CandidateDesk } from "./boardroom/CandidateDesk";
import { BoardroomControlDock } from "./boardroom/BoardroomControlDock";
import { BoardroomDrawer } from "./boardroom/BoardroomDrawer";
import { PresentationModal } from "./boardroom/PresentationModal";
import { ExitConfirmModal } from "./boardroom/ExitConfirmModal";
import { AudioSettingsModal } from "./boardroom/AudioSettingsModal";
import { NeuralPathwayCanvas } from "./neural/NeuralPathwayCanvas";
import { MessageSquare, Smile } from "lucide-react";

interface ActiveInterviewProps {
  questions: Question[];
  currentQuestionIndex: number;
  onNextQuestion: (answer: string, followUpMeta?: { followUpQuestion?: string; followUpGap?: string }) => void;
  onFinishInterview: (answer: string, followUpMeta?: { followUpQuestion?: string; followUpGap?: string }) => void;
  persona: string;
  companyName: string;
  roleName: string;
  interviewerCount?: number;
  resumeGaps?: string[];
  currentUser?: any;
  savedStarStories?: SavedSTARStory[];
  onExitSession?: () => void;
}

const getDynamicCoachFeedback = (
  questionText: string,
  roleName: string,
  expectedFocus?: string
) => {
  const focusTokens = (expectedFocus || "")
    .split(/[,;]+|\band\b/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const text = `${questionText || ""} ${expectedFocus || ""}`.toLowerCase();
  let concepts =
    focusTokens.length >= 2
      ? focusTokens.slice(0, 5)
      : ["STAR response structure", "Concrete metrics of impact", "Core trade-offs", "Verification"];
  let starSituation = "Outline project scope, constraints, and measurable baseline expectations.";
  let starAction = "Focus on your individual decisions, explicit trade-offs, and risk mitigation.";
  let focusHint = expectedFocus
    ? `Active rubric target for ${roleName || "this role"}: ${expectedFocus}.`
    : `Structure your explanation cleanly with concrete trade-offs and measured outcomes for ${roleName || "this role"}.`;

  if (text.includes("conflict") || text.includes("disagree") || text.includes("team") || text.includes("collaborate")) {
    if (focusTokens.length < 2) {
      concepts = ["Empathy", "Active Listening", "Evidence-Based Alignment", "Post-mortem Reflection"];
    }
    starSituation = "Describe a real cross-team disagreement and what concrete goal was at stake.";
    starAction = "Explain how you surfaced data/trade-offs constructively and aligned stakeholders.";
  } else if (text.includes("design") || text.includes("architecture") || text.includes("system") || text.includes("scale") || text.includes("latency")) {
    if (focusTokens.length < 2) {
      concepts = ["Caching / CDN", "Data Partitioning", "Backpressure & Retries", "P99 Latency Trade-offs"];
    }
    starSituation = "State target scale (QPS, data volume, SLA) and primary bottleneck constraints.";
    starAction = "Use Whiteboard in Screen Share to justify storage, caching, and failure recovery.";
  } else if (text.includes("prioritize") || text.includes("deadline") || text.includes("pressure") || text.includes("fail")) {
    if (focusTokens.length < 2) {
      concepts = ["Impact vs Effort Triage", "Scope Negotiation", "Stakeholder Comms", "Retrospective Fix"];
    }
    starSituation = "Detail the deadline pressure, resource constraint, and business risk.";
    starAction = "Show how you cut scope safely without sacrificing critical reliability.";
  } else if (focusTokens.length < 2 && /engineer|developer|architect/i.test(roleName || "")) {
    concepts = ["Architecture Clarity", "Correctness & Testing", "Performance Bounds", "Operational Safety"];
  }

  return { concepts, starSituation, starAction, focusHint };
};

export default function ActiveInterview({
  questions,
  currentQuestionIndex,
  onNextQuestion,
  onFinishInterview,
  persona,
  companyName,
  roleName,
  interviewerCount = 3,
  resumeGaps = [],
  currentUser,
  savedStarStories = [],
  onExitSession
}: ActiveInterviewProps) {
  const currentQuestion = questions[currentQuestionIndex] || {
    id: 1,
    text: "Can you introduce yourself and describe a challenging project you engineered?",
    type: "behavioral" as const,
    expectedFocus: "Communication clarity and architectural depth"
  };
  const isLastQuestion = currentQuestionIndex === questions.length - 1;

  // Answer state
  const [answerText, setAnswerText] = useState("");
  const [duration, setDuration] = useState(0);
  const [isGeneratingDraft, setIsGeneratingDraft] = useState(false);
  const [isGeneratingFollowUp, setIsGeneratingFollowUp] = useState(false);
  const [followUpProbe, setFollowUpProbe] = useState<FollowUpProbeData | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);

  // Recruiter speech state
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [visibleSubtitle, setVisibleSubtitle] = useState("");
  const [showCaptions, setShowCaptions] = useState(true);

  // Floating Emoji reactions
  const [reactions, setReactions] = useState<Array<{ id: string; emoji: string; left: number; sender: string }>>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Modals & Sidebars
  const [sidebarType, setSidebarType] = useState<SidebarTab>(null);
  const [showPresentation, setShowPresentation] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);

  // Scratchpad (scoped per signed-in user so shared browser sessions do not leak notes)
  const scratchStorageKey = `recruiter_session_scratchpad_${currentUser?.id || "anon"}`;
  const [scratchNotes, setScratchNotes] = useState(() => {
    try {
      return localStorage.getItem(scratchStorageKey) || "";
    } catch {
      return "";
    }
  });

  const handleScratchNotesChange = (val: string) => {
    setScratchNotes(val);
    try {
      localStorage.setItem(scratchStorageKey, val);
    } catch {
      // Ignore storage quota/disabled errors
    }
  };

  // Candidate Video & Audio
  const [cameraOn, setCameraOn] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [liveVoiceStatus, setLiveVoiceStatus] = useState<"idle" | "connecting" | "live" | "disconnected">("idle");
  const liveVoiceRef = useRef<GeminiLiveVoiceController | null>(null);
  const [recognition, setRecognition] = useState<any>(null);
  const recognitionRef = useRef<any>(null);
  const micOnRef = useRef(true);
  const isPausedRef = useRef(false);
  const [soundBars, setSoundBars] = useState<number[]>(Array(15).fill(8));
  const [outputAudioLevel, setOutputAudioLevel] = useState(0);

  // Voice synthesis options
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speechFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subtitleIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [voiceRate, setVoiceRate] = useState(() => {
    try {
      const saved = localStorage.getItem("voice_calibrated_rate");
      return saved ? parseFloat(saved) : 0.95;
    } catch {
      return 0.95;
    }
  });
  const [voicePitch, setVoicePitch] = useState(() => {
    try {
      const saved = localStorage.getItem("voice_calibrated_pitch");
      return saved ? parseFloat(saved) : 1.0;
    } catch {
      return 1.0;
    }
  });
  const [voiceVolume, setVoiceVolume] = useState(1.0);

  // Session timer
  useEffect(() => {
    const timer = setInterval(() => {
      if (!isPaused) {
        setDuration(prev => prev + 1);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [isPaused]);

  // Keep mic/pause refs synced and drive live voice mute/pause state without resetting sessions
  useEffect(() => {
    micOnRef.current = micOn;
    liveVoiceRef.current?.setMuted(!micOn);
    if (!micOn && isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      setIsListening(false);
    }
  }, [micOn, isListening]);

  useEffect(() => {
    isPausedRef.current = isPaused;
    liveVoiceRef.current?.setPaused(isPaused);
    if (isPaused && typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [isPaused]);

  // Real Web Audio AnalyserNode metering for Web Speech dictation (zero fake Math.random bars)
  useEffect(() => {
    if (liveVoiceStatus === "live") return;
    if (!isListening || !micOn || isPaused) {
      setSoundBars(Array(15).fill(8));
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let localStream: MediaStream | null = null;
    let localCtx: AudioContext | null = null;

    const startMicMeter = async () => {
      try {
        const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx || !navigator.mediaDevices?.getUserMedia) return;
        localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          localStream.getTracks().forEach((t) => t.stop());
          return;
        }
        const createdCtx: AudioContext = new AudioCtx();
        localCtx = createdCtx;
        if (createdCtx.state === "suspended") {
          await createdCtx.resume().catch(() => {});
        }
        const source = createdCtx.createMediaStreamSource(localStream);
        const analyser = createdCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (cancelled) return;
          analyser.getByteFrequencyData(bins);
          const nextBars: number[] = [];
          for (let i = 0; i < 15; i++) {
            const idx = Math.min(bins.length - 1, Math.floor((i / 15) * bins.length));
            nextBars.push(Math.max(8, Math.min(92, Math.round((bins[idx] / 255) * 84) + 8)));
          }
          setSoundBars(nextBars);
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } catch {
        setSoundBars(Array(15).fill(8));
      }
    };

    void startMicMeter();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
      if (localCtx) localCtx.close().catch(() => {});
    };
  }, [isListening, micOn, isPaused, liveVoiceStatus]);

  // Speech synthesis voice loader
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      const load = () => {
        const available = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith("en"));
        setVoices(available);
        voicesRef.current = available;
      };
      load();
      window.speechSynthesis.onvoiceschanged = load;
    }
  }, []);

  // Web Speech recognition (mounted once; reads micOnRef & isPausedRef cleanly)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechClass) {
        const rec = new SpeechClass();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";

        rec.onresult = (event: any) => {
          if (!micOnRef.current || isPausedRef.current) return;
          let final = "";
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              final += event.results[i][0].transcript;
            }
          }
          if (final) {
            setAnswerText(prev => (prev.trim() + " " + final).trim());
          }
        };

        rec.onerror = () => {
          setIsListening(false);
        };

        rec.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = rec;
        setRecognition(rec);
      }
    }
  }, []);

  // Panel configuration
  const panelists: Panelist[] = [
    {
      id: 0,
      name: "Sarah Jenkins",
      role: "VP of People & Culture",
      focus: "Behavioral & EQ",
      bio: "Evaluates teamwork, constructive resolution, and structured communication.",
      avatarUrl: "/assets/sarah.png",
      accentColor: "#818cf8",
      avatarVisuals: {
        skin: "#ffd8c2",
        lips: "#e07a7a",
        irisColor: "#503020",
        eyeWidth: 9.8,
        eyeHeight: 5.6,
        mouthWidth: 19.5,
        mouthHeight: 9.6
      }
    },
    {
      id: 1,
      name: "David Chen",
      role: "Principal Systems Architect",
      focus: "Technical Architecture",
      bio: "Deep-dives into database sharding, latency SLAs, caching tiers, and scalability.",
      avatarUrl: "/assets/david.png",
      accentColor: "#60a5fa",
      avatarVisuals: {
        skin: "#cc9c80",
        lips: "#bc6f62",
        irisColor: "#3e2417",
        eyeWidth: 8.8,
        eyeHeight: 4.8,
        mouthWidth: 17.5,
        mouthHeight: 8.6
      }
    },
    {
      id: 2,
      name: "Marcus Brody",
      role: "Head of Engineering",
      focus: "Executive Strategy",
      bio: "Measures project delivery under pressure, operational risk, and team leadership.",
      avatarUrl: "/assets/marcus.png",
      accentColor: "#34d399",
      avatarVisuals: {
        skin: "#d9a184",
        lips: "#be7067",
        irisColor: "#2e3747",
        eyeWidth: 9.2,
        eyeHeight: 5.2,
        mouthWidth: 18.5,
        mouthHeight: 9.2
      }
    }
  ];

  const currentPanel = interviewerCount === 1 
    ? (persona === "architect" ? [panelists[1]] : persona === "product_leader" ? [panelists[2]] : [panelists[0]])
    : panelists.slice(0, Math.max(1, Math.min(3, interviewerCount)));

  const currentSpeakerMeta = getPanelSpeakerForTurn(currentQuestionIndex, interviewerCount, persona);
  const activeSpeakerIdx = currentSpeakerMeta.id;
  const activeSpeaker = panelists.find(p => p.id === activeSpeakerIdx) || panelists[0];

  // Sync prompt transitions into active Gemini Live session & speak fallback TTS when enabled
  useEffect(() => {
    setFollowUpProbe(null);
    setDraftError(null);
    if (currentQuestion && liveVoiceRef.current && liveVoiceStatus === "live") {
      liveVoiceRef.current.updateQuestionContext({
        questionText: currentQuestion.text,
        speakerName: currentSpeakerMeta.name,
        speakerRole: currentSpeakerMeta.role,
        expectedFocus: currentQuestion.expectedFocus
      });
      simulateSubtitles(currentQuestion.text);
      return;
    }
    if (currentQuestion && voiceEnabled && !isPaused) {
      speakQuestion(currentQuestion.text, activeSpeakerIdx);
    } else if (currentQuestion) {
      simulateSubtitles(currentQuestion.text);
    }
  }, [currentQuestionIndex]);

  const clearSpeechTimers = () => {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (speechFallbackTimerRef.current) {
      clearTimeout(speechFallbackTimerRef.current);
      speechFallbackTimerRef.current = null;
    }
    if (subtitleIntervalRef.current) {
      clearInterval(subtitleIntervalRef.current);
      subtitleIntervalRef.current = null;
    }
  };

  const simulateSubtitles = (fullText: string) => {
    if (subtitleIntervalRef.current) {
      clearInterval(subtitleIntervalRef.current);
      subtitleIntervalRef.current = null;
    }
    setVisibleSubtitle("");
    let cur = 0;
    subtitleIntervalRef.current = setInterval(() => {
      cur += 4;
      if (cur >= fullText.length) {
        setVisibleSubtitle(fullText);
        if (subtitleIntervalRef.current) {
          clearInterval(subtitleIntervalRef.current);
          subtitleIntervalRef.current = null;
        }
      } else {
        setVisibleSubtitle(fullText.substring(0, cur));
      }
    }, 35);
  };

  const speakQuestion = (text: string, speakerId: 0 | 1 | 2 = activeSpeakerIdx) => {
    clearSpeechTimers();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsThinking(true);
      setIsSpeaking(false);
      setVisibleSubtitle("Formulating question...");

      speakTimerRef.current = setTimeout(() => {
        setIsThinking(false);
        const utterance = new SpeechSynthesisUtterance(text);
        const availableVoices = voicesRef.current.length > 0
          ? voicesRef.current
          : window.speechSynthesis.getVoices();
        const voiceProfile = resolvePanelistVoiceSettings<SpeechSynthesisVoice>(
          speakerId,
          availableVoices,
          voiceRate,
          voicePitch
        );
        utterance.rate = voiceProfile.rate;
        utterance.pitch = voiceProfile.pitch;
        utterance.volume = voiceVolume;
        if (voiceProfile.voice) {
          utterance.voice = voiceProfile.voice;
        }

        let started = false;
        const startTextRevealFallback = () => {
          if (started) return;
          started = true;
          setIsSpeaking(false);
          simulateSubtitles(text);
        };

        speechFallbackTimerRef.current = setTimeout(startTextRevealFallback, 650);

        utterance.onstart = () => {
          started = true;
          if (speechFallbackTimerRef.current) {
            clearTimeout(speechFallbackTimerRef.current);
            speechFallbackTimerRef.current = null;
          }
          setIsSpeaking(true);
          simulateSubtitles(text);
        };

        utterance.onend = () => {
          setIsSpeaking(false);
        };

        utterance.onerror = () => {
          started = true;
          if (speechFallbackTimerRef.current) {
            clearTimeout(speechFallbackTimerRef.current);
            speechFallbackTimerRef.current = null;
          }
          setIsSpeaking(false);
          setVisibleSubtitle(text);
        };

        window.speechSynthesis.speak(utterance);
      }, 650);
    } else {
      simulateSubtitles(text);
    }
  };

  // Cleanup audio streams & synthesis on unmount only
  useEffect(() => {
    return () => {
      clearSpeechTimers();
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
      if (liveVoiceRef.current) {
        liveVoiceRef.current.stop();
        liveVoiceRef.current = null;
      }
    };
  }, []);

  const handleToggleLiveVoice = async () => {
    if (liveVoiceStatus === "live" || liveVoiceStatus === "connecting") {
      liveVoiceRef.current?.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("disconnected");
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (isListening && recognition) {
      try { recognition.stop(); } catch {}
      setIsListening(false);
    }

    setDraftError(null);
    const { GeminiLiveVoiceController } = await import("../lib/geminiLiveClient");
    const controller = new GeminiLiveVoiceController();
    liveVoiceRef.current = controller;
    setVisibleSubtitle("");

    try {
      await controller.start(
        {
          role: roleName,
          companyName,
          questionText: currentQuestion.text,
          expectedFocus: currentQuestion.expectedFocus,
          persona,
          interviewerCount,
          speakerName: currentSpeakerMeta.name,
          speakerRole: currentSpeakerMeta.role,
          speakerFocus: currentSpeakerMeta.focus,
          voiceName: currentSpeakerMeta.liveVoiceName,
          ...(resumeGaps.length > 0 ? { resumeGaps } : {})
        },
        {
          onStatusChange: (status) => setLiveVoiceStatus(status),
          onSpeakingChange: (speaking) => {
            setIsSpeaking(speaking);
            if (speaking) {
              setVisibleSubtitle((prev) => (prev === currentQuestion.text ? "" : prev));
            }
          },
          onInputLevel: (_rms, bars) => setSoundBars(bars),
          onOutputLevel: (rms) => setOutputAudioLevel(rms),
          onInputTranscript: (chunk) => {
            if (!chunk || !chunk.trim()) return;
            setAnswerText((prev) => {
              if (!prev) return chunk.trimStart();
              const needsSpace = !/\s$/.test(prev) && !/^\s/.test(chunk) && !/^[,.;:!?']/.test(chunk);
              return `${prev}${needsSpace ? " " : ""}${chunk}`;
            });
          },
          onOutputTranscript: (chunk) => {
            if (!chunk || !chunk.trim()) return;
            setVisibleSubtitle((prev) => `${prev}${chunk}`.slice(-280).trimStart());
          },
          onError: (message) => {
            setDraftError(message);
            setLiveVoiceStatus("disconnected");
            setOutputAudioLevel(0);
          }
        }
      );
    } catch (err: any) {
      setDraftError(err?.message || "Failed to start Gemini Live audio session.");
      controller.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("disconnected");
      setOutputAudioLevel(0);
    }
  };

  // Handlers
  const handleToggleListening = () => {
    if (!micOn) {
      setMicOn(true);
    }
    if (isListening) {
      if (recognition) {
        try { recognition.stop(); } catch (e) {}
      }
      setIsListening(false);
    } else {
      if (recognition) {
        try {
          recognition.start();
          setDraftError(null);
          setIsListening(true);
        } catch {
          setIsListening(false);
          setDraftError("Microphone dictation could not start. Check browser microphone permissions or type your response.");
        }
      } else {
        setIsListening(false);
        setDraftError("Live speech recognition is unsupported in this browser. Type your response or use Chrome/Edge.");
      }
    }
  };

  const handleExitSimulation = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (isListening && recognition) {
      try { recognition.stop(); } catch (e) {}
      setIsListening(false);
    }
    if (liveVoiceRef.current) {
      liveVoiceRef.current.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("disconnected");
    }
    setShowExitModal(false);
    if (onExitSession) {
      onExitSession();
    } else {
      handleSubmitAnswer(true);
    }
  };

  const handleFinishEarly = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (isListening && recognition) {
      try { recognition.stop(); } catch (e) {}
      setIsListening(false);
    }
    if (liveVoiceRef.current) {
      liveVoiceRef.current.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("disconnected");
    }
    setShowExitModal(false);
    handleSubmitAnswer(true);
  };

  const handleGenerateDraft = async () => {
    setIsGeneratingDraft(true);
    setDraftError(null);
    try {
      const res = await apiFetch("/api/generate-draft-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: currentQuestion.text,
          expectedFocus: currentQuestion.expectedFocus,
          roleName: roleName,
          companyName: companyName,
          persona: persona
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.draftAnswer) {
          setAnswerText(data.draftAnswer);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        setDraftError(errData?.error?.message || "Draft answer service is temporarily unavailable. Please retry.");
      }
    } catch (err: any) {
      console.error("Error generating AI draft answer:", err);
      setDraftError(err?.message || "Failed to generate draft answer. Please retry.");
    } finally {
      setIsGeneratingDraft(false);
    }
  };

  const handleRequestFollowUp = async () => {
    if (answerText.trim().length < 20) {
      setDraftError("Enter at least a brief initial response (20+ chars) before requesting a follow-up probe.");
      return;
    }
    setIsGeneratingFollowUp(true);
    setDraftError(null);
    try {
      const res = await apiFetch("/api/follow-up-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: currentQuestion.text,
          answerText: answerText.trim(),
          role: roleName,
          expectedFocus: currentQuestion.expectedFocus || "",
          persona,
          ...(resumeGaps.length > 0 ? { resumeGaps } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.followUpQuestion) {
        throw new Error(data?.error?.message || "Follow-up probe service is temporarily unavailable. Please retry.");
      }
      const nextProbe: FollowUpProbeData = {
        followUpQuestion: data.followUpQuestion,
        gapIdentified: data.gapIdentified || "",
        panelistFocus: data.panelistFocus || persona
      };
      setFollowUpProbe(nextProbe);
      setAnswerText((prev) =>
        prev.includes("[Follow-up response]:") ? prev : `${prev.trimEnd()}\n\n[Follow-up response]: `
      );
      if (voiceEnabled) {
        speakQuestion(nextProbe.followUpQuestion, activeSpeakerIdx);
      } else {
        simulateSubtitles(nextProbe.followUpQuestion);
      }
    } catch (err: any) {
      setDraftError(err?.message || "Failed to generate adaptive follow-up probe.");
    } finally {
      setIsGeneratingFollowUp(false);
    }
  };

  const handleSubmitAnswer = (forceSkip = false) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (isListening && recognition) {
      try {
        recognition.stop();
      } catch {
        // Ignore already-stopped SpeechRecognition error
      }
      setIsListening(false);
    }
    if (liveVoiceRef.current) {
      liveVoiceRef.current.stop();
      liveVoiceRef.current = null;
      setLiveVoiceStatus("disconnected");
    }
    const capturedProbe = followUpProbe
      ? { followUpQuestion: followUpProbe.followUpQuestion, followUpGap: followUpProbe.gapIdentified }
      : undefined;
    setIsSpeaking(false);
    setDraftError(null);
    setFollowUpProbe(null);

    const submission = answerText.trim() || "[Candidate gave no recorded response]";
    if (!isLastQuestion) {
      setAnswerText("");
    }

    if (isLastQuestion) {
      onFinishInterview(submission, capturedProbe);
    } else {
      onNextQuestion(submission, capturedProbe);
    }
  };

  const triggerEmoji = (emoji: string) => {
    const id = Math.random().toString(36).substring(2, 9);
    const left = Math.floor(Math.random() * 60) + 20;
    setReactions(prev => [...prev, { id, emoji, left, sender: "You" }]);
    setShowEmojiPicker(false);

    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== id));
    }, 4000);

    // Recruiter sympathetic response
    if (Math.random() < 0.6) {
      setTimeout(() => {
        const rId = Math.random().toString(36).substring(2, 9);
        const rLeft = Math.floor(Math.random() * 60) + 20;
        const panelName = activeSpeaker.name;
        setReactions(prev => [...prev, { id: rId, emoji: emoji === "👍" ? "👏" : "👍", left: rLeft, sender: panelName }]);
        setTimeout(() => {
          setReactions(prev => prev.filter(r => r.id !== rId));
        }, 4000);
      }, 900);
    }
  };

  // Format timer
  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // STAR regex evaluation
  const checkSituation = /bottleneck|challenge|problem|legacy|issue|situation|scale|incident|failure|bug/i.test(answerText);
  const checkTask = /task|goal|objective|required|responsibility|target|aimed|expected/i.test(answerText);
  const checkAction = /designed|implemented|sharded|cached|refactored|built|debugged|engineered|profiled|optimized/i.test(answerText);
  const checkResult = /reduced|improved|increased|%|percent|ms|latency|saved|throughput|down|up|speedup/i.test(answerText);

  const handleToggleVoiceEnabled = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        clearSpeechTimers();
        if (typeof window !== "undefined" && window.speechSynthesis) {
          window.speechSynthesis.cancel();
        }
        setIsSpeaking(false);
        setOutputAudioLevel(0);
      }
      return next;
    });
  };

  return (
    <div 
      id="active-interview-boardroom"
      className="boardroom-stage relative min-h-screen text-[var(--text-primary)] p-3 sm:p-5 flex flex-col gap-4 max-w-7xl mx-auto"
    >
      <div className="fixed inset-0 pointer-events-none z-0">
        <NeuralPathwayCanvas
          intensity="boardroom"
          activityLevel={isSpeaking || isListening || liveVoiceStatus === "live" ? 0.65 : 0.1}
        />
      </div>

      {/* 1. TOP BAR */}
      <BoardroomTopBar 
        companyName={companyName}
        roleName={roleName}
        currentQuestionIndex={currentQuestionIndex}
        questions={questions}
        duration={duration}
        isPaused={isPaused}
        onTogglePause={() => setIsPaused(!isPaused)}
        onOpenAudioSettings={() => setShowAudioSettings(true)}
        voiceEnabled={voiceEnabled}
        onToggleVoice={handleToggleVoiceEnabled}
        onOpenExitModal={() => setShowExitModal(true)}
        formatTime={formatTime}
      />

      {/* 2. MAIN BOARDROOM STAGE + DRAWER ROW */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start relative z-10">
        
        {/* LEFT COLUMN: Panelists Video Grid + Live Subtitles + Question Card + Candidate Desk */}
        <div className={`${sidebarType ? "lg:col-span-8" : "lg:col-span-12"} space-y-4 transition-all duration-500`}>
          
          {/* Executive Panelists Stage Frame */}
          <div className="liquid-glass-medium rounded-xl p-3 sm:p-4 relative overflow-hidden flex flex-col justify-between gap-3">
            <div className="neural-pathway-accent-line" aria-hidden="true" />
            
            {/* Floating Reactions Overlay */}
            <div className="absolute inset-0 pointer-events-none z-30 overflow-hidden">
              {reactions.map((r) => (
                <div
                  key={r.id}
                  className="absolute bottom-4 animate-float-up flex flex-col items-center gap-1"
                  style={{ left: `${r.left}%` }}
                >
                  <span className="text-4xl">{r.emoji}</span>
                  <div className="px-2 py-0.5 bg-[var(--bg-sidebar)] rounded-md text-[10px] font-medium text-[var(--text-primary)] font-mono border border-[var(--border-hairline)]">
                    {r.sender}
                  </div>
                </div>
              ))}
            </div>

            {/* Panelists Video Grid Layout */}
            <div className={`grid gap-3.5 flex-1 relative z-10 ${
              currentPanel.length === 1 
                ? "grid-cols-1 max-w-md mx-auto w-full" 
                : currentPanel.length === 2 
                  ? "grid-cols-1 sm:grid-cols-2" 
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
            }`}>
              {currentPanel.map((panelist) => (
                <div key={panelist.id} className="h-64 sm:h-72 md:h-80 w-full">
                  <HumanAvatar 
                    id={panelist.id}
                    name={panelist.name}
                    role={panelist.role}
                    focus={panelist.focus}
                    isActive={activeSpeakerIdx === panelist.id}
                    isSpeaking={activeSpeakerIdx === panelist.id && isSpeaking}
                    isThinking={activeSpeakerIdx === panelist.id && isThinking}
                    accentColor={panelist.accentColor}
                    activeSpeakerIdx={activeSpeakerIdx}
                    candidateIsSpeaking={isListening || (liveVoiceStatus === "live" && micOn)}
                    interviewerCount={currentPanel.length}
                    outputAudioLevel={activeSpeakerIdx === panelist.id ? outputAudioLevel : 0}
                  />
                </div>
              ))}
            </div>

            {/* Bottom Stage Shelf: Live Subtitles + Non-overlapping Candidate Tile */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-3 pt-1 relative z-20">
              <div className="flex-1 space-y-2 min-w-0">
                {showCaptions && visibleSubtitle && (
                  <div className="bg-[var(--bg-app)] px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] flex items-start gap-2.5 animate-fade-in">
                    <MessageSquare className="w-4 h-4 text-[var(--accent-ink)] shrink-0 mt-0.5" strokeWidth={1.5} />
                    <div className="text-left flex-1 min-w-0">
                      <span className="text-xs font-mono font-medium text-[var(--accent-ink)] block mb-0.5">
                        {isSpeaking ? `${activeSpeaker.name} (Speaking)` : activeSpeaker.name}
                      </span>
                      <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                        {visibleSubtitle}
                      </p>
                    </div>
                  </div>
                )}

                {isHandRaised && (
                  <div className="bg-[var(--bg-app)] border border-[var(--warning)]/40 px-4 py-2 rounded-xl flex items-center justify-between text-[var(--warning)] text-xs animate-slide-up">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">Hand Raised: Asking panelist for clarification</span>
                    </div>
                    <button
                      onClick={() => setIsHandRaised(false)}
                      className="px-2.5 py-1 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] rounded-md text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)] cursor-pointer"
                    >
                      Lower Hand
                    </button>
                  </div>
                )}
              </div>

              <div className="w-full sm:w-48 shrink-0 self-end">
                <CandidateVideoTile 
                  cameraOn={cameraOn}
                  onToggleCamera={() => setCameraOn(!cameraOn)}
                  micOn={micOn}
                  onToggleMic={() => setMicOn(!micOn)}
                  isListening={isListening || (liveVoiceStatus === "live" && micOn)}
                  soundBars={soundBars}
                  candidateName={currentUser?.name ? `${currentUser.name} (You)` : "You (Candidate)"}
                />
              </div>
            </div>

          </div>

          {/* Question Presentation Card */}
          <QuestionGlassCard 
            question={currentQuestion}
            questionNumber={currentQuestionIndex + 1}
            totalQuestions={questions.length}
            speakerName={activeSpeaker.name}
            speakerRole={activeSpeaker.role}
            speakerImg={activeSpeaker.avatarUrl}
            onReplayAudio={() => speakQuestion(currentQuestion.text)}
            isSpeaking={isSpeaking}
            followUpProbe={followUpProbe}
            isGeneratingFollowUp={isGeneratingFollowUp}
            canRequestFollowUp={answerText.trim().length >= 20}
            onRequestFollowUp={handleRequestFollowUp}
          />

          {/* Candidate Response Workspace */}
          {draftError && (
            <div className="px-4 py-2.5 rounded-xl bg-[var(--bg-app)] border border-[var(--negative)]/40 text-[var(--negative)] text-xs font-mono">
              {draftError}
            </div>
          )}
          <CandidateDesk 
            answerText={answerText}
            onAnswerChange={(val) => {
              if (draftError) setDraftError(null);
              setAnswerText(val);
            }}
            isListening={isListening}
            onToggleListening={handleToggleListening}
            soundBars={soundBars}
            isGeneratingDraft={isGeneratingDraft}
            onGenerateDraft={handleGenerateDraft}
            onSubmitAnswer={handleSubmitAnswer}
            isLastQuestion={isLastQuestion}
            checkSituation={checkSituation}
            checkTask={checkTask}
            checkAction={checkAction}
            checkResult={checkResult}
            currentQuestionIndex={currentQuestionIndex}
            liveVoiceStatus={liveVoiceStatus}
            onToggleLiveVoice={handleToggleLiveVoice}
          />

        </div>

        {/* RIGHT COLUMN: Multi-tab Drawer */}
        {sidebarType && (
          <div className="lg:col-span-4 h-full">
            <BoardroomDrawer 
              sidebarType={sidebarType}
              onClose={() => setSidebarType(null)}
              onSelectTab={setSidebarType}
              currentQuestion={currentQuestion}
              currentQuestionIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              roleName={roleName}
              answerText={answerText}
              onAnswerChange={setAnswerText}
              isListening={isListening}
              onToggleListening={handleToggleListening}
              soundBars={soundBars}
              checkSituation={checkSituation}
              checkTask={checkTask}
              checkAction={checkAction}
              checkResult={checkResult}
              duration={duration}
              scratchNotes={scratchNotes}
              onScratchNotesChange={handleScratchNotesChange}
              currentPanel={currentPanel}
              savedStarStories={savedStarStories}
              getDynamicCoachFeedback={(q, role) =>
                getDynamicCoachFeedback(q, role, currentQuestion.expectedFocus)
              }
              formatTime={formatTime}
              onSubmitAnswer={handleSubmitAnswer}
              isLastQuestion={isLastQuestion}
              liveVoiceStatus={liveVoiceStatus}
            />
          </div>
        )}

      </main>

      {/* 3. FLOATING CONTROL DOCK + EMOJI TOOLBAR */}
      <footer className="relative z-30 pt-2 pb-1 space-y-2">
        {/* Emoji Reactions Picker Bar */}
        {showEmojiPicker && (
          <div
            className="flex items-center justify-center gap-2 liquid-glass-dock p-2 rounded-full max-w-fit mx-auto animate-slide-up"
          >
            {["👍", "👏", "💡", "🎯", "🚀", "❤️"].map((emoji) => (
              <button
                key={emoji}
                onClick={() => triggerEmoji(emoji)}
                className="text-lg p-1.5 hover:scale-110 transition-transform cursor-pointer rounded-full hover:bg-[var(--bg-raised)]"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center gap-2">
          <BoardroomControlDock 
            micOn={micOn}
            onToggleMic={() => setMicOn(!micOn)}
            cameraOn={cameraOn}
            onToggleCamera={() => setCameraOn(!cameraOn)}
            showCaptions={showCaptions}
            onToggleCaptions={() => setShowCaptions(!showCaptions)}
            handRaised={isHandRaised}
            onToggleHandRaised={() => setIsHandRaised(!isHandRaised)}
            onOpenPresentation={() => setShowPresentation(true)}
            voiceEnabled={voiceEnabled}
            onToggleVoice={handleToggleVoiceEnabled}
            onOpenAudioSettings={() => setShowAudioSettings(true)}
            activeSidebar={sidebarType}
            onSelectSidebar={setSidebarType}
            onOpenExitModal={() => setShowExitModal(true)}
          />

          {/* Quick Reaction Button */}
          <button
            id="btn-trigger-emoji-picker"
            onClick={() => setShowEmojiPicker(!showEmojiPicker)}
            className="p-2.5 liquid-glass-dock hover:bg-[var(--bg-raised)] text-[var(--accent-gold)] rounded-full transition-colors cursor-pointer"
            title="React with Emoji"
          >
            <Smile className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </footer>

      {/* 4. MODALS */}
      <PresentationModal 
        isOpen={showPresentation}
        onClose={() => setShowPresentation(false)}
        roleName={roleName}
        companyName={companyName}
        questionText={currentQuestion.text}
        questionType={currentQuestion.type}
        expectedFocus={currentQuestion.expectedFocus}
        onAttachToAnswer={(artifactText) => {
          setAnswerText((prev) => (prev.trim() ? `${prev.trimEnd()}\n\n${artifactText}` : artifactText));
        }}
      />

      <ExitConfirmModal 
        isOpen={showExitModal}
        onClose={() => setShowExitModal(false)}
        onConfirmExit={handleExitSimulation}
        onFinishEarly={handleFinishEarly}
        questionsAnswered={currentQuestionIndex}
        totalQuestions={questions.length}
      />

      <AudioSettingsModal 
        isOpen={showAudioSettings}
        onClose={() => setShowAudioSettings(false)}
        voicePitch={voicePitch}
        onVoicePitchChange={setVoicePitch}
        voiceRate={voiceRate}
        onVoiceRateChange={setVoiceRate}
        voiceVolume={voiceVolume}
        onVoiceVolumeChange={setVoiceVolume}
        voiceEnabled={voiceEnabled}
        onToggleVoice={handleToggleVoiceEnabled}
        onTestVoice={() =>
          speakQuestion(
            `Hello, this is ${activeSpeaker.name}. Voice calibration profile verified.`,
            activeSpeakerIdx
          )
        }
      />

    </div>
  );
}
