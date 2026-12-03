import { useState } from "react";
import { FileText, Hash, MonitorPlay, Share2 } from "lucide-react";
import type { SeoGenerationResult } from "../types";
import { CopyButton } from "./CopyButton";

interface SeoResultsPanelProps {
  result: SeoGenerationResult | null;
  isLoading: boolean;
  onAskVoiceAboutTitle?: (title: string) => void;
}

export function SeoResultsPanel({
  result,
  isLoading,
  onAskVoiceAboutTitle,
}: SeoResultsPanelProps) {
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState(0);
  const [socialPlatform, setSocialPlatform] = useState<"threads" | "facebook">("threads");

  if (isLoading) {
    return (
      <section className="space-y-6" aria-busy="true" aria-label="文案生成中">
        <div className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7 space-y-5">
          <div className="h-6 w-48 bg-white/[0.06] rounded animate-pulse" />
          <div className="space-y-4 pt-2">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 py-3 border-t border-white/[0.06]"
              >
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-5/6 bg-white/[0.07] rounded animate-pulse" />
                  <div className="h-3 w-1/3 bg-white/[0.04] rounded animate-pulse" />
                </div>
                <div className="h-8 w-16 bg-white/[0.06] rounded-lg animate-pulse shrink-0" />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7 space-y-4">
          <div className="h-6 w-40 bg-white/[0.06] rounded animate-pulse" />
          <div className="h-24 w-full bg-white/[0.05] rounded-lg animate-pulse" />
          <div className="h-32 w-full bg-white/[0.04] rounded-lg animate-pulse" />
        </div>
      </section>
    );
  }

  if (!result) {
    return (
      <section
        id="titles"
        className="bg-[#141418] border border-white/[0.08] rounded-xl p-8 lg:p-10 flex flex-col justify-between min-h-[520px]"
      >
        <div>
          <p className="text-xs font-medium text-zinc-400">準備就緒</p>
          <h2 className="mt-2 text-2xl font-semibold text-white tracking-tight text-balance">
            輸入影片企劃，立即產出完整 SEO 與社群導流文案
          </h2>
          <p className="mt-3 text-sm text-zinc-400 leading-relaxed max-w-xl">
            在左側填寫影片主題、設定目標受眾語氣並點擊「生成 SEO 文案」，系統將同步為你規劃點擊導向標題、搜尋友善描述欄與社群宣傳短文。
          </p>
        </div>

        <div className="mt-10 pt-8 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div>
            <p className="text-xs font-mono-tabular text-[#FF0033] font-semibold">
              01
            </p>
            <h3 className="mt-1.5 text-sm font-semibold text-white">
              5 個高 CTR 爆款標題
            </h3>
            <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
              結合數字、情緒張力與關鍵字，附字數統計與首頁截斷預覽。
            </p>
          </div>
          <div>
            <p className="text-xs font-mono-tabular text-[#FF0033] font-semibold">
              02
            </p>
            <h3 className="mt-1.5 text-sm font-semibold text-white">
              SEO 優化描述欄
            </h3>
            <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
              強化折疊前黃金兩行鉤子，自動帶入時間軸章節與相關 #Tag。
            </p>
          </div>
          <div>
            <p className="text-xs font-mono-tabular text-[#FF0033] font-semibold">
              03
            </p>
            <h3 className="mt-1.5 text-sm font-semibold text-white">
              Threads / FB 宣傳貼文
            </h3>
            <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
              依平台節奏區分短脆互動與社群長文，一鍵複製立即發佈。
            </p>
          </div>
        </div>
      </section>
    );
  }

  const allTitlesText = result.titles
    .map((item, idx) => `${idx + 1}. ${item.title}`)
    .join("\n");
  const safePreviewIdx =
    selectedPreviewIndex < result.titles.length ? selectedPreviewIndex : 0;
  const previewTitle = result.titles[safePreviewIdx]?.title ?? "";
  const activeSocialText =
    socialPlatform === "threads"
      ? result.socialPosts.threads
      : result.socialPosts.facebook;

  return (
    <div className="space-y-6">
      {/* Section 1: 5 High-CTR Titles */}
      <section
        id="titles"
        className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <MonitorPlay className="w-5 h-5 text-[#FF0033]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white tracking-tight">
              5 個高 CTR 爆款標題
            </h2>
          </div>
          <CopyButton text={allTitlesText} label="複製全部標題" />
        </div>

        <div className="divide-y divide-white/[0.07]">
          {result.titles.map((item, index) => {
            const isSelected = safePreviewIdx === index;
            return (
              <div
                key={`${index}-${item.title}`}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-3">
                    <span className="text-xs font-mono-tabular font-semibold text-[#FF0033] shrink-0">
                      0{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedPreviewIndex(index)}
                      className="text-left text-base font-semibold text-white hover:text-zinc-200 transition-colors cursor-pointer leading-snug"
                    >
                      {item.title}
                    </button>
                  </div>
                  <div className="mt-1.5 pl-7 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span>{item.strategy}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {item.characterCount} 字
                    </span>
                    {isSelected && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-zinc-200">目前預覽中</span>
                      </>
                    )}
                    {onAskVoiceAboutTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() => onAskVoiceAboutTitle(item.title)}
                          className="text-zinc-300 hover:text-white underline underline-offset-2 cursor-pointer"
                        >
                          語音討論這組標題
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <CopyButton text={item.title} label="複製" className="self-end sm:self-center" />
              </div>
            );
          })}
        </div>

        {/* YouTube Feed Preview Strip */}
        {previewTitle && (
          <div className="mt-4 pt-5 border-t border-white/[0.07]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-zinc-400">
                YouTube 首頁標題呈現預覽（點擊上方標題切換）
              </span>
              <span className="text-xs font-mono-tabular text-zinc-500">
                建議 32 字內手機版不截斷
              </span>
            </div>
            <div className="bg-[#0B0B0E] border border-white/[0.07] rounded-lg p-4 flex items-center gap-4">
              <div
                className="w-28 sm:w-36 aspect-video rounded-md bg-gradient-to-br from-[#1E1E26] to-[#111115] border border-white/10 shrink-0 flex items-center justify-center"
                aria-hidden="true"
              >
                <div className="w-8 h-5 rounded bg-[#FF0033]/90 flex items-center justify-center">
                  <svg width="8" height="10" viewBox="0 0 8 10" fill="none">
                    <path d="M1 1.5L7 5L1 8.5V1.5Z" fill="white" />
                  </svg>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-base font-semibold text-white line-clamp-2 leading-snug">
                  {previewTitle}
                </p>
                <p className="mt-1.5 text-xs text-zinc-400 line-clamp-1">
                  {result.description.hookLines}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Section 2: SEO Description */}
      <section
        id="description-social"
        className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#FF0033]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white tracking-tight">
              SEO 優化描述欄
            </h2>
          </div>
          <CopyButton
            text={result.description.fullText}
            label="一鍵複製完整描述"
          />
        </div>

        <div className="mt-5 space-y-5">
          <div className="bg-[#1B1B21]/70 rounded-lg p-4">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-zinc-300">
                前兩行黃金吸睛鉤子（顯示完整資訊折疊前）
              </span>
              <CopyButton text={result.description.hookLines} label="複製鉤子" />
            </div>
            <p className="text-sm text-white leading-relaxed whitespace-pre-line">
              {result.description.hookLines}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium text-zinc-400 mb-1.5">
              影片內容摘要
            </h3>
            <p className="text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
              {result.description.summary}
            </p>
          </div>

          <div className="pt-4 border-t border-white/[0.07]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-xs font-medium text-zinc-400">
                章節時間軸 Placeholder
              </h3>
              <CopyButton
                text={result.description.chaptersPlaceholder}
                label="複製章節"
              />
            </div>
            <pre className="text-xs sm:text-sm font-mono-tabular text-zinc-200 bg-[#0B0B0E] border border-white/[0.07] rounded-lg p-4 whitespace-pre-wrap leading-relaxed">
              {result.description.chaptersPlaceholder}
            </pre>
          </div>

          <div className="pt-4 border-t border-white/[0.07]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                <Hash className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                <span>相關標籤</span>
              </div>
              <CopyButton
                text={result.description.hashtags.join(" ")}
                label="複製全部 #Tag"
              />
            </div>
            <p className="text-sm text-zinc-200 font-medium leading-relaxed">
              {result.description.hashtags.join("  ")}
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: Social Posts (Threads / FB) */}
      <section className="bg-[#141418] border border-white/[0.08] rounded-xl p-6 lg:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5">
            <Share2 className="w-5 h-5 text-[#FF0033]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-white tracking-tight">
              社群宣傳貼文
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div
              className="inline-flex items-center p-1 bg-[#0B0B0E] border border-white/10 rounded-lg"
              role="tablist"
              aria-label="選擇社群平台"
            >
              <button
                type="button"
                role="tab"
                aria-selected={socialPlatform === "threads"}
                onClick={() => setSocialPlatform("threads")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  socialPlatform === "threads"
                    ? "bg-[#24242C] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Threads 短文
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={socialPlatform === "facebook"}
                onClick={() => setSocialPlatform("facebook")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  socialPlatform === "facebook"
                    ? "bg-[#24242C] text-white"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                Facebook 貼文
              </button>
            </div>
            <CopyButton text={activeSocialText} label="一鍵複製貼文" />
          </div>
        </div>

        <div className="mt-5">
          <div className="bg-[#0B0B0E] border border-white/[0.07] rounded-lg p-5 text-sm text-zinc-100 leading-relaxed whitespace-pre-line">
            {activeSocialText}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-xs text-zinc-500">
            <span>
              {socialPlatform === "threads"
                ? "節奏短脆、強調第一句共鳴與留言互動"
                : "完整導流敘事，適合粉專與主題社團發佈"}
            </span>
            <span className="font-mono-tabular">
              {Array.from(activeSocialText).length} 字
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
