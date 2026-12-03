import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  AudioLines,
} from "lucide-react";
import type {
  SeoFormInput,
  SeoGenerationResult,
  VoiceOption,
  VoiceTranscriptMessage,
} from "../types";

interface VoiceCreatorAgentProps {
  form: SeoFormInput;
  seoResult: SeoGenerationResult | null;
  pendingPrompt: { id: number; text: string } | null;
  onSessionActiveChange: (active: boolean) => void;
}

const VOICE_OPTIONS: Array<{ id: VoiceOption; label: string }> = [
  { id: "Zephyr", label: "Zephyr · 明快清晰" },
  { id: "Kore", label: "Kore · 沉穩製作人" },
  { id: "Puck", label: "Puck · 活潑有朝氣" },
  { id: "Charon", label: "Charon · 深厚有說服力" },
];

const QUICK_COACH_PROMPTS = [
  "幫我把這支影片的前 30 秒開場 Hook 改得更有鉤子",
  "分析剛剛的標題中，哪一個最容易拉高 CTR？",
  "幫我想 3 個這批觀眾接下來一定會點的延伸選題",
];

function downsampleBuffer(
  buffer: Float32Array,
  inputRate: number,
  targetRate: number
): Float32Array {
  if (inputRate === targetRate) return buffer;
  const ratio = inputRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const index = Math.floor(pos);
    const frac = pos - index;
    const s0 = buffer[index] ?? 0;
    const s1 = buffer[Math.min(index + 1, buffer.length - 1)] ?? s0;
    result[i] = s0 + (s1 - s0) * frac;
  }
  return result;
}

function float32ToBase64Pcm16(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const length = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function VoiceCreatorAgent({
  form,
  seoResult,
  pendingPrompt,
  onSessionActiveChange,
}: VoiceCreatorAgentProps) {
  const [status, setStatus] = useState<
    "idle" | "connecting" | "connected" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState<VoiceOption>("Zephyr");
  const [messages, setMessages] = useState<VoiceTranscriptMessage[]>([]);
  const [textDraft, setTextDraft] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const isMutedRef = useRef(false);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const queuedPromptRef = useRef<string | null>(null);
  const lastHandledPromptIdRef = useRef<number>(0);

  const formRef = useRef(form);
  formRef.current = form;
  const seoResultRef = useRef(seoResult);
  seoResultRef.current = seoResult;

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    onSessionActiveChange(status === "connected" || status === "connecting");
  }, [status, onSessionActiveChange]);

  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop =
        transcriptScrollRef.current.scrollHeight;
    }
  }, [messages]);

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsSpeaking(false);
  }, []);

  const cleanupSession = useCallback(() => {
    stopAllPlayback();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    inputAnalyserRef.current = null;
    outputAnalyserRef.current = null;

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }
  }, [stopAllPlayback]);

  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, [cleanupSession]);

  // Real audio visualizer loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const barCount = 28;
    const dataArray = new Uint8Array(64);

    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      let activeAnalyser: AnalyserNode | null = null;
      let barColor = "#3F3F46";

      if (status === "connected") {
        if (isSpeaking && outputAnalyserRef.current) {
          activeAnalyser = outputAnalyserRef.current;
          barColor = "#FF0033";
        } else if (!isMutedRef.current && inputAnalyserRef.current) {
          activeAnalyser = inputAnalyserRef.current;
          barColor = "#F4F4F6";
        }
      }

      if (activeAnalyser) {
        activeAnalyser.getByteFrequencyData(dataArray);
      } else {
        dataArray.fill(0);
      }

      const gap = 4;
      const barWidth = (width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        const freqVal = activeAnalyser ? dataArray[i % 32] ?? 0 : 0;
        const normalized = freqVal / 255;
        const minH = 4;
        const barH = Math.max(minH, normalized * (height - 8));
        const x = i * (barWidth + gap);
        const y = (height - barH) / 2;

        ctx.fillStyle = barH > 6 ? barColor : "#27272F";
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [status, isSpeaking]);

  const appendTranscript = useCallback(
    (role: "user" | "assistant", chunk: string) => {
      if (!chunk) return;
      const nowStr = new Date().toLocaleTimeString("zh-TW", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });

      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.role === role && !last.isFinal) {
          return [
            ...prev.slice(0, -1),
            { ...last, text: last.text + chunk },
          ];
        }
        return [
          ...prev.map((m) => (m.isFinal ? m : { ...m, isFinal: true })),
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            role,
            text: chunk,
            isFinal: false,
            timestamp: nowStr,
          },
        ];
      });
    },
    []
  );

  const finalizeTurns = useCallback(() => {
    setMessages((prev) => prev.map((m) => (m.isFinal ? m : { ...m, isFinal: true })));
  }, []);

  const playAudioChunk = useCallback((base64Data: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const float32 = base64Pcm16ToFloat32(base64Data);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(new Float32Array(float32), 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    if (outputAnalyserRef.current) {
      source.connect(outputAnalyserRef.current);
      outputAnalyserRef.current.connect(ctx.destination);
    } else {
      source.connect(ctx.destination);
    }

    const startTime = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;
    activeSourcesRef.current.add(source);
    setIsSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsSpeaking(false);
      }
    };
  }, []);

  const startVoiceSession = useCallback(
    async (initialPrompt?: string) => {
      if (status === "connecting" || status === "connected") return;
      setErrorMsg(null);
      setStatus("connecting");
      if (initialPrompt) {
        queuedPromptRef.current = initialPrompt;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
      } catch {
        setStatus("error");
        setErrorMsg(
          "無法存取麥克風，請確認瀏覽器已允許麥克風權限後再試一次。"
        );
        return;
      }

      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = 128;
      inputAnalyserRef.current = inputAnalyser;

      const outputAnalyser = outputCtx.createAnalyser();
      outputAnalyser.fftSize = 128;
      outputAnalyserRef.current = outputAnalyser;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${protocol}//${window.location.host}/api/voice-live`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: "init",
            voiceName: selectedVoice,
            context: {
              topic: formRef.current.topic,
              audienceStyle: formRef.current.audienceStyle,
              keywords: formRef.current.keywords,
              titles: seoResultRef.current?.titles.map((t) => t.title) ?? [],
            },
          })
        );
      };

      ws.onmessage = (event) => {
        let msg: {
          type?: string;
          data?: string;
          text?: string;
          message?: string;
        };
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === "ready") {
          setStatus("connected");
          // Start capturing mic audio
          const source = inputCtx.createMediaStreamSource(stream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;

          source.connect(inputAnalyser);
          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            if (isMutedRef.current) return;
            if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
              return;
            }
            const raw = e.inputBuffer.getChannelData(0);
            const resampled = downsampleBuffer(raw, inputCtx.sampleRate, 16000);
            const base64 = float32ToBase64Pcm16(resampled);
            wsRef.current.send(JSON.stringify({ type: "audio", data: base64 }));
          };

          if (queuedPromptRef.current) {
            const promptText = queuedPromptRef.current;
            queuedPromptRef.current = null;
            appendTranscript("user", promptText);
            finalizeTurns();
            ws.send(JSON.stringify({ type: "text", text: promptText }));
          }
          return;
        }

        if (msg.type === "audio" && msg.data) {
          playAudioChunk(msg.data);
          return;
        }

        if (msg.type === "inputTranscript" && msg.text) {
          appendTranscript("user", msg.text);
          return;
        }

        if (msg.type === "outputTranscript" && msg.text) {
          appendTranscript("assistant", msg.text);
          return;
        }

        if (msg.type === "interrupted") {
          stopAllPlayback();
          finalizeTurns();
          return;
        }

        if (msg.type === "turnComplete") {
          finalizeTurns();
          return;
        }

        if (msg.type === "error") {
          setStatus("error");
          setErrorMsg(msg.message || "語音 AI 連線異常，請重試。");
          cleanupSession();
          return;
        }

        if (msg.type === "closed") {
          setStatus("idle");
          cleanupSession();
        }
      };

      ws.onerror = () => {
        setStatus("error");
        setErrorMsg("語音 WebSocket 連線失敗，請確認伺服器狀態。");
        cleanupSession();
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === "error" ? "error" : "idle"));
        cleanupSession();
      };
    },
    [
      appendTranscript,
      cleanupSession,
      finalizeTurns,
      playAudioChunk,
      selectedVoice,
      status,
      stopAllPlayback,
    ]
  );

  const stopVoiceSession = useCallback(() => {
    cleanupSession();
    finalizeTurns();
    setStatus("idle");
  }, [cleanupSession, finalizeTurns]);

  const sendTextToVoiceAgent = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (status !== "connected" || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        void startVoiceSession(trimmed);
        return;
      }

      appendTranscript("user", trimmed);
      finalizeTurns();
      wsRef.current.send(JSON.stringify({ type: "text", text: trimmed }));
    },
    [appendTranscript, finalizeTurns, startVoiceSession, status]
  );

  // Sync newly generated SEO context to active voice session
  useEffect(() => {
    if (
      status === "connected" &&
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN &&
      seoResult
    ) {
      wsRef.current.send(
        JSON.stringify({
          type: "contextUpdate",
          context: {
            topic: form.topic,
            audienceStyle: form.audienceStyle,
            keywords: form.keywords,
            titles: seoResult.titles.map((t) => t.title),
          },
        })
      );
    }
  }, [seoResult, status, form.topic, form.audienceStyle, form.keywords]);

  // Handle prompt requests triggered from results panel
  useEffect(() => {
    if (!pendingPrompt || pendingPrompt.id === lastHandledPromptIdRef.current) {
      return;
    }
    lastHandledPromptIdRef.current = pendingPrompt.id;
    sendTextToVoiceAgent(pendingPrompt.text);
  }, [pendingPrompt, sendTextToVoiceAgent]);

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!textDraft.trim()) return;
    const content = textDraft;
    setTextDraft("");
    sendTextToVoiceAgent(content);
  };

  return (
    <section
      id="voice-agent"
      className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-white/[0.07]">
        <div>
          <div className="flex items-center gap-2.5">
            <AudioLines className="w-5 h-5 text-[#FF0033]" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-white tracking-tight">
              語音 AI 創作者助手
            </h2>
          </div>
          <p className="mt-1 text-sm text-zinc-400">
            直接用麥克風口述腳本或選題想法，即時獲得頻道製作人語音建議。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="voice-select" className="text-xs text-zinc-400">
            AI 聲線
          </label>
          <select
            id="voice-select"
            value={selectedVoice}
            disabled={status === "connected" || status === "connecting"}
            onChange={(e) => setSelectedVoice(e.target.value as VoiceOption)}
            className="bg-[#0B0B0E] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#FF0033] disabled:opacity-50"
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left: Mic Controls & Live Audio Waveform */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-[#0B0B0E] border border-white/[0.07] rounded-xl p-6">
          <div>
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>即時語音頻道</span>
              <span className="inline-flex items-center gap-2 font-medium text-zinc-200">
                {status === "connected" && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {status === "idle" && "待機中"}
                  {status === "connecting" && "正在建立連線..."}
                  {status === "connected" &&
                    (isSpeaking
                      ? "AI 顧問回應中"
                      : isMuted
                      ? "麥克風已靜音"
                      : "正在聆聽口述")}
                  {status === "error" && "連線中斷"}
                </span>
              </span>
            </div>

            <div className="mt-6 bg-[#141418] border border-white/[0.06] rounded-lg px-4 py-5 flex flex-col items-center justify-center">
              <canvas
                ref={canvasRef}
                width={320}
                height={68}
                className="w-full max-w-[320px] h-[68px]"
                aria-label="即時語音波形"
              />
            </div>

            {form.topic.trim() && (
              <p className="mt-4 text-xs text-zinc-400 leading-relaxed">
                已自動帶入目前企劃主題作為對話背景，你可以直接討論這支影片的腳本開頭或標題調整。
              </p>
            )}
          </div>

          <div className="mt-6 space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex items-center gap-3">
              {status === "connected" || status === "connecting" ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsMuted((prev) => !prev)}
                    disabled={status === "connecting"}
                    className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-lg border text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isMuted
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-200"
                        : "bg-[#1B1B21] border-white/10 text-white hover:bg-[#25252D]"
                    }`}
                  >
                    {isMuted ? (
                      <>
                        <MicOff className="w-4 h-4" aria-hidden="true" />
                        <span>解除靜音</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-4 h-4" aria-hidden="true" />
                        <span>暫停收音</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={stopVoiceSession}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#FF0033] hover:bg-[#E0002D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" aria-hidden="true" />
                    <span>結束對話</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void startVoiceSession()}
                  className="w-full min-h-[46px] px-6 py-3 rounded-lg bg-[#FF0033] hover:bg-[#E0002D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>開啟麥克風開始語音對話</span>
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-white/[0.06]">
              <p className="text-xs text-zinc-500 mb-2">
                不知道怎麼開口？點擊下方情境直接發問：
              </p>
              <div className="flex flex-col gap-1.5">
                {QUICK_COACH_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendTextToVoiceAgent(q)}
                    className="text-left text-xs text-zinc-300 hover:text-white bg-[#141418] hover:bg-[#1B1B21] border border-white/[0.07] rounded-lg px-3 py-2 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Real-time Transcripts & Follow-up Input */}
        <div className="lg:col-span-7 flex flex-col bg-[#0B0B0E] border border-white/[0.07] rounded-xl overflow-hidden min-h-[380px]">
          <div className="px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-300">
              即時對話逐字紀錄
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>支援語音雙向打斷</span>
            </span>
          </div>

          <div
            ref={transcriptScrollRef}
            className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[340px]"
          >
            {messages.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4">
                <p className="text-sm font-medium text-zinc-300">
                  尚未開始語音對話
                </p>
                <p className="mt-1.5 text-xs text-zinc-500 max-w-sm leading-relaxed">
                  點擊左側「開啟麥克風開始語音對話」後，你可以直接唸出你的影片開場草稿，或詢問「這支影片該用什麼角度切入比較容易爆？」
                </p>
              </div>
            ) : (
              messages.map((item) => (
                <div
                  key={item.id}
                  className={`flex flex-col ${
                    item.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] text-zinc-500 mb-1">
                    <span>
                      {item.role === "user" ? "創作者" : "AI 頻道製作人"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{item.timestamp}</span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-lg px-4 py-2.5 text-sm leading-relaxed ${
                      item.role === "user"
                        ? "bg-[#FF0033]/15 border border-[#FF0033]/30 text-white"
                        : "bg-[#141418] border border-white/[0.08] text-zinc-100"
                    }`}
                  >
                    {item.text}
                  </div>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={handleTextSubmit}
            className="p-3.5 border-t border-white/[0.07] bg-[#141418]/60 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="也可以在這裡輸入文字追問腳本細節（Enter 送出）..."
              className="flex-1 bg-[#0B0B0E] border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF0033]"
            />
            <button
              type="submit"
              disabled={!textDraft.trim()}
              aria-label="送出文字訊息給語音助手"
              className="min-h-[38px] px-4 py-2 rounded-lg bg-[#1B1B21] hover:bg-[#272730] border border-white/10 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>送出</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
