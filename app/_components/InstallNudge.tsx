import Link from "next/link";

/** 목록을 다 본 자리에서 「홈 화면에 추가」로 잇는다 (PR #111 /install) */
export default function InstallNudge() {
  return (
    <Link
      href="/install"
      className="flex items-center gap-3 rounded-card border border-primary/30 bg-mint px-4 py-3.5 transition hover:border-primary"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-primary-deep" aria-hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-[18px] w-[18px]">
          <rect x="6.5" y="2.8" width="11" height="18.4" rx="2.4" />
          <path d="M12 9v5.5M9.3 11.8h5.4" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-[13.5px] font-bold text-ink">홈 화면에 추가해 두세요</b>
        <span className="block text-xs text-ink-60">앱처럼 아이콘을 눌러 바로 열 수 있어요. 돈 안 들어요.</span>
      </span>
      <span className="text-primary-deep" aria-hidden>
        →
      </span>
    </Link>
  );
}
