import { GoogleGenAI, Modality } from "@google/genai";
import { apiFetch } from "./api";

export interface LiveVoiceCallbacks {
  onStatusChange: (status: "connecting" | "live" | "disconnected") => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onSpeakingChange?: (speaking: boolean) => void;
  onError: (message: string) => void;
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

function base64PCM24kToAudioBuffer(ctx: AudioContext, base64: string): AudioBuffer {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.length / 2);
  const audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
  const channelData = audioBuffer.getChannelData(0);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i++) {
    channelData[i] = view.getInt16(i * 2, true) / 32768;
  }
  return audioBuffer;
}

export class GeminiLiveVoiceController {
  private session: any = null;
  private micStream: MediaStream | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private nextPlaybackTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private stopped = false;

  async start(
    params: {
      role?: string;
      companyName?: string;
      questionText?: string;
      expectedFocus?: string;
      persona?: string;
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
    callbacks.onStatusChange("connecting");

    const tokenRes = await apiFetch("/api/interviews/live-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params)
    });

    const tokenData = await tokenRes.json().catch(() => ({}));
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
      audio: { channelCount: 1, sampleRate: 16000, echoCancellation: true, noiseSuppression: true }
    });
    if (this.stopped) {
      this.stop(callbacks);
      return;
    }

    const outputCtx = new AudioCtx({ sampleRate: 24000 });
    this.outputAudioCtx = outputCtx;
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
          callbacks.onStatusChange("live");
        },
        onmessage: (msg: any) => {
          const content = msg?.serverContent;
          if (!content) return;

          if (content.interrupted) {
            this.clearPlaybackQueue();
            callbacks.onSpeakingChange?.(false);
          }

          if (content.inputTranscription?.text) {
            callbacks.onInputTranscript(content.inputTranscription.text);
          }
          if (content.outputTranscription?.text) {
            callbacks.onOutputTranscript(content.outputTranscription.text);
          }

          const parts = content.modelTurn?.parts;
          if (Array.isArray(parts) && this.outputAudioCtx) {
            for (const part of parts) {
              if (part?.inlineData?.data) {
                callbacks.onSpeakingChange?.(true);
                this.enqueueAudioChunk(part.inlineData.data, () => {
                  if (this.activeSources.size === 0) {
                    callbacks.onSpeakingChange?.(false);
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
          callbacks.onStatusChange("disconnected");
        }
      }
    });

    const inputCtx = new AudioCtx({ sampleRate: 16000 });
    this.inputAudioCtx = inputCtx;
    const source = inputCtx.createMediaStreamSource(this.micStream);
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    this.processorNode = processor;
    processor.onaudioprocess = (event: AudioProcessingEvent) => {
      if (this.stopped || !this.session) return;
      const pcmData = event.inputBuffer.getChannelData(0);
      const base64Audio = floatTo16BitPCMBase64(pcmData);
      try {
        this.session.sendRealtimeInput({
          audio: { data: base64Audio, mimeType: "audio/pcm;rate=16000" }
        });
      } catch {
        // Ignore transient send errors during disconnect
      }
    };
    source.connect(processor);
    processor.connect(inputCtx.destination);
  }

  private enqueueAudioChunk(base64Pcm: string, onDrain: () => void) {
    if (!this.outputAudioCtx || this.stopped) return;
    const buffer = base64PCM24kToAudioBuffer(this.outputAudioCtx, base64Pcm);
    const src = this.outputAudioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.outputAudioCtx.destination);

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
    this.clearPlaybackQueue();

    try {
      this.session?.sendRealtimeInput?.({ audioStreamEnd: true });
      this.session?.close?.();
    } catch {
      // Ignore cleanup errors
    }
    this.session = null;

    if (this.processorNode) {
      try {
        this.processorNode.disconnect();
      } catch {
        // Ignore
      }
      this.processorNode = null;
    }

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

    callbacks?.onSpeakingChange?.(false);
    callbacks?.onStatusChange?.("disconnected");
  }
}
