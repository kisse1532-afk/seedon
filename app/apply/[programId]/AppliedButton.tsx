"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { parseApplied, readAppliedRaw, subscribeApplied, toggleAppliedInBrowser } from "@/lib/applied-local";
import { anonCountOn } from "@/lib/metrics";
import { countOnceQuietly, readAnonCountRaw, setAnonCount, subscribeAnonCount } from "@/lib/metrics-client";

/**
 * 「신청했어요」 — 공식 페이지에서 신청을 마친 학생이 스스로 눌러 두는 표시.
 * 표시는 이 기기에만 저장한다 (lib/applied-local.ts 설명 참고).
 * 공고 목록에서 이 공고 옆에 「신청했어요」가 붙어서, 어디까지 했는지 기억하기 쉽다.
 *
 * 조각 6(시범 지표): 누가 눌렀는지는 빼고 「이 공고 신청 +1」, 「이 공고 열어 봄 +1」만
 * 씨드온으로 보낸다(lib/metrics.ts). 학생이 아래 스위치로 끌 수 있다.
 * 상세 화면마다 이 버튼이 있어서, 「열어 봄」도 여기서 센다(다른 파일을 덜 건드리려고).
 */
export default function AppliedButton({ programId }: { programId: string }) {
  const raw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const mark = useMemo(() => parseApplied(raw).find((m) => m.id === programId), [raw, programId]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    countOnceQuietly("program_view", programId);
  }, [programId]);

  const onToggle = () => {
    const wasMarked = Boolean(mark);
    const ok = toggleAppliedInBrowser(programId);
    setFailed(!ok);
    if (ok && !wasMarked) countOnceQuietly("applied", programId);
  };

  if (mark) {
    const d = new Date(mark.at);
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-card border border-primary/40 bg-mint px-4 py-3.5">
          <p className="text-[13.5px] leading-relaxed text-ink">
            <b className="font-bold">신청했다고 표시해 뒀어요</b>
            <span className="block text-xs text-ink-60">
              {d.getMonth() + 1}월 {d.getDate()}일 · 표시는 이 폰에만 저장돼요
            </span>
          </p>
          <button type="button" onClick={onToggle} className="shrink-0 text-xs font-semibold text-ink-60 underline">
            표시 지우기
          </button>
        </div>
        <AnonCountSwitch />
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
      <p className="text-[11px] text-meta">표시는 이 폰에만 저장돼요.</p>
      <AnonCountSwitch />
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}
    </div>
  );
}

/** 「이름 없이 숫자만 보내기」 스위치. 끄면 이 폰에서는 아무 숫자도 안 보낸다. */
function AnonCountSwitch() {
  const raw = useSyncExternalStore(subscribeAnonCount, readAnonCountRaw, () => null);
  const on = anonCountOn(raw);
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-cream px-3 py-2.5">
      <p className="text-[11.5px] leading-relaxed text-meta">
        {on ? (
          <>
            씨드온에는 <b className="font-semibold text-ink-60">이름 없이 「신청 1건」 같은 숫자만</b> 가요. 누가 눌렀는지는
            씨드온도 몰라요.
          </>
        ) : (
          <>숫자 보내기를 껐어요. 이 폰에서는 씨드온으로 아무 숫자도 안 가요.</>
        )}
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="이름 없이 숫자만 보내기"
        onClick={() => setAnonCount(!on)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-primary-deep" : "bg-sage-border"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`}
        />
      </button>
    </div>
  );
}
