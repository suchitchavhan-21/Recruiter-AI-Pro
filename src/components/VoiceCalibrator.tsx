import React, { useState, useEffect, useRef } from "react";
import { 
  Mic, 
  MicOff, 
  Sliders, 
  Volume2, 
  VolumeX, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Activity, 
  Volume1, 
  ShieldCheck, 
  Play, 
  Square,
  HelpCircle,
  Info,
  X
} from "lucide-react";

interface VoiceCalibratorProps {
  onCalibrationComplete?: (settings: {
    pitch: number;
    rate: number;
    noiseFloor: number;
    fidelityScore: number;
    speakingPace: string;
    gain: number;
  }) => void;
}

export default function VoiceCalibrator({ onCalibrationComplete }: VoiceCalibratorProps) {
  // Test Calibration States
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [noiseFloor, setNoiseFloor] = useState<number>(0.05); // Default noise floor threshold
  const [gainValue, setGainValue] = useState<number>(1.0); // Calibrated digital gain
  
  // Speech Recognition Calibration
  const [isSTTListening, setIsSTTListening] = useState(false);
  const [sttTranscript, setSttTranscript] = useState("");
  const [sttFidelity, setSttFidelity] = useState<number | null>(null);
  const [sttStatus, setSttStatus] = useState<"idle" | "listening" | "success" | "error">("idle");
  const [sttError, setSttError] = useState("");
  
  // Pace metrics
  const [speakingWPM, setSpeakingWPM] = useState<number | null>(null);
  const [paceLabel, setPaceLabel] = useState<"Too Slow" | "Perfect" | "Too Fast" | "">("");

  // Synthesis calibration states
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState("");
  const [synthRate, setSynthRate] = useState(0.93);
  const [synthPitch, setSynthPitch] = useState(0.98);
  const [isPlayingTestSynth, setIsPlayingTestSynth] = useState(false);

  // Calibration Wizard Steps: "hardware" | "fidelity" | "synth"
  const [activeStep, setActiveStep] = useState<"hardware" | "fidelity" | "synth">("hardware");
  const [isCalibratingNoise, setIsCalibratingNoise] = useState(false);
  const [noiseCountdown, setNoiseCountdown] = useState(3);
  const [statusToast, setStatusToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setStatusToast({ message, type });
    setTimeout(() => setStatusToast(null), 4500);
  };

  // Calibration Target sentence
  const targetSentence = "I specialize in scaling high-throughput APIs and designing distributed systems.";

  // Audio Context Ref for level meter
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const sttStartTimeRef = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioLevelRef = useRef<number>(0);
  const sttTranscriptRef = useRef<string>("");
  const noiseCountdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const noiseCollectRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const noiseStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateAudioLevel = (val: number) => {
    audioLevelRef.current = val;
    setAudioLevel(val);
  };

  const updateSttTranscript = (val: string) => {
    sttTranscriptRef.current = val;
    setSttTranscript(val);
  };

  // 1. Load Synthesis Voices on Mount
  useEffect(() => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      const loadVoices = () => {
        const available = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith("en"));
        setVoices(available);
        if (available.length > 0) {
          const defaultVoice = available.find(v => 
            v.name.includes("Natural") || 
            v.name.includes("Google US English") || 
            v.name.includes("Samantha") ||
            v.name.includes("Zira")
          );
          setSelectedVoice(defaultVoice ? defaultVoice.name : available[0].name);
        }
      };
      loadVoices();
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    // Recover stored settings if any
    const savedRate = localStorage.getItem("voice_calibrated_rate");
    const savedPitch = localStorage.getItem("voice_calibrated_pitch");
    const savedGain = localStorage.getItem("voice_calibrated_gain");
    const savedNoise = localStorage.getItem("voice_calibrated_noise");
    
    if (savedRate) setSynthRate(parseFloat(savedRate));
    if (savedPitch) setSynthPitch(parseFloat(savedPitch));
    if (savedGain) setGainValue(parseFloat(savedGain));
    if (savedNoise) setNoiseFloor(parseFloat(savedNoise));

    return () => {
      stopMicStream();
      if (noiseCountdownRef.current) clearInterval(noiseCountdownRef.current);
      if (noiseCollectRef.current) clearInterval(noiseCollectRef.current);
      if (noiseStopTimeoutRef.current) clearTimeout(noiseStopTimeoutRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (audioContextRef.current) audioContextRef.current.close().catch(() => {});
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        try { recognitionRef.current.stop(); } catch(e){}
      }
    };
  }, []);

  // 2. Microphone stream management
  const startMicStream = async () => {
    try {
      stopMicStream();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setMicStream(stream);
      
      // Initialize Web Audio API for metering
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;
        
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        dataArrayRef.current = dataArray;

        const updateMeter = () => {
          if (!analyserRef.current || !dataArrayRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArrayRef.current);
          
          // Calculate average amplitude
          let sum = 0;
          for (let i = 0; i < dataArrayRef.current.length; i++) {
            sum += dataArrayRef.current[i];
          }
          const average = sum / dataArrayRef.current.length;
          const normalized = Math.min(average / 140, 1.0); // Normalize to 0-1
          updateAudioLevel(normalized);
          
          animationFrameRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }
    } catch (err: any) {
      console.error("Mic Access Denied:", err);
      setSttStatus("error");
      setSttError("Microphone permission was denied. If you are inside an iframe preview, please click the 'Open in New Tab' icon at the top right to grant microphone permissions directly to the app browser window.");
    }
  };

  const stopMicStream = () => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const activeStream = micStreamRef.current;
    if (activeStream) {
      activeStream.getTracks().forEach(track => track.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    dataArrayRef.current = null;
    setMicStream(null);
    updateAudioLevel(0);
  };

  // 3. Ambient Noise Calibration
  const triggerNoiseCalibration = () => {
    if (!micStreamRef.current && !micStream) {
      showToast("Please initialize your microphone test stream first!", "error");
      return;
    }
    if (noiseCountdownRef.current) clearInterval(noiseCountdownRef.current);
    if (noiseCollectRef.current) clearInterval(noiseCollectRef.current);
    if (noiseStopTimeoutRef.current) clearTimeout(noiseStopTimeoutRef.current);

    setIsCalibratingNoise(true);
    let remaining = 3;
    setNoiseCountdown(remaining);
    
    const noiseLevels: number[] = [];
    
    noiseCountdownRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (noiseCountdownRef.current) {
          clearInterval(noiseCountdownRef.current);
          noiseCountdownRef.current = null;
        }
        const finalNoise = noiseLevels.length > 0 
          ? Math.max(...noiseLevels, 0.02)
          : 0.05;
        
        const recommendedGain = finalNoise > 0.15 ? 0.8 : finalNoise < 0.04 ? 1.3 : 1.0;
        setNoiseFloor(parseFloat(finalNoise.toFixed(3)));
        setGainValue(parseFloat(recommendedGain.toFixed(2)));
        
        localStorage.setItem("voice_calibrated_noise", finalNoise.toFixed(3));
        localStorage.setItem("voice_calibrated_gain", recommendedGain.toFixed(2));
        
        setIsCalibratingNoise(false);
        setNoiseCountdown(0);
      } else {
        setNoiseCountdown(remaining);
      }
    }, 1000);

    // Collect levels from ref without abusing setState updater
    noiseCollectRef.current = setInterval(() => {
      noiseLevels.push(audioLevelRef.current);
    }, 150);

    noiseStopTimeoutRef.current = setTimeout(() => {
      if (noiseCollectRef.current) {
        clearInterval(noiseCollectRef.current);
        noiseCollectRef.current = null;
      }
    }, 3000);
  };

  // 4. Speech to Text Calibration and WPM Calculator
  const handleToggleSTTTest = () => {
    if (isSTTListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsSTTListening(false);
      return;
    }

    updateSttTranscript("");
    setSttFidelity(null);
    setSpeakingWPM(null);
    setPaceLabel("");
    setSttError("");

    const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechClass) {
      setSttStatus("error");
      setSttError("Speech recognition API is not supported in this browser. Please use Chrome/Safari or open the app in a new tab.");
      return;
    }

    try {
      const rec = new SpeechClass();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = "en-US";
      recognitionRef.current = rec;

      rec.onstart = () => {
        setIsSTTListening(true);
        setSttStatus("listening");
        sttStartTimeRef.current = Date.now();
      };

      rec.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          transcript += event.results[i][0].transcript;
        }
        updateSttTranscript(transcript);
      };

      rec.onerror = (e: any) => {
        console.error("STT Calibration Error:", e);
        setSttStatus("error");
        setSttError(`Recognition error code: ${e.error || "Unknown"}. Make sure your microphone is working and not muted.`);
        setIsSTTListening(false);
      };

      rec.onend = () => {
        setIsSTTListening(false);
        setSttStatus("success");
        calculateFidelityAndPace();
      };

      rec.start();
    } catch (err: any) {
      console.error(err);
      setSttStatus("error");
      setSttError(err.message || "Failed to initialize Web Speech API");
    }
  };

  // Compare transcript and target sentence to calculate similarity without side effects inside setState updaters
  const calculateFidelityAndPace = () => {
    const currTranscript = sttTranscriptRef.current;
    if (!currTranscript) {
      setSttFidelity(0);
      return;
    }

    const tWords = targetSentence.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"").split(/\s+/);
    const cWords = currTranscript.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"").split(/\s+/);

    let matches = 0;
    tWords.forEach(w => {
      if (cWords.includes(w)) matches++;
    });

    const fidelity = Math.round((matches / tWords.length) * 100);
    setSttFidelity(fidelity);

    const durationSeconds = (Date.now() - sttStartTimeRef.current) / 1000;
    const wordCount = cWords.length;
    if (durationSeconds > 0.5) {
      const wpm = Math.round((wordCount / durationSeconds) * 60);
      setSpeakingWPM(wpm);

      if (wpm < 100) {
        setPaceLabel("Too Slow");
      } else if (wpm > 165) {
        setPaceLabel("Too Fast");
      } else {
        setPaceLabel("Perfect");
      }
    }

    localStorage.setItem("voice_calibrated_fidelity", fidelity.toString());
  };

  // 5. Speak Synthetic Test Question
  const handlePlayTestSynth = () => {
    if (isPlayingTestSynth) {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setIsPlayingTestSynth(false);
      return;
    }

    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      
      const text = "Voice calibration diagnostics successful. I will speak at this speed and tone pitch during your active simulation loop.";
      const utterance = new SpeechSynthesisUtterance(text);
      
      if (selectedVoice) {
        const targetVoice = voices.find(v => v.name === selectedVoice);
        if (targetVoice) utterance.voice = targetVoice;
      }
      
      utterance.rate = synthRate;
      utterance.pitch = synthPitch;
      
      utterance.onstart = () => setIsPlayingTestSynth(true);
      utterance.onend = () => setIsPlayingTestSynth(false);
      utterance.onerror = () => setIsPlayingTestSynth(false);
      
      window.speechSynthesis.speak(utterance);

      // Save synthesis states
      localStorage.setItem("voice_calibrated_rate", synthRate.toString());
      localStorage.setItem("voice_calibrated_pitch", synthPitch.toString());
      localStorage.setItem("recruiter_selected_voice", selectedVoice);
    }
  };

  // 6. Complete and Save full Voice Profile
  const handleSaveFullCalibration = () => {
    localStorage.setItem("voice_calibrated_active", "true");
    
    const settings = {
      pitch: synthPitch,
      rate: synthRate,
      noiseFloor: noiseFloor,
      fidelityScore: sttFidelity || 85,
      speakingPace: paceLabel || "Perfect",
      gain: gainValue
    };

    if (onCalibrationComplete) {
      onCalibrationComplete(settings);
    }

    showToast("Voice Profile fully calibrated and saved! Microphones and synthesis parameters locked in.", "success");
  };

  return (
    <div className="bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-xl overflow-hidden space-y-0 animate-fade-in max-w-3xl mx-auto">
      {/* Toast Notification Banner */}
      {statusToast && (
        <div className={`p-3.5 border-b bg-[var(--bg-app)] text-xs flex items-center justify-between gap-3 animate-fade-in ${
          statusToast.type === "success"
            ? "border-[var(--positive)]/40 text-[var(--positive)]"
            : statusToast.type === "error"
            ? "border-[var(--negative)]/40 text-[var(--negative)]"
            : "border-[var(--accent)]/40 text-[var(--accent-ink)]"
        }`}>
          <span>{statusToast.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setStatusToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer p-0.5"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}

      {/* Calibration Header */}
      <div className="p-6 border-b border-[var(--border-hairline)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="p-1.5 rounded-lg bg-[var(--bg-raised)] border border-[var(--border-hairline)] text-[var(--accent-ink)]">
              <Sliders className="h-4 w-4" strokeWidth={1.5} />
            </span>
            <h3 className="text-lg font-medium text-[var(--text-primary)] tracking-tight">
              Voice & Microphone Calibration
            </h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Tune microphone gain, ambient noise floor, speaking pace, and interviewer voice playback.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span
            className={`px-3 py-1 rounded-lg border flex items-center gap-2 ${
              micStream
                ? "bg-[var(--bg-app)] border-[var(--positive)]/40 text-[var(--positive)]"
                : "bg-[var(--bg-app)] border-[var(--border-hairline)] text-[var(--text-muted)]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                micStream ? "bg-[var(--positive)] animate-live-pulse" : "bg-[var(--text-muted)]"
              }`}
            />
            <span>{micStream ? "Hardware connected" : "Hardware offline"}</span>
          </span>
        </div>
      </div>

      {/* Step Tabs */}
      <div className="grid grid-cols-3 border-b border-[var(--border-hairline)] bg-[var(--bg-app)] text-[11px] sm:text-xs font-mono text-center">
        <button
          onClick={() => { setActiveStep("hardware"); startMicStream(); }}
          className={`py-3 px-1.5 sm:px-3 transition-colors cursor-pointer border-r border-[var(--border-hairline)] font-medium flex items-center justify-center gap-1.5 sm:gap-2 ${
            activeStep === "hardware"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] border-b-2 border-b-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Activity className="h-3.5 w-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
          <span className="truncate">1. Hardware Setup</span>
        </button>

        <button
          onClick={() => { setActiveStep("fidelity"); startMicStream(); }}
          className={`py-3 px-1.5 sm:px-3 transition-colors cursor-pointer border-r border-[var(--border-hairline)] font-medium flex items-center justify-center gap-1.5 sm:gap-2 ${
            activeStep === "fidelity"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] border-b-2 border-b-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Mic className="h-3.5 w-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
          <span className="truncate">2. Speech Metrics</span>
        </button>

        <button
          onClick={() => setActiveStep("synth")}
          className={`py-3 px-1.5 sm:px-3 transition-colors cursor-pointer font-medium flex items-center justify-center gap-1.5 sm:gap-2 ${
            activeStep === "synth"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] border-b-2 border-b-[var(--accent)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          <Volume2 className="h-3.5 w-3.5 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
          <span className="truncate">3. Synthesis Tuner</span>
        </button>
      </div>

      {/* Main Calibration Workshop Content */}
      <div className="p-6 space-y-6">
        {sttStatus === "error" && (
          <div className="p-4 bg-[var(--bg-app)] border border-[var(--warning)]/40 text-[var(--text-primary)] rounded-xl space-y-2 text-xs leading-relaxed">
            <div className="flex gap-2 items-center text-[var(--warning)] font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>Browser permissions notice</span>
            </div>
            <p className="text-[var(--text-secondary)]">
              Microphone capture was blocked or browser support is unavailable. Allow microphone access for this site in your browser settings and retry.
            </p>
          </div>
        )}

        {/* STEP 1: HARDWARE SETUP */}
        {activeStep === "hardware" && (
          <div className="space-y-5 animate-fade-in">
            <div className="space-y-1">
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Hardware Capture & Noise Gate</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Check microphone input levels and sample room noise during silence to calibrate your gate threshold.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[var(--text-muted)]">Live capture meter</span>
                  {micStream ? (
                    <button
                      onClick={stopMicStream}
                      className="h-7 px-2.5 bg-[var(--bg-card)] hover:bg-[var(--bg-raised)] text-[var(--negative)] border border-[var(--negative)]/40 rounded-md text-xs font-mono cursor-pointer transition-colors"
                    >
                      Disconnect
                    </button>
                  ) : (
                    <button
                      onClick={startMicStream}
                      className="h-7 px-2.5 btn-primary rounded-md text-xs font-mono font-medium cursor-pointer"
                    >
                      Connect Mic
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="h-3 bg-[var(--bg-card)] rounded-full overflow-hidden border border-[var(--border-hairline)] relative">
                    <div
                      className="h-full bg-[var(--accent)]"
                      style={{ width: `${audioLevel * 100}%`, transition: "width 75ms linear" }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[var(--negative)]"
                      style={{ left: `${noiseFloor * 100}%` }}
                      title={`Noise Floor Threshold: ${noiseFloor}`}
                    />
                  </div>

                  <div className="flex justify-between text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    <span>Silent</span>
                    <span className="text-[var(--negative)]">Noise gate ({noiseFloor})</span>
                    <span>Peak</span>
                  </div>
                </div>

                <div className="text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
                  <p>• Normal speaking volume should sit comfortably past the red gate marker.</p>
                  <p>• Keep microphone 15–25 cm away for consistent input clarity.</p>
                </div>
              </div>

              <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-4 flex flex-col justify-between">
                <div className="space-y-1">
                  <span className="text-xs font-mono text-[var(--text-muted)] block">Background gate calibration</span>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    Start calibration and stay silent for 3 seconds to sample ambient room noise and calculate recommended gain.
                  </p>
                </div>

                <div className="space-y-3 pt-2">
                  {isCalibratingNoise ? (
                    <div className="p-3 bg-[var(--bg-card)] border border-[var(--accent)]/40 rounded-lg text-center space-y-2">
                      <div className="w-4 h-4 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin mx-auto" />
                      <span className="text-xs font-mono text-[var(--text-primary)] block tabular-nums">
                        Sampling silence · {noiseCountdown}s remaining
                      </span>
                    </div>
                  ) : (
                    <button
                      onClick={triggerNoiseCalibration}
                      className="w-full h-9 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} />
                      <span>Calibrate Gate Floor</span>
                    </button>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-center text-xs font-mono">
                    <div className="p-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg">
                      <span className="text-[var(--text-muted)] block">Gate threshold</span>
                      <span className="text-[var(--text-primary)] font-medium text-sm block mt-1 tabular-nums">
                        {noiseFloor}
                      </span>
                    </div>
                    <div className="p-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] rounded-lg">
                      <span className="text-[var(--text-muted)] block">Signal gain</span>
                      <span className="text-[var(--positive)] font-medium text-sm block mt-1 tabular-nums">
                        +{gainValue}x
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: SPEECH METRICS */}
        {activeStep === "fidelity" && (
          <div className="space-y-5 animate-fade-in">
            <div className="space-y-1">
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Transcription Accuracy & Speaking Pace</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Read the calibration sentence aloud to measure speech-to-text accuracy and words per minute.
              </p>
            </div>

            <div className="p-5 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-mono text-[var(--text-muted)]">Read aloud</label>
                <span className="text-xs text-[var(--accent-ink)] font-mono">Calibration prompt</span>
              </div>
              <p className="text-sm font-medium text-[var(--text-primary)] select-none pl-3 border-l-2 border-[var(--accent)] leading-relaxed">
                "{targetSentence}"
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-1">
              <div className="md:col-span-4 flex flex-col justify-between gap-4">
                <button
                  onClick={handleToggleSTTTest}
                  className={`w-full py-4 rounded-xl text-xs font-medium transition-colors cursor-pointer border flex flex-col items-center justify-center gap-2 ${
                    isSTTListening
                      ? "bg-[var(--bg-app)] border-[var(--negative)] text-[var(--negative)]"
                      : "btn-primary"
                  }`}
                >
                  {isSTTListening ? <Square className="h-5 w-5" strokeWidth={1.5} /> : <Mic className="h-5 w-5" strokeWidth={1.5} />}
                  <span>{isSTTListening ? "Stop & Evaluate" : "Record Sample"}</span>
                </button>

                <div className="space-y-2.5 font-mono text-xs">
                  <div className="flex items-center justify-between p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg">
                    <span className="text-[var(--text-muted)]">STT accuracy</span>
                    <span
                      className={`font-medium text-sm tabular-nums ${
                        sttFidelity === null
                          ? "text-[var(--text-muted)]"
                          : sttFidelity >= 85
                          ? "text-[var(--positive)]"
                          : sttFidelity >= 60
                          ? "text-[var(--accent-ink)]"
                          : "text-[var(--negative)]"
                      }`}
                    >
                      {sttFidelity === null ? "Waiting" : `${sttFidelity}%`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-lg">
                    <span className="text-[var(--text-muted)]">Speaking tempo</span>
                    <span
                      className={`font-medium text-sm tabular-nums ${
                        speakingWPM === null ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {speakingWPM === null ? "Waiting" : `${speakingWPM} WPM`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="md:col-span-8 bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 flex flex-col justify-between min-h-[180px]">
                <div>
                  <span className="text-xs font-mono text-[var(--text-muted)] block border-b border-[var(--border-hairline)] pb-2 mb-3">
                    Live transcript result
                  </span>
                  {sttTranscript ? (
                    <p className="text-sm text-[var(--text-primary)] leading-relaxed line-clamp-4">
                      "{sttTranscript}"
                    </p>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)] font-mono">
                      {isSTTListening
                        ? "Listening. Speak the calibration prompt clearly."
                        : "Press Record Sample and read the prompt above to test transcription."}
                    </p>
                  )}
                </div>

                {paceLabel && (
                  <div
                    className={`p-3 rounded-lg border text-xs font-mono leading-relaxed flex items-center gap-2 mt-3 bg-[var(--bg-card)] ${
                      paceLabel === "Perfect"
                        ? "border-[var(--positive)]/40 text-[var(--positive)]"
                        : "border-[var(--warning)]/40 text-[var(--warning)]"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span className="tabular-nums">
                      Pace: {speakingWPM} words/min ({paceLabel}). Target cadence is 110–150 WPM.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: SYNTHESIS TUNER */}
        {activeStep === "synth" && (
          <div className="space-y-5 animate-fade-in">
            <div className="space-y-1">
              <h4 className="text-sm font-medium text-[var(--text-primary)]">Voice Playback Calibration</h4>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Select your preferred local text-to-speech voice and adjust speaking rate and pitch for interview prompts.
              </p>
            </div>

            <div className="bg-[var(--bg-app)] border border-[var(--border-hairline)] rounded-xl p-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label htmlFor="voice-model" className="block text-xs text-[var(--text-muted)] font-mono">
                    System voice model
                  </label>
                  <select
                    id="voice-model"
                    value={selectedVoice}
                    onChange={(e) => setSelectedVoice(e.target.value)}
                    className="w-full surface-input rounded-lg px-3 h-9 text-xs cursor-pointer"
                  >
                    {voices.length > 0 ? (
                      voices.map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))
                    ) : (
                      <option value="">Standard Browser Voice (Fallback)</option>
                    )}
                  </select>
                </div>

                <div className="flex items-center gap-3 bg-[var(--bg-card)] border border-[var(--border-hairline)] p-3.5 rounded-lg text-xs text-[var(--text-secondary)] leading-relaxed">
                  <Info className="h-4 w-4 text-[var(--accent-ink)] shrink-0" strokeWidth={1.5} />
                  <p>
                    Rate and pitch settings configured here apply across all interviewer panelists during mock sessions.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-[var(--border-hairline)]">
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-[var(--text-secondary)]">Synthesis rate</span>
                    <span className="text-[var(--accent-ink)] font-medium tabular-nums">{synthRate}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.3"
                    step="0.05"
                    value={synthRate}
                    onChange={(e) => setSynthRate(parseFloat(e.target.value))}
                    className="w-full accent-[var(--accent)] bg-[var(--bg-card)] h-1.5 rounded-lg cursor-pointer"
                  />
                  <span className="text-xs text-[var(--text-muted)] font-mono block">
                    Deliberate (0.7x) to fast (1.3x)
                  </span>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs font-mono">
                    <span className="text-[var(--text-secondary)]">Speaker pitch</span>
                    <span className="text-[var(--accent-ink)] font-medium tabular-nums">{synthPitch}</span>
                  </div>
                  <input
                    type="range"
                    min="0.8"
                    max="1.2"
                    step="0.05"
                    value={synthPitch}
                    onChange={(e) => setSynthPitch(parseFloat(e.target.value))}
                    className="w-full accent-[var(--accent)] bg-[var(--bg-card)] h-1.5 rounded-lg cursor-pointer"
                  />
                  <span className="text-xs text-[var(--text-muted)] font-mono block">
                    Lower (0.8) to higher (1.2)
                  </span>
                </div>
              </div>

              <button
                onClick={handlePlayTestSynth}
                className="w-full h-9 btn-secondary rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-2"
              >
                {isPlayingTestSynth ? (
                  <Square className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                ) : (
                  <Play className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                )}
                <span>{isPlayingTestSynth ? "Stop Voice Playback" : "Play Diagnostic Sample"}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Save Settings Footer */}
      <div className="p-5 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex gap-2 items-center text-xs text-[var(--text-muted)] font-mono">
          <ShieldCheck className="h-4 w-4 text-[var(--accent-ink)]" strokeWidth={1.5} />
          <span>Calibration profile stored locally</span>
        </div>

        <button
          onClick={handleSaveFullCalibration}
          className="w-full sm:w-auto h-9 px-5 btn-primary rounded-lg text-xs font-medium cursor-pointer flex items-center justify-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
          <span>Save Voice Profile Settings</span>
        </button>
      </div>
    </div>
  );
}
