import type { FormEvent } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import type { SeoFormInput } from "../types";

const STYLE_PRESETS = [
  "新手教學 · 親切好懂",
  "幽默風趣 · 節奏明快",
  "專業分析 · 邏輯嚴謹",
  "實測開箱 · 直白犀利",
  "故事敘事 · 沉浸共鳴",
];

const SAMPLE_BRIEF: SeoFormInput = {
  topic:
    "實測只用 30 分鐘，靠免費 AI 工具完成一支 10 分鐘 YouTube 知識型長影片！從選題找痛點、寫出前 30 秒留存鉤子、生成自然旁白到自動上雙語字幕的完整流程，並公開 3 個最容易翻車的雷區。",
  audienceStyle: "新手教學 · 親切好懂",
  keywords: "YouTube AI 剪輯, 知識型 YouTuber, 提高完播率, 影片腳本教學",
};

interface SeoInputFormProps {
  form: SeoFormInput;
  onChange: (next: SeoFormInput) => void;
  onSubmit: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}

export function SeoInputForm({
  form,
  onChange,
  onSubmit,
  isLoading,
  errorMessage,
}: SeoInputFormProps) {
  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  const topicLength = Array.from(form.topic.trim()).length;

  return (
    <section
      id="generator"
      className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7"
    >
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.07]">
        <div>
          <h2 className="text-xl font-semibold text-white tracking-tight">
            影片企劃設定
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            輸入影片核心內容與風格，一次產出標題、描述欄與社群文案。
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChange(SAMPLE_BRIEF)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>載入範例</span>
        </button>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-6 space-y-6">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="video-topic"
              className="text-sm font-medium text-zinc-200"
            >
              影片主題 / 核心內容
              <span className="text-[#FF0033] ml-1" aria-hidden="true">
                *
              </span>
            </label>
            <span className="text-xs text-zinc-500 font-mono-tabular">
              {topicLength} 字
            </span>
          </div>
          <textarea
            id="video-topic"
            required
            rows={5}
            value={form.topic}
            onChange={(e) => onChange({ ...form, topic: e.target.value })}
            placeholder="例如：實測 5 款 2026 最強 AI 剪輯工具，哪一款最適合一人創作者？包含時間軸自動化、自動上字幕與成本比較..."
            className="w-full rounded-lg bg-[#0B0B0E] border border-white/10 px-4 py-3 text-sm text-white placeholder:text-zinc-500 leading-relaxed focus:outline-none focus:border-[#FF0033] focus:ring-1 focus:ring-[#FF0033] transition-colors resize-y"
          />
        </div>

        <div>
          <label
            htmlFor="audience-style"
            className="block text-sm font-medium text-zinc-200 mb-2.5"
          >
            目標受眾與語言風格
          </label>
          <div className="flex flex-wrap gap-2 mb-3">
            {STYLE_PRESETS.map((preset) => {
              const isActive = form.audienceStyle === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onChange({ ...form, audienceStyle: preset })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0033] ${
                    isActive
                      ? "bg-[#FF0033]/15 border-[#FF0033] text-white"
                      : "bg-[#0B0B0E] border-white/10 text-zinc-400 hover:text-white hover:border-white/25"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
          <input
            id="audience-style"
            type="text"
            value={form.audienceStyle}
            onChange={(e) => onChange({ ...form, audienceStyle: e.target.value })}
            placeholder="可自由修改，例如：25-35 歲接案設計師 · 犀利幽默"
            className="w-full rounded-lg bg-[#0B0B0E] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF0033] focus:ring-1 focus:ring-[#FF0033] transition-colors"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label
              htmlFor="core-keywords"
              className="text-sm font-medium text-zinc-200"
            >
              核心關鍵字
            </label>
            <span className="text-xs text-zinc-500">選填</span>
          </div>
          <input
            id="core-keywords"
            type="text"
            value={form.keywords}
            onChange={(e) => onChange({ ...form, keywords: e.target.value })}
            placeholder="以逗號分隔，例如：YouTube SEO, 爆款標題, 流量密碼"
            className="w-full rounded-lg bg-[#0B0B0E] border border-white/10 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF0033] focus:ring-1 focus:ring-[#FF0033] transition-colors"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
          >
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isLoading || !form.topic.trim()}
          className="w-full min-h-[46px] px-6 py-3 rounded-lg bg-[#FF0033] hover:bg-[#E0002D] disabled:bg-[#FF0033]/40 disabled:cursor-not-allowed text-white font-semibold text-sm tracking-wide transition-colors flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>正在生成 SEO 文案...</span>
            </>
          ) : (
            <span>生成 SEO 文案</span>
          )}
        </button>
      </form>
    </section>
  );
}
