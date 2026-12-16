import type { Program } from "./data";

/**
 * 홈에 세울 대표 공고 3건 (2026-12-16 홈 정리).
 *
 * 날짜를 놓치면 끝인 것이 먼저라 마감 있는 공고를 최대 2건 앞에 두고, 남은 자리는 아래에 정해 둔
 * 공고로 채운다. 누가 봐도 부담 없이 눌러 볼 수 있는 것(직업 체험, 미술관)으로 골랐다.
 * 정해 둔 공고가 내려갔으면 분야가 겹치지 않는 다른 공고로 채운다. 나머지는 「전체 공고 보기」에 있다.
 */
const FEATURED = ["career-01", "mmca-free-01", "edu-01"];
const COUNT = 3;
const MAX_DEADLINE = 2;

export function pickHomePrograms(deadline: Program[], always: Program[]): Program[] {
  const picks = deadline.slice(0, MAX_DEADLINE);
  const add = (p: Program | undefined) => {
    if (p && picks.length < COUNT && !picks.some((x) => x.id === p.id)) picks.push(p);
  };
  for (const id of FEATURED) add(always.find((p) => p.id === id));
  for (const p of always) if (!picks.some((x) => x.category === p.category)) add(p);
  for (const p of [...deadline, ...always]) add(p);
  return picks;
}
