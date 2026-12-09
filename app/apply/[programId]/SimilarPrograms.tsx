"use client";

import ProgramRow from "@/app/_components/ProgramRow";
import type { Program } from "@/lib/data";
import type { SimilarCandidate } from "@/lib/similar";
import { chooseSimilar, useAppliedIds, useDeviceCriteria } from "@/lib/similar-client";

/**
 * 공고 상세 아래 「이것도 같이 볼까요?」 (기능 지도 B, 2026-12-11).
 *
 * 같은 분야이고 지금 신청할 수 있는 공고 중에서, 이 폰에 고른 학년·지역(없으면 이 공고의 대상 칸)에
 * 확실히 안 맞는 건 빼고, 이 폰에서 「신청했어요」 누른 공고도 빼고 3개까지 보여 준다.
 * AI를 부르지 않는다(lib/similar.ts). 하나도 없으면 아무것도 그리지 않는다.
 */
export default function SimilarPrograms({
  base,
  candidates,
  today,
}: {
  base: Pick<Program, "id" | "category" | "tags" | "target_grades" | "target_regions">;
  candidates: SimilarCandidate[];
  today: string;
}) {
  const applied = useAppliedIds();
  const student = useDeviceCriteria();
  const picks = chooseSimilar(base, candidates, { today, exclude: applied, student });
  if (picks.length === 0) return null;

  return (
    <section aria-labelledby="similar-title" className="space-y-3">
      <h2 id="similar-title" className="text-[15px] font-bold text-ink">
        이것도 같이 볼까요?
      </h2>
      <div className="space-y-3">
        {picks.map((p) => (
          <ProgramRow key={p.id} program={p as Program} variant={p.apply_deadline ? "deadline" : "always"} />
        ))}
      </div>
    </section>
  );
}
