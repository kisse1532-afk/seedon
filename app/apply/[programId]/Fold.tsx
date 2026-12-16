import type { ReactNode } from "react";

/** 「더 알아보기」의 접힌 한 줄. 상자를 새로 그리지 않고 위아래 얇은 줄로만 나눈다 (2026-12-16 안내문 정리) */
export default function Fold({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <details className="group/fold border-t border-sage-border first:border-t-0">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 text-[15px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
        <span className="shrink-0">{title}</span>
        <span className="flex min-w-0 items-center gap-2 text-[13px] font-normal text-meta">
          {aside && <span className="truncate">{aside}</span>}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 shrink-0 transition group-open/fold:rotate-180"
            aria-hidden
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className="space-y-3 pb-5 text-[15px] leading-relaxed text-body">{children}</div>
    </details>
  );
}
