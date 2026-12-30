import type { Category, Program } from "./data";

/**
 * 비슷한 공고 고르기 (기능 지도 B·J, 2026-12-11). **AI를 부르지 않고 규칙으로만** 고른다.
 *
 * 쓰는 곳 두 군데
 *  - 공고 상세 아래 「이것도 같이 볼까요?」 3개 (B)
 *  - 「내 신청」에서 결과를 「아쉽게 안 됐어요」로 고른 공고 아래 3개 (J)
 *
 * 규칙
 *  1. 같은 분야: 분야(category)가 같거나, 상대 공고의 관심 분야 칸(target_interests)에 이 분야가 있다
 *  2. 학년·지역: 학생이 이 폰에 고른 학년·시도가 있으면 그걸로(lib/program-filter.ts의 「확실히 안 맞는 것만 뺀다」
 *     규칙 그대로), 없으면 기준 공고의 대상 학년·지역 칸으로. 둘 다 없으면 가리지 않는다(모르면 보여준다)
 *  3. 빼는 것: 기준 공고 자신, 이미 신청했다고 표시한 공고, 게시 중이 아닌 공고, 마감이 지났거나 이번 회차가 끝난 공고
 *  4. 순서: 태그가 많이 겹치는 순 → 마감이 있는 것 중 가까운 순 → 상시 → id 순(늘 같은 결과)
 *
 * 학년·지역 판정 함수는 부르는 쪽이 `fits`로 넘긴다. node --test로 바로 시험하려고 이 파일은 다른 파일을
 * 불러오지 않는다(type만 가져온다).
 *
 * 학생 정보를 새로 모으지 않는다. 「신청했어요」·학년·지역은 이 폰에 있는 것만 읽고 서버로 보내지 않는다.
 */

export const SIMILAR_LIMIT = 3;

/** 화면이 그리는 데 필요한 칸만. 서버 화면에서 브라우저로 넘길 때 크기를 줄이려고 쓴다. */
export type SimilarCandidate = Pick<
  Program,
  | "id"
  | "title"
  | "org"
  | "org_type"
  | "description"
  | "category"
  | "tags"
  | "status"
  | "apply_deadline"
  | "enrollment_status"
  | "reopen_note"
  | "target_grades"
  | "target_regions"
  | "target_interests"
>;

/** 같은 분야인가 */
export function sameField(base: Pick<Program, "category">, p: Pick<Program, "category" | "target_interests">): boolean {
  if (p.category === base.category) return true;
  return Boolean(p.target_interests?.includes(base.category as Category));
}

/** 지금 신청할 수 있는 공고인가: 게시 중이고, 마감이 안 지났고, 이번 회차가 안 끝났다 */
export function openNow(p: Pick<Program, "status" | "apply_deadline" | "reopen_note">, today: string): boolean {
  if (p.status && p.status !== "published") return false;
  if (p.reopen_note && p.reopen_note.trim()) return false;
  if (p.apply_deadline && p.apply_deadline < today) return false;
  return true;
}

function tagOverlap(a: readonly string[] | undefined, b: readonly string[] | undefined): number {
  if (!a?.length || !b?.length) return 0;
  const set = new Set(a);
  return b.filter((t) => set.has(t)).length;
}

/**
 * 비슷한 공고 최대 limit개.
 * fits = 학년·지역이 맞는지(부르는 쪽이 lib/program-filter.ts로 만든다). 없으면 가리지 않는다.
 */
export function pickSimilar<T extends SimilarCandidate>(
  base: Pick<Program, "id" | "category" | "tags">,
  pool: readonly T[],
  opts: {
    today: string;
    exclude?: Iterable<string>;
    fits?: (p: T) => boolean;
    limit?: number;
  }
): T[] {
  const exclude = new Set(opts.exclude ?? []);
  exclude.add(base.id);
  const limit = opts.limit ?? SIMILAR_LIMIT;
  const seen = new Set<string>();
  const picked = pool.filter((p) => {
    if (seen.has(p.id)) return false;
    seen.add(p.id);
    if (exclude.has(p.id)) return false;
    if (!sameField(base, p)) return false;
    if (!openNow(p, opts.today)) return false;
    return opts.fits ? opts.fits(p) : true;
  });
  return picked
    .map((p) => ({ p, overlap: tagOverlap(base.tags, p.tags) }))
    .sort((a, b) => {
      if (a.overlap !== b.overlap) return b.overlap - a.overlap;
      const ad = a.p.apply_deadline ?? "";
      const bd = b.p.apply_deadline ?? "";
      if (ad && bd && ad !== bd) return ad.localeCompare(bd);
      if (Boolean(ad) !== Boolean(bd)) return ad ? -1 : 1;
      return a.p.id.localeCompare(b.p.id);
    })
    .slice(0, limit)
    .map((x) => x.p);
}

/**
 * 학년·지역 기준을 정한다. 학생이 고른 게 우선, 없으면 기준 공고의 대상 칸.
 *  - 학년: 기준 공고의 대상 학년 칸이 한 학교급(중/고/학교 밖)으로만 되어 있으면 그 학교급
 *  - 지역: 기준 공고의 대상 지역 칸이 한 시·도로만 되어 있으면 그 시·도
 * 기준 공고 칸이 여러 갈래면 가리지 않는다(모르면 보여준다).
 */
export function similarCriteria(
  base: Pick<Program, "target_grades" | "target_regions">,
  student: { grade: "middle" | "high" | "out" | ""; region: string }
): { grade: "middle" | "high" | "out" | ""; region: string } {
  let grade = student.grade;
  if (!grade && base.target_grades?.length) {
    const groups = new Set(
      base.target_grades.map((g) => (g === "out" ? "out" : g.startsWith("m") ? "middle" : g.startsWith("h") ? "high" : ""))
    );
    if (groups.size === 1) {
      const only = [...groups][0];
      if (only === "middle" || only === "high" || only === "out") grade = only;
    }
  }
  let region = student.region;
  if (!region && base.target_regions?.length) {
    const sidos = new Set(base.target_regions.map((r) => r.trim().split(/\s+/)[0]).filter(Boolean));
    if (sidos.size === 1) region = [...sidos][0];
  }
  return { grade, region };
}

/** 서버 화면에서 브라우저로 넘길 후보: 같은 분야이고 지금 열린 것만, 필요한 칸만, 설명은 앞부분만 */
export function slimCandidates(base: Pick<Program, "id" | "category">, all: readonly Program[], today: string): SimilarCandidate[] {
  return all
    .filter((p) => p.id !== base.id && sameField(base, p) && openNow(p, today))
    .map((p) => ({
      id: p.id,
      title: p.title,
      org: p.org,
      org_type: p.org_type,
      description: (p.description ?? "").slice(0, 400),
      category: p.category,
      tags: p.tags,
      status: p.status,
      apply_deadline: p.apply_deadline,
      enrollment_status: p.enrollment_status,
      reopen_note: p.reopen_note,
      target_grades: p.target_grades ?? null,
      target_regions: p.target_regions ?? null,
      target_interests: p.target_interests ?? null,
    }));
}

/** 떨어졌을 때 위로 한 줄. 사정·이유를 짐작하는 말, 「다음엔 꼭」 같은 부담 주는 말은 쓰지 않는다 */
export const MISSED_COMFORT = "이번엔 아쉽게 됐어요. 해 본 것만으로도 잘했어요. 비슷한 공고를 같이 볼까요?";
