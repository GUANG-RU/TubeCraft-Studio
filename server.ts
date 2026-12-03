import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer, type WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type LiveServerMessage,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface SeoRequestBody {
  topic?: string;
  audienceStyle?: string;
  keywords?: string;
}

interface GeneratedSeoPayload {
  titles: Array<{
    title: string;
    strategy: string;
  }>;
  description: {
    hookLines: string;
    summary: string;
    chaptersPlaceholder: string;
    hashtags: string[];
  };
  socialPosts: {
    threads: string;
    facebook: string;
  };
}

interface VoiceContextPayload {
  topic?: string;
  audienceStyle?: string;
  keywords?: string;
  titles?: string[];
}

const ALLOWED_VOICES = new Set(["Zephyr", "Puck", "Kore", "Charon", "Fenrir"]);

function buildCreatorSystemInstruction(context?: VoiceContextPayload): string {
  const base = [
    "你是一位專精 YouTube 演算法、高點擊率 (CTR) 標題設計、前 30 秒黃金鉤子 (Hook) 與腳本節奏優化的資深頻道製作人。",
    "請全程使用自然、口語化、有溫度的繁體中文（台灣創作者習慣用語）與創作者對話。",
    "對話風格要像在錄音室或製作會議上即時討論：直接給出具體可執行的修改建議、示範開場台詞或提出 2–3 個有畫面感的選題切入點，每次回應控制在 3 到 5 句重點內，避免像唸簡報一樣冗長。",
    "如果創作者念出自己的腳本或詢問選題方向，先點出亮點，再指出最影響留存率 (Retention) 的地方並給出改寫版本。",
  ];

  if (context && context.topic?.trim()) {
    base.push("\n以下是創作者目前正在企劃的影片背景資料：");
    base.push(`- 影片主題與核心內容：${context.topic.trim()}`);
    if (context.audienceStyle?.trim()) {
      base.push(`- 目標受眾與語言風格：${context.audienceStyle.trim()}`);
    }
    if (context.keywords?.trim()) {
      base.push(`- 核心關鍵字：${context.keywords.trim()}`);
    }
    if (Array.isArray(context.titles) && context.titles.length > 0) {
      base.push(`- 目前已生成的候選標題：\n  ${context.titles.map((t, i) => `${i + 1}. ${t}`).join("\n  ")}`);
    }
  }

  return base.join("\n");
}

function isTransientUnavailableError(err: unknown): boolean {
  const rawMessage = err instanceof Error ? err.message : String(err);
  return (
    rawMessage.includes("503") ||
    rawMessage.includes("UNAVAILABLE") ||
    rawMessage.includes("high demand") ||
    rawMessage.includes("500") ||
    rawMessage.includes("INTERNAL") ||
    rawMessage.includes("ECONNRESET") ||
    rawMessage.includes("ETIMEDOUT")
  );
}

function getApiErrorDetails(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes("API_KEY_INVALID") || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("403")) {
    return {
      status: 403,
      message: "Gemini API 金鑰無效或尚未設定，請在 Settings > Secrets 面板確認 GEMINI_API_KEY。",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || rawMessage.includes("429")) {
    return {
      status: 429,
      message: "目前 API 呼叫次數達到上限，請稍後再試或於 Settings > Secrets 確認計費額度。",
    };
  }
  if (isTransientUnavailableError(err)) {
    return {
      status: 503,
      message: "AI 模型目前處於短暫尖峰負載，系統已自動重試但仍忙碌中，請稍候幾秒後再點擊一次生成。",
    };
  }
  return {
    status: 500,
    message: rawMessage || "生成過程發生未預期錯誤，請稍後再試。",
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateSeoWithRetry(
  prompt: string,
  responseSchema: Record<string, unknown>
) {
  const systemInstruction =
    "你是台灣頂尖 YouTube 頻道成長顧問與 SEO 文案專家，擅長打造高點擊率標題、高完播率敘事鉤子與符合 YouTube 搜尋演算法的繁體中文描述欄。";

  const modelsToTry: Array<{ model: string; thinkingLevel?: ThinkingLevel }> = [
    { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
    { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
    { model: "gemini-3.1-flash-lite" },
    { model: "gemini-3.1-flash-lite" },
  ];

  let lastError: unknown;
  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const candidate = modelsToTry[attempt];
    try {
      return await ai.models.generateContent({
        model: candidate.model,
        contents: prompt,
        config: {
          systemInstruction,
          ...(candidate.thinkingLevel
            ? { thinkingConfig: { thinkingLevel: candidate.thinkingLevel } }
            : {}),
          responseMimeType: "application/json",
          responseSchema,
        },
      });
    } catch (err) {
      lastError = err;
      if (!isTransientUnavailableError(err) || attempt === modelsToTry.length - 1) {
        throw err;
      }
      const delayMs = 700 * Math.pow(2, attempt);
      await sleep(delayMs);
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/seo/generate", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "尚未設定 GEMINI_API_KEY，請先於 Settings > Secrets 面板設定金鑰。",
      });
      return;
    }

    const body = (req.body ?? {}) as SeoRequestBody;
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const audienceStyle =
      typeof body.audienceStyle === "string" && body.audienceStyle.trim()
        ? body.audienceStyle.trim()
        : "新手教學 · 親切好懂";
    const keywords = typeof body.keywords === "string" ? body.keywords.trim() : "";

    if (!topic) {
      res.status(400).json({ error: "請填寫「影片主題 / 核心內容」。" });
      return;
    }

    const prompt = [
      "請根據以下 YouTube 影片企劃資訊，生成全套高轉換率的繁體中文（台灣用語）YouTube SEO 與社群推廣文案。",
      "",
      `【影片主題 / 核心內容】\n${topic}`,
      `【目標受眾與語言風格】\n${audienceStyle}`,
      keywords ? `【核心關鍵字】\n${keywords}` : "【核心關鍵字】\n（未指定，請依主題自動萃取高搜尋量長尾關鍵字）",
      "",
      "請嚴格遵守以下規格：",
      "1. titles：產出恰好 5 個高 CTR 爆款標題。每個標題都要融合「具體數字」、「強烈情緒詞或反差懸念」與「核心關鍵字」，長度控制在 22–42 字之間，並附上簡短策略標籤（例如：數字痛點型、反常識懸念型、實測比較型、新手避坑型、限時效率型）。",
      "2. description：",
      "   - hookLines：前兩行黃金吸睛文案（總計約 70–110 字），在 YouTube「顯示完整資訊」折疊前直接打出觀眾痛點與看完這支影片能獲得的具體價值，自然融入關鍵字。",
      "   - summary：1 段約 80–120 字的影片重點簡介，強化搜尋引擎語意收錄。",
      "   - chaptersPlaceholder：包含 5 到 6 個實用章節時間軸 placeholder（例如 00:00 痛點開場：... \\n01:15 ...），方便創作者直接替換時間碼。",
      "   - hashtags：產出 5 到 8 個精準的 #標籤（每個都以 # 開頭，無空白）。",
      "3. socialPosts：",
      "   - threads：適合 Threads 的短脆高互動貼文（120–180 字，第一句就有共鳴鉤子，分段清爽，文末附引導留言的問題，最後預留 `[影片連結]`）。",
      "   - facebook：適合 Facebook 粉專或社團的導流貼文（180–260 字，包含故事性開場、3 點精華條列、行動呼籲 CTA 與 `[影片連結]`）。",
    ].join("\n");

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        titles: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "高 CTR 爆款標題" },
              strategy: { type: Type.STRING, description: "標題切角策略，4到8字" },
            },
            required: ["title", "strategy"],
          },
        },
        description: {
          type: Type.OBJECT,
          properties: {
            hookLines: { type: Type.STRING, description: "前兩行黃金吸睛文案" },
            summary: { type: Type.STRING, description: "影片核心摘要與關鍵字佈局" },
            chaptersPlaceholder: { type: Type.STRING, description: "00:00 格式的章節時間軸 placeholder" },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "5到8個以 # 開頭的標籤",
            },
          },
          required: ["hookLines", "summary", "chaptersPlaceholder", "hashtags"],
        },
        socialPosts: {
          type: Type.OBJECT,
          properties: {
            threads: { type: Type.STRING, description: "Threads 社群短文" },
            facebook: { type: Type.STRING, description: "Facebook 社群宣傳貼文" },
          },
          required: ["threads", "facebook"],
        },
      },
      required: ["titles", "description", "socialPosts"],
    };

    try {
      const response = await generateSeoWithRetry(prompt, responseSchema);

      const rawText = (response.text ?? "").trim();
      if (!rawText) {
        res.status(502).json({ error: "模型未回傳內容，請再試一次。" });
        return;
      }

      const parsed = JSON.parse(rawText) as GeneratedSeoPayload;
      const normalizedTitles = (parsed.titles ?? []).slice(0, 5).map((item) => ({
        title: item.title.trim(),
        strategy: item.strategy.trim(),
        characterCount: Array.from(item.title.trim()).length,
      }));

      const normalizedTags = (parsed.description?.hashtags ?? [])
        .map((tag) => (tag.startsWith("#") ? tag.trim() : `#${tag.trim()}`))
        .filter((tag) => tag.length > 1);

      const hookLines = parsed.description?.hookLines?.trim() ?? "";
      const summary = parsed.description?.summary?.trim() ?? "";
      const chaptersPlaceholder = parsed.description?.chaptersPlaceholder?.trim() ?? "";

      const fullDescription = [
        hookLines,
        "",
        summary,
        "",
        "⏱ 影片章節時間軸",
        chaptersPlaceholder,
        "",
        "📌 延伸閱讀與合作聯繫",
        "▸ 訂閱頻道開啟小鈴鐺：[你的頻道連結]",
        "▸ 商業合作信箱：[your@email.com]",
        "",
        normalizedTags.join(" "),
      ].join("\n");

      res.json({
        titles: normalizedTitles,
        description: {
          hookLines,
          summary,
          chaptersPlaceholder,
          hashtags: normalizedTags,
          fullText: fullDescription,
        },
        socialPosts: {
          threads: parsed.socialPosts?.threads?.trim() ?? "",
          facebook: parsed.socialPosts?.facebook?.trim() ?? "",
        },
      });
    } catch (err) {
      const { status, message } = getApiErrorDetails(err);
      res.status(status).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on("connection", (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<typeof ai.live.connect>> | null = null;
    let isClientClosed = false;
    let isConnecting = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === 1) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    clientWs.on("message", async (raw) => {
      let msg: {
        type?: string;
        data?: string;
        text?: string;
        voiceName?: string;
        context?: VoiceContextPayload;
      };

      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "init") {
        if (liveSession || isConnecting) return;
        if (!process.env.GEMINI_API_KEY) {
          sendSafe({
            type: "error",
            message: "尚未設定 GEMINI_API_KEY，無法啟動語音 AI 助手。",
          });
          return;
        }

        isConnecting = true;
        const requestedVoice =
          typeof msg.voiceName === "string" && ALLOWED_VOICES.has(msg.voiceName)
            ? msg.voiceName
            : "Zephyr";

        try {
          const session = await ai.live.connect({
            model: "gemini-3.8-live",
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: requestedVoice },
                },
              },
              systemInstruction: buildCreatorSystemInstruction(msg.context),
            },
            callbacks: {
              onopen: () => {
                sendSafe({ type: "ready" });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  sendSafe({
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  sendSafe({
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }

                if (content.interrupted) {
                  sendSafe({ type: "interrupted" });
                }

                if (content.turnComplete) {
                  sendSafe({ type: "turnComplete" });
                }
              },
              onerror: (errEvent) => {
                const message =
                  errEvent instanceof Error
                    ? errEvent.message
                    : "語音連線發生異常，請重新啟動對話。";
                sendSafe({ type: "error", message });
              },
              onclose: () => {
                sendSafe({ type: "closed" });
              },
            },
          });

          if (isClientClosed) {
            session.close();
            return;
          }
          liveSession = session;
          isConnecting = false;
        } catch (err) {
          isConnecting = false;
          const { message } = getApiErrorDetails(err);
          sendSafe({ type: "error", message });
        }
        return;
      }

      if (msg.type === "audio" && typeof msg.data === "string" && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } catch {
          // Session may have just closed
        }
        return;
      }

      if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim() && liveSession) {
        try {
          liveSession.sendRealtimeInput({
            text: msg.text.trim(),
          });
        } catch {
          // Session may have just closed
        }
        return;
      }

      if (msg.type === "contextUpdate" && msg.context && liveSession) {
        const ctx = msg.context;
        const updateSummary = [
          "[創作者畫面資料已更新]",
          ctx.topic ? `主題：${ctx.topic}` : "",
          ctx.audienceStyle ? `風格：${ctx.audienceStyle}` : "",
          ctx.keywords ? `關鍵字：${ctx.keywords}` : "",
          ctx.titles?.length ? `最新標題：\n${ctx.titles.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        if (updateSummary) {
          try {
            liveSession.sendRealtimeInput({ text: updateSummary });
          } catch {
            // Ignore if closed
          }
        }
      }
    });

    clientWs.on("close", () => {
      isClientClosed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    });
  });

  server.on("upgrade", (request, socket, head) => {
    const pathname = request.url?.split("?")[0] ?? "";
    if (pathname === "/api/voice-live") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`TubeCraft Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
