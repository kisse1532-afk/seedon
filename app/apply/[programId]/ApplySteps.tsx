import type { ApplyStep } from "@/lib/data";

/* 신청 순서. 「신청 순서와 방법」 안에 들어가므로 상자와 제목은 여기서 그리지 않는다
   (2026-12-16 안내문 정리 — 예전엔 「이런 순서로 진행돼요」와 「이렇게 신청해요」가 따로 두 상자였다).
   단계 아이콘은 DB에 이모지로 들어 있지만 기기마다 그림이 다르고 순서를 알려주지 못해 번호로 쓴다. */
export default function ApplySteps({ steps }: { steps: ApplyStep[] }) {
  if (steps.length === 0) return null;

  return (
    <ol className="space-y-2.5">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-3">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-[13px] font-bold text-primary-deep"
            aria-hidden
          >
            {i + 1}
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-ink">{step.title}</span>
            {step.subtitle && <span className="block text-[13px] text-ink-60">{step.subtitle}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
