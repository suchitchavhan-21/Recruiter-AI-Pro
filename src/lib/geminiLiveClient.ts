import { GoogleGenAI, Modality } from "@google/genai";
import { apiFetch } from "./api";

export interface LiveVoiceCallbacks {
  onStatusChange: (status: "connecting" | "live" | "disconnected") => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onInputLevel?: (rms: number, bars: number[]) => void;
  onOutputLevel?: (rms: number) => void;
  onError: (message: string) => void;
}

const CAPTURE_WORKLET_CODE = `
class PcmCaptureWorklet extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetSampleRate) || 16000;
    this.sourceRate = sampleRate || 48000;
    this.buffer = [];
    this.frameLimit = 1600;
  }

  downsampleAndEncode(input) {
    const ratio = this.sourceRate / this.targetRate;
    if (ratio <= 1.01) {
      return input;
    }
    const outLength = Math.floor(input.length / ratio);
    const result = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const idx = i * ratio;
      const lower = Math.floor(idx);
      const upper = Math.min(input.length - 1, lower + 1);
      const frac = idx - lower;
      result[i] = input[lower] * (1 - frac) + input[upper] * frac;
    }
    return result;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel || channel.length === 0) return true;

    const resampled = this.downsampleAndEncode(channel);
    let sumSq = 0;
    for (let i = 0; i < resampled.length; i++) {
      const s = resampled[i];
      sumSq += s * s;
      this.buffer.push(s);
    }
    const rms = Math.sqrt(sumSq / Math.max(1, resampled.length));

    if (this.buffer.length >= this.frameLimit) {
      const chunk = new Float32Array(this.buffer.splice(0, this.frameLimit));
      this.port.postMessage({ samples: chunk.buffer, rms }, [chunk.buffer]);
    }
    return true;
  }
}
registerProcessor("pcm-capture-worklet", PcmCaptureWorklet);
`;

function downsampleFloat32(input: Float32Array, sourceRate: number, targetRate = 16000): Float32Array {
  const ratio = sourceRate / targetRate;
  if (!Number.isFinite(ratio) || ratio <= 1.01) return input;
  const outLength = Math.floor(input.length / ratio);
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const idx = i * ratio;
    const lower = Math.floor(idx);
    const upper = Math.min(input.length - 1, lower + 1);
    const frac = idx - lower;
    out[i] = input[lower] * (1 - frac) + input[upper] * frac;
  }
  return out;
}

function floatTo16BitPCMBase64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64PCM24kToAudioBuffer(ctx: AudioContext, base64: string): AudioBuffer | null {
  let binary = "";
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.length / 2);
  if (sampleCount === 0) return null;
  const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
  const channelData = audioBuffer.getChannelData(0);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = view.getInt16(i * 2, true) / 32768;
  }
  return audioBuffer;
}

function sampleBarsFromAnalyser(analyser: AnalyserNode | null, barCount = 15): { rms: number; bars: number[] } {
  if (!analyser) return { rms: 0, bars: Array(barCount).fill(8) };
  const freq = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(freq);
  if (freq.length === 0) return { rms: 0, bars: Array(barCount).fill(8) };

  let sumSq = 0;
  for (let i = 0; i < freq.length; i++) {
    const v = freq[i] / 255;
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / freq.length);
  const bars: number[] = [];
  for (let i = 0; i < barCount; i++) {
    const binIdx = Math.min(freq.length - 1, Math.floor((i / barCount) * freq.length));
    bars.push(Math.max(8, Math.min(92, Math.round((freq[binIdx] / 255) * 86) + 8)));
  }
  return { rms, bars };
}

export class GeminiLiveVoiceController {
  private session: any = null;
  private micStream: MediaStream | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private muteGainNode: GainNode | null = null;
  private workletBlobUrl: string | null = null;
  private meterRafId: number | null = null;
  private nextPlaybackTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private callbacksRef: Partial<LiveVoiceCallbacks> = {};
  private stopped = false;
  private muted = false;
  private paused = false;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.micStream) {
      this.micStream.getAudioTracks().forEach((track) => {
        track.enabled = !muted && !this.paused;
      });
    }
    if (muted) {
      this.callbacksRef.onInputLevel?.(0, Array(15).fill(8));
      try {
        this.session?.sendRealtimeInput?.({ audioStreamEnd: true });
      } catch {
        // Ignore stream flush errors if socket closing
      }
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused;
    if (this.micStream) {
      this.micStream.getAudioTracks().forEach((track) => {
        track.enabled = !paused && !this.muted;
      });
    }
    if (paused) {
      this.clearPlaybackQueue();
      this.callbacksRef.onSpeakingChange?.(false);
      this.callbacksRef.onInputLevel?.(0, Array(15).fill(8));
      this.callbacksRef.onOutputLevel?.(0);
      try {
        this.session?.sendRealtimeInput?.({ audioStreamEnd: true });
      } catch {
        // Ignore stream flush errors if socket closing
      }
    }
  }

  updateQuestionContext(params: {
    questionText: string;
    speakerName?: string;
    speakerRole?: string;
    expectedFocus?: string;
  }) {
    if (this.stopped || !this.session?.sendRealtimeInput) return;
    try {
      const promptNote = [
        "Transitioned to next interview stage.",
        params.speakerName ? `Active interviewer: ${params.speakerName} (${params.speakerRole || "Interviewer"}).` : "",
        params.expectedFocus ? `Focus rubric: ${params.expectedFocus}.` : "",
        `Please briefly acknowledge and ask the candidate this next question aloud: ${params.questionText}`
      ]
        .filter(Boolean)
        .join(" ");
      this.session.sendRealtimeInput({ text: promptNote });
    } catch {
      // Ignore context update errors on closing sockets
    }
  }

  async start(
    params: {
      role?: string;
      companyName?: string;
      questionText?: string;
      expectedFocus?: string;
      persona?: string;
      interviewerCount?: number;
      speakerName?: string;
      speakerRole?: string;
      speakerFocus?: string;
      voiceName?: "Aoede" | "Charon" | "Puck";
      resumeGaps?: string[];
    },
    callbacks: LiveVoiceCallbacks
  ): Promise<void> {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone streaming is unsupported in this browser.");
    }
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error("Web Audio API is unavailable for Gemini Live streaming.");
    }

    this.stopped = false;
    this.muted = false;
    this.paused = false;
    this.callbacksRef = callbacks;
    callbacks.onStatusChange("connecting");

    const tokenRes = await apiFetch("/api/interviews/live-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params)
    });
    if (this.stopped) return;

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (this.stopped) return;
    if (!tokenRes.ok || !tokenData?.token) {
      const msg =
        tokenData?.error?.message ||
        "Gemini Live Voice is unavailable (check GEMINI_API_KEY configuration or quota).";
      throw new Error(msg);
    }

    const ai = new GoogleGenAI({
      apiKey: tokenData.token,
      httpOptions: { apiVersion: "v1alpha" }
    });

    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (this.stopped) {
      this.stop(callbacks);
      return;
    }

    // Handle physical microphone disconnect gracefully
    this.micStream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (!this.stopped) {
          callbacks.onError("Microphone was disconnected during the session.");
          this.stop(callbacks);
        }
      };
    });

    const outputCtx: AudioContext = new AudioCtx({ sampleRate: 24000 });
    this.outputAudioCtx = outputCtx;
    if (outputCtx.state === "suspended") {
      await outputCtx.resume().catch(() => {});
    }
    const outAnalyser = outputCtx.createAnalyser();
    outAnalyser.fftSize = 64;
    outAnalyser.connect(outputCtx.destination);
    this.outputAnalyser = outAnalyser;
    this.nextPlaybackTime = outputCtx.currentTime;

    this.session = await ai.live.connect({
      model: tokenData.model || "gemini-3.1-flash-live-preview",
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {}
      },
      callbacks: {
        onopen: () => {
          if (!this.stopped) {
            callbacks.onStatusChange("live");
          }
        },
        onmessage: (msg: any) => {
          const content = msg?.serverContent;
          if (!content) return;

          if (content.interrupted) {
            this.clearPlaybackQueue();
            callbacks.onSpeakingChange?.(false);
            callbacks.onOutputLevel?.(0);
          }

          if (content.inputTranscription?.text) {
            callbacks.onInputTranscript(content.inputTranscription.text);
          }
          if (content.outputTranscription?.text) {
            callbacks.onOutputTranscript(content.outputTranscription.text);
          }

          const parts = content.modelTurn?.parts;
          if (Array.isArray(parts) && this.outputAudioCtx && !this.paused) {
            for (const part of parts) {
              if (part?.inlineData?.data) {
                callbacks.onSpeakingChange?.(true);
                this.enqueueAudioChunk(part.inlineData.data, () => {
                  if (this.activeSources.size === 0) {
                    callbacks.onSpeakingChange?.(false);
                    callbacks.onOutputLevel?.(0);
                  }
                });
              }
            }
          }
        },
        onerror: (err: any) => {
          callbacks.onError(err?.message || "Gemini Live audio stream error.");
        },
        onclose: () => {
          callbacks.onSpeakingChange?.(false);
          callbacks.onOutputLevel?.(0);
          callbacks.onStatusChange("disconnected");
        }
      }
    });
    if (this.stopped) {
      this.stop(callbacks);
      return;
    }

    if (params.questionText && this.session?.sendRealtimeInput) {
      try {
        this.session.sendRealtimeInput({
          text: `Please greet the candidate briefly as ${params.speakerName || "the interviewer"} and ask the opening question aloud: ${params.questionText}`
        });
      } catch {
        // Ignore initial prompt error if closing
      }
    }

    const inputCtx: AudioContext = new AudioCtx();
    this.inputAudioCtx = inputCtx;
    if (inputCtx.state === "suspended") {
      await inputCtx.resume().catch(() => {});
    }

    const source = inputCtx.createMediaStreamSource(this.micStream);
    const inAnalyser = inputCtx.createAnalyser();
    inAnalyser.fftSize = 64;
    this.inputAnalyser = inAnalyser;

    const zeroGain = inputCtx.createGain();
    zeroGain.gain.value = 0;
    this.muteGainNode = zeroGain;

    source.connect(inAnalyser);

    const transmitPcmChunk = (pcmFloat: Float32Array) => {
      if (this.stopped || this.muted || this.paused || !this.session) return;
      const base64Audio = floatTo16BitPCMBase64(pcmFloat);
      try {
        this.session.sendRealtimeInput({
          audio: { data: base64Audio, mimeType: "audio/pcm;rate=16000" }
        });
      } catch {
        // Ignore transient send errors on closing sockets
      }
    };

    let workletReady = false;
    if (typeof AudioWorkletNode !== "undefined" && inputCtx.audioWorklet) {
      try {
        const blob = new Blob([CAPTURE_WORKLET_CODE], { type: "application/javascript" });
        this.workletBlobUrl = URL.createObjectURL(blob);
        await inputCtx.audioWorklet.addModule(this.workletBlobUrl);
        const worklet = new AudioWorkletNode(inputCtx, "pcm-capture-worklet", {
          processorOptions: { targetSampleRate: 16000 }
        });
        worklet.port.onmessage = (event) => {
          const payload = event.data;
          if (!payload?.samples) return;
          transmitPcmChunk(new Float32Array(payload.samples));
        };
        inAnalyser.connect(worklet);
        worklet.connect(zeroGain);
        zeroGain.connect(inputCtx.destination);
        this.workletNode = worklet;
        workletReady = true;
      } catch {
        workletReady = false;
        if (this.workletBlobUrl) {
          URL.revokeObjectURL(this.workletBlobUrl);
          this.workletBlobUrl = null;
        }
      }
      if (this.stopped) {
        this.stop(callbacks);
        return;
      }
    }

    if (!workletReady) {
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      this.processorNode = processor;
      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        const rawPcm = event.inputBuffer.getChannelData(0);
        const resampled = downsampleFloat32(rawPcm, inputCtx.sampleRate || 48000, 16000);
        transmitPcmChunk(resampled);
      };
      inAnalyser.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(inputCtx.destination);
    }

    const tickMeters = () => {
      if (this.stopped) return;
      if (this.muted || this.paused) {
        callbacks.onInputLevel?.(0, Array(15).fill(8));
      } else {
        const inputSample = sampleBarsFromAnalyser(this.inputAnalyser, 15);
        callbacks.onInputLevel?.(inputSample.rms, inputSample.bars);
      }

      if (this.activeSources.size > 0 && !this.paused) {
        const outputSample = sampleBarsFromAnalyser(this.outputAnalyser, 8);
        callbacks.onOutputLevel?.(outputSample.rms);
      } else {
        callbacks.onOutputLevel?.(0);
      }

      this.meterRafId = requestAnimationFrame(tickMeters);
    };
    this.meterRafId = requestAnimationFrame(tickMeters);
  }

  private enqueueAudioChunk(base64Pcm: string, onDrain: () => void) {
    if (!this.outputAudioCtx || this.stopped) return;
    if (this.outputAudioCtx.state === "suspended") {
      void this.outputAudioCtx.resume().catch(() => {});
    }
    const buffer = base64PCM24kToAudioBuffer(this.outputAudioCtx, base64Pcm);
    if (!buffer) return;
    const src = this.outputAudioCtx.createBufferSource();
    src.buffer = buffer;
    if (this.outputAnalyser) {
      src.connect(this.outputAnalyser);
    } else {
      src.connect(this.outputAudioCtx.destination);
    }

    const startAt = Math.max(this.outputAudioCtx.currentTime, this.nextPlaybackTime);
    this.nextPlaybackTime = startAt + buffer.duration;
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      onDrain();
    };
    src.start(startAt);
  }

  private clearPlaybackQueue() {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputAudioCtx) {
      this.nextPlaybackTime = this.outputAudioCtx.currentTime;
    }
  }

  stop(callbacks?: Partial<LiveVoiceCallbacks>) {
    this.stopped = true;
    if (this.meterRafId !== null) {
      cancelAnimationFrame(this.meterRafId);
      this.meterRafId = null;
    }
    this.clearPlaybackQueue();

    try {
      this.session?.sendRealtimeInput?.({ audioStreamEnd: true });
      this.session?.close?.();
    } catch {
      // Ignore cleanup errors
    }
    this.session = null;

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch {}
      this.workletNode = null;
    }

    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {}
      this.processorNode = null;
    }

    if (this.muteGainNode) {
      try {
        this.muteGainNode.disconnect();
      } catch {}
      this.muteGainNode = null;
    }

    if (this.workletBlobUrl) {
      try {
        URL.revokeObjectURL(this.workletBlobUrl);
      } catch {}
      this.workletBlobUrl = null;
    }

    this.inputAnalyser = null;
    this.outputAnalyser = null;

    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
      this.micStream = null;
    }

    if (this.inputAudioCtx) {
      this.inputAudioCtx.close().catch(() => {});
      this.inputAudioCtx = null;
    }
    if (this.outputAudioCtx) {
      this.outputAudioCtx.close().catch(() => {});
      this.outputAudioCtx = null;
    }

    callbacks?.onInputLevel?.(0, Array(15).fill(8));
    callbacks?.onOutputLevel?.(0);
    callbacks?.onSpeakingChange?.(false);
    callbacks?.onStatusChange?.("disconnected");
  }
}
