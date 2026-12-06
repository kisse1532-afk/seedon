"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { parseApplied, readAppliedRaw, subscribeApplied, toggleAppliedInBrowser } from "@/lib/applied-local";

/**
 * 「신청했어요」 — 공식 페이지에서 신청을 마친 학생이 스스로 눌러 두는 표시.
 * 이 기기에만 저장하고 서버로 보내지 않는다 (lib/applied-local.ts 설명 참고).
 * 공고 목록에서 이 공고 옆에 「신청했어요」가 붙어서, 어디까지 했는지 기억하기 쉽다.
 */
export default function AppliedButton({ programId }: { programId: string }) {
  const raw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const mark = useMemo(() => parseApplied(raw).find((m) => m.id === programId), [raw, programId]);
  const [failed, setFailed] = useState(false);

  const onToggle = () => setFailed(!toggleAppliedInBrowser(programId));

  if (mark) {
    const d = new Date(mark.at);
    return (
      <div className="flex items-center justify-between gap-3 rounded-card border border-primary/40 bg-mint px-4 py-3.5">
        <p className="text-[13.5px] leading-relaxed text-ink">
          <b className="font-bold">신청했다고 표시해 뒀어요</b>
          <span className="block text-xs text-ink-60">
            {d.getMonth() + 1}월 {d.getDate()}일 · 이 폰에만 저장돼요
          </span>
        </p>
        <button type="button" onClick={onToggle} className="shrink-0 text-xs font-semibold text-ink-60 underline">
          표시 지우기
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-card border border-sage-border bg-white px-4 py-3.5">
      <p className="text-[13px] leading-relaxed text-ink-60">
        공식 페이지에서 신청을 마쳤다면 눌러 두세요. 공고 목록에서 한눈에 보여요.
      </p>
      <button
        type="button"
        onClick={onToggle}
        className="w-full rounded-2xl border-[1.5px] border-primary-deep bg-white px-4 py-3 text-[15px] font-bold text-primary-deep transition hover:bg-mint"
      >
        ✓ 신청했어요
      </button>
      <p className="text-[11px] text-meta">이 폰에만 저장돼요. 씨드온 서버로 보내지 않아요.</p>
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}
    </div>
  );
}
