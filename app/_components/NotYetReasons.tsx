"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { NOT_YET_LABEL, NOT_YET_NEXT, NOT_YET_REASONS, type NotYetReason } from "@/lib/pilot/rules";
import { countOutcomeQuietly } from "@/lib/pilot/client";
import { parseTracker, readTrackerRaw, setNotYet, subscribeTracker, updateTrackerInBrowser } from "@/lib/tracker-local";

/** 「아직 못 했어요」 → 이유 하나 고르기 → 바로 해볼 수 있는 한 가지. 이유는 이 폰에 저장하고, 로그인했으면 익명 합계만 +1. */
export default function NotYetReasons({ programId }: { programId: string }) {
  const raw = useSyncExternalStore(subscribeTracker, readTrackerRaw, () => null);
  const picked = useMemo(() => parseTracker(raw)[programId]?.notYet, [raw, programId]);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  const pick = (r: NotYetReason) => {
    const next = r === picked ? null : r;
    setFailed(!updateTrackerInBrowser((t, now) => setNotYet(t, programId, next, now)));
    if (next) countOutcomeQuietly(`not_yet_${next}`, programId);
  };

  if (!open && !picked) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-sage-border bg-white px-4 py-2.5 text-[13.5px] font-semibold text-ink-60 hover:border-primary/50"
      >
        아직 못 했어요
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-xl bg-sage px-3.5 py-3">
      <p className="text-[13px] font-bold text-ink">괜찮아요. 어디서 멈췄어요?</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="아직 못 한 이유">
        {NOT_YET_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={r === picked}
            onClick={() => pick(r)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${
              r === picked ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body hover:border-primary/50"
            }`}
          >
            {NOT_YET_LABEL[r]}
          </button>
        ))}
      </div>
      {picked && (
        <p className="text-[12.5px] leading-relaxed text-body" role="status">
          {NOT_YET_NEXT[picked]}
        </p>
      )}
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 일반 창에서 열어 보세요.
        </p>
      )}
    </div>
  );
}
