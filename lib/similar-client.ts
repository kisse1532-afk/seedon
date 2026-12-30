/**
 * 비슷한 공고 — 브라우저에서 이 폰의 기록을 읽어 고르기 (규칙은 lib/similar.ts).
 *
 * 읽는 것: 「신청했어요」 표시(빼기), 공고 목록에서 고른 학년·시도(이 폰에만 있음).
 * 서버로 보내는 것은 없다.
 */
import { useMemo, useSyncExternalStore } from "react";
import type { Program } from "@/lib/data";
import { parseApplied, readAppliedRaw, subscribeApplied } from "@/lib/applied-local";
import { FILTER_EVENT, fitsGrade, fitsRegion, parseSavedFilters } from "@/lib/program-filter";
import { REGIONS, regionAliases } from "@/lib/regions";
import { VALID, readDeviceFiltersRaw } from "@/lib/student-settings";
import { pickSimilar, similarCriteria, type SimilarCandidate } from "@/lib/similar";

const SRC = { regions: REGIONS as readonly string[], aliases: regionAliases };

function subscribeFilters(onChange: () => void): () => void {
  window.addEventListener(FILTER_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(FILTER_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** 이 폰의 「신청했어요」 공고 id들. 서버 화면에서는 빈 목록 */
export function useAppliedIds(): string[] {
  const raw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  return useMemo(() => parseApplied(raw).map((m) => m.id), [raw]);
}

/** 이 폰에서 고른 학년·시도 */
export function useDeviceCriteria(): { grade: "middle" | "high" | "out" | ""; region: string } {
  const raw = useSyncExternalStore(subscribeFilters, readDeviceFiltersRaw, () => null);
  return useMemo(() => {
    const f = parseSavedFilters(raw, VALID);
    return { grade: f.grade, region: f.region };
  }, [raw]);
}

/** 기준 공고와 비슷한 공고를 고른다 */
export function chooseSimilar<T extends SimilarCandidate>(
  base: Pick<Program, "id" | "category" | "tags" | "target_grades" | "target_regions">,
  pool: readonly T[],
  opts: { today: string; exclude: Iterable<string>; student: { grade: "middle" | "high" | "out" | ""; region: string }; limit?: number }
): T[] {
  const c = similarCriteria(base, opts.student);
  return pickSimilar(base, pool, {
    today: opts.today,
    exclude: opts.exclude,
    limit: opts.limit,
    fits: (p) => fitsGrade(p, c.grade) && fitsRegion(p, c.region, SRC),
  });
}
