interface TopBarProps {
  onStartVoiceClick: () => void;
  isVoiceActive: boolean;
}

export function TopBar({ onStartVoiceClick, isVoiceActive }: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0B0B0E]/90 backdrop-blur-md">
      <div className="max-w-[1380px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <a
          href="#generator"
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF0033] rounded"
        >
          <span
            className="w-6 h-4 rounded-[4px] bg-[#FF0033] inline-flex items-center justify-center"
            aria-hidden="true"
          >
            <svg width="8" height="10" viewBox="0 0 8 10" fill="none">
              <path d="M1 1.5L7 5L1 8.5V1.5Z" fill="white" />
            </svg>
          </span>
          <span className="font-display">TubeCraft Studio</span>
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-400">
          <a
            href="#generator"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            企劃輸入
          </a>
          <a
            href="#titles"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            爆款標題
          </a>
          <a
            href="#description-social"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            描述與社群
          </a>
          <a
            href="#voice-agent"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            語音助手
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onStartVoiceClick}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#FF0033] hover:bg-[#E0002D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {isVoiceActive ? "檢視語音對話" : "開啟語音助手"}
          </button>
        </div>
      </div>
    </header>
  );
}
