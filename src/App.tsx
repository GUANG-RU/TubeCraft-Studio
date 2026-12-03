import { useCallback, useState } from "react";
import { TopBar } from "./components/TopBar";
import { SeoInputForm } from "./components/SeoInputForm";
import { SeoResultsPanel } from "./components/SeoResultsPanel";
import { VoiceCreatorAgent } from "./components/VoiceCreatorAgent";
import type { SeoFormInput, SeoGenerationResult } from "./types";

export default function App() {
  const [form, setForm] = useState<SeoFormInput>({
    topic: "",
    audienceStyle: "新手教學 · 親切好懂",
    keywords: "",
  });

  const [seoResult, setSeoResult] = useState<SeoGenerationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [pendingVoicePrompt, setPendingVoicePrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const handleGenerate = async () => {
    if (!form.topic.trim()) {
      setErrorMessage("請先輸入「影片主題 / 核心內容」。");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/seo/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = (await response.json()) as SeoGenerationResult & {
        error?: string;
      };

      if (!response.ok) {
        setErrorMessage(data.error || "生成失敗，請稍後再試。");
        return;
      }

      setSeoResult(data);
    } catch {
      setErrorMessage("無法連線至伺服器，請確認網路或重新整理後再試。");
    } finally {
      setIsLoading(false);
    }
  };

  const scrollToVoiceAgent = useCallback(() => {
    const el = document.getElementById("voice-agent");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const handleAskVoiceAboutTitle = useCallback(
    (title: string) => {
      setPendingVoicePrompt({
        id: Date.now(),
        text: `請針對這個候選標題「${title}」幫我分析點擊率潛力，並建議搭配的影片前 15 秒開場白。`,
      });
      scrollToVoiceAgent();
    },
    [scrollToVoiceAgent]
  );

  return (
    <div className="min-h-screen bg-[#0B0B0E] text-[#F4F4F6] flex flex-col">
      <TopBar
        onStartVoiceClick={scrollToVoiceAgent}
        isVoiceActive={isVoiceActive}
      />

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-10">
        {/* Studio Hero Header */}
        <section className="max-w-3xl">
          <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance leading-[1.2]">
            YouTube SEO 與爆款文案一鍵生成器
          </h1>
          <p className="mt-3 text-base text-zinc-400 leading-relaxed">
            從企劃關鍵字到高點擊標題、折疊前吸睛描述與社群宣傳短文一次產出，並搭配即時語音 AI 製作人隨時打磨腳本與選題。
          </p>
        </section>

        {/* Primary 2-Column Creator Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-24">
            <SeoInputForm
              form={form}
              onChange={setForm}
              onSubmit={() => void handleGenerate()}
              isLoading={isLoading}
              errorMessage={errorMessage}
            />
          </div>

          <div className="lg:col-span-7">
            <SeoResultsPanel
              result={seoResult}
              isLoading={isLoading}
              onAskVoiceAboutTitle={handleAskVoiceAboutTitle}
            />
          </div>
        </div>

        {/* Voice AI Creator Assistant */}
        <VoiceCreatorAgent
          form={form}
          seoResult={seoResult}
          pendingPrompt={pendingVoicePrompt}
          onSessionActiveChange={setIsVoiceActive}
        />
      </main>

      <footer className="border-t border-white/[0.07] mt-8">
        <div className="max-w-[1380px] mx-auto px-6 lg:px-10 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
          <span>TubeCraft Studio</span>
          <span>專為 YouTube 創作者打造的 SEO 與語音腳本工作台</span>
        </div>
      </footer>
    </div>
  );
}
