import type { Category, Program } from "./data";

/**
 * 공고 목록(/programs)의 거르기·순서.
 *
 * 로그인 없이 쓰는 화면이라 학년·지역·분야는 이 기기(브라우저)에만 기억한다.
 * 서버로 보내지 않는다 — 학생 정보를 새로 모으지 않는다는 선(2026-12-06 작업 합의).
 *
 * 왜 "확실히 안 맞는 것만 뺀다"인가: 공고 글에 학년·지역이 칸으로 나뉘어 있지 않고
 * 문장 속에 섞여 있다. 글을 읽어 추측해서 빼다 보면 신청할 수 있는 걸 숨기게 되는데,
 * 그건 정보 비대칭을 없애는 게 아니라 새로 만드는 것이다. 그래서 제목에 다른
 * 학교급이 박혀 있거나("전국 중학생 작품 공모전"), 나이가 숫자로 적혀 있는데
 * 겹치지 않거나("만 19~34세"), 다른 지역 이름만 적혀 있을 때만 뺀다.
 * 모르면 보여준다.
 *
 * 이 파일은 node --test로 바로 시험하려고 다른 파일을 불러오지 않는다
 * (type만 가져온다). 지역 목록은 부르는 쪽이 lib/regions.ts에서 넘겨준다.
 */

export type Grade = "middle" | "high" | "out";

export const GRADES: { value: Grade; label: string }[] = [
  { value: "middle", label: "중학생" },
  { value: "high", label: "고등학생" },
  { value: "out", label: "학교 안 다녀요" },
];

export type ProgramFilters = {
  /** 비어 있으면 학년으로 거르지 않는다 */
  grade: Grade | "";
  /** 시/도. 비어 있으면 전국 */
  region: string;
  /** 비어 있으면 모든 분야 */
  categories: Category[];
};

export const EMPTY_FILTERS: ProgramFilters = { grade: "", region: "", categories: [] };

export const FILTER_STORAGE_KEY = "seedon_program_filters_v1";

/**
 * 학년별로 걸칠 수 있는 만 나이.
 * 중1은 만 12~13살, 고3은 만 17~18살(생일 전후·빠른 생일·재수까지 넉넉히 잡는다).
 * 학교 밖 청소년은 청소년 기본법의 청소년 나이(만 24세)까지.
 */
const GRADE_AGE: Record<Grade, [number, number]> = {
  middle: [12, 16],
  high: [15, 19],
  out: [14, 24],
};

export type RegionSource = {
  regions: readonly string[];
  aliases: (region: string) => string[];
};

/** 글 속에 적힌 "만 A~B세" / "만 A세 이하" / "만 A세 이상"을 나이 범위로 읽는다. */
export function parseAgeRanges(text: string): [number, number][] {
  const out: [number, number][] = [];
  const range = /만\s*(\d{1,2})\s*(?:세)?\s*[~∼\-–]\s*(?:만\s*)?(\d{1,2})\s*세/g;
  for (const m of text.matchAll(range)) out.push([Number(m[1]), Number(m[2])]);
  const upTo = /만\s*(\d{1,2})\s*세\s*(?:이하|까지)/g;
  for (const m of text.matchAll(upTo)) out.push([0, Number(m[1])]);
  const from = /만\s*(\d{1,2})\s*세\s*이상/g;
  for (const m of text.matchAll(from)) out.push([Number(m[1]), 99]);
  return out;
}

/** 제목에 박힌 학교급. 둘 다 있거나 없으면 null(= 가리지 않음). */
function titleSchoolLevel(title: string): "middle" | "high" | null {
  const mid = /중학생|중학교/.test(title);
  const high = /고등학생|고등학교|고교생/.test(title);
  if (mid && !high) return "middle";
  if (high && !mid) return "high";
  return null;
}

export function fitsGrade(program: Pick<Program, "title" | "description">, grade: Grade | ""): boolean {
  if (!grade) return true;

  const level = titleSchoolLevel(program.title);
  if (level && grade !== "out" && level !== grade) return false;

  const ranges = parseAgeRanges(`${program.title} ${program.description}`);
  if (ranges.length === 0) return true;
  const [lo, hi] = GRADE_AGE[grade];
  return ranges.some(([a, b]) => a <= hi && b >= lo);
}

/** 글에 이름이 나온 시/도 목록 */
export function regionsMentioned(text: string, src: RegionSource): string[] {
  return src.regions.filter((r) => src.aliases(r).some((a) => text.includes(a)));
}

export function fitsRegion(
  program: Pick<Program, "title" | "org" | "description">,
  region: string,
  src: RegionSource
): boolean {
  if (!region) return true;
  const hits = regionsMentioned(`${program.title} ${program.org} ${program.description}`, src);
  // 지역 이름이 하나도 없으면 전국 사업으로 본다
  return hits.length === 0 || hits.includes(region);
}

export function fitsFilters(program: Program, f: ProgramFilters, src: RegionSource): boolean {
  if (f.categories.length > 0 && !f.categories.includes(program.category)) return false;
  return fitsGrade(program, f.grade) && fitsRegion(program, f.region, src);
}

export type ProgramGroups = {
  /** 마감일이 있고 아직 안 지난 것. 마감 가까운 순 */
  deadline: Program[];
  /** 마감 없이 아무 때나 되는 것 */
  always: Program[];
  /** 이번 모집이 끝난 것(다음 모집 안내만 있음) */
  closed: Program[];
};

/**
 * 목록을 셋으로 나눈다. 이미 지난 마감일은 빼고, 이번 회차가 끝난 건(reopen_note)
 * 맨 아래로 보낸다 — 지금 신청 못 하는 걸 신청할 수 있는 것처럼 앞에 두지 않는다.
 */
export function groupPrograms(programs: Program[], today: string): ProgramGroups {
  const deadline: Program[] = [];
  const always: Program[] = [];
  const closed: Program[] = [];
  for (const p of programs) {
    if (p.status && p.status !== "published") continue;
    if (p.apply_deadline && p.apply_deadline < today) continue;
    if (p.reopen_note) closed.push(p);
    else if (p.apply_deadline) deadline.push(p);
    else always.push(p);
  }
  deadline.sort((a, b) => (a.apply_deadline! < b.apply_deadline! ? -1 : a.apply_deadline! > b.apply_deadline! ? 1 : 0));
  // 접수 방식이 확인된 것을 앞에 둔다. 확인 안 된 건 뒤로.
  always.sort((a, b) => Number(!a.enrollment_status) - Number(!b.enrollment_status));
  return { deadline, always, closed };
}

/** 기기에 저장된 값을 읽는다. 모양이 이상하면 버리고 빈 값으로 시작한다. */
export function parseSavedFilters(
  raw: string | null,
  valid: { regions: readonly string[]; categories: readonly string[] }
): ProgramFilters {
  if (!raw) return EMPTY_FILTERS;
  try {
    const o = JSON.parse(raw) as Partial<Record<keyof ProgramFilters, unknown>>;
    const grade = GRADES.some((g) => g.value === o.grade) ? (o.grade as Grade) : "";
    const region = typeof o.region === "string" && valid.regions.includes(o.region) ? o.region : "";
    const categories = Array.isArray(o.categories)
      ? (o.categories.filter((c) => typeof c === "string" && valid.categories.includes(c)) as Category[])
      : [];
    return { grade, region, categories: [...new Set(categories)] };
  } catch {
    return EMPTY_FILTERS;
  }
}

/** 마감까지 남은 날. 오늘이 마감이면 0 */
export function daysUntil(deadline: string, today: string): number {
  return Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
}

/** 상세 화면 「언제까지」 칸에 쓸 한 줄 */
export function deadlineSentence(
  p: Pick<Program, "apply_deadline" | "enrollment_status" | "reopen_note">,
  today: string
): string {
  if (p.reopen_note) return `이번 모집은 끝났어요. ${p.reopen_note}`;
  if (p.apply_deadline) {
    const [, m, d] = p.apply_deadline.split("-").map(Number);
    const left = daysUntil(p.apply_deadline, today);
    if (left < 0) return "이번 모집은 끝났어요";
    return left === 0 ? `${m}월 ${d}일, 오늘까지예요` : `${m}월 ${d}일까지예요 (${left}일 남았어요)`;
  }
  switch (p.enrollment_status) {
    case "상시 신청":
      return "마감 없이 아무 때나 신청할 수 있어요";
    case "언제든 이용":
      return "신청 없이 아무 때나 이용할 수 있어요";
    case "기관 통해 신청":
      return "마감은 학교·주민센터 같은 곳마다 달라요. 아래 방법대로 먼저 물어보세요";
    default:
      return "날짜는 아직 확인 못 했어요. 공식 페이지에서 확인해 주세요";
  }
}

/**
 * apply_method 안의 "신청할 수 있는 사람: …" 문단을 떼어 낸다.
 * 대상 조건은 「신청 전 안내」에서 접어 보여 주기 때문이다(절대규칙 1).
 */
export function splitWhoCanApply(applyMethod: string | undefined): { how: string; who: string | null } {
  if (!applyMethod) return { how: "", who: null };
  const parts = applyMethod.split(/\n\s*\n/);
  const idx = parts.findIndex((x) => /^\s*신청할 수 있는 (사람|분)\s*[:：]/.test(x));
  if (idx < 0) return { how: applyMethod, who: null };
  const who = parts[idx].replace(/^\s*신청할 수 있는 (사람|분)\s*[:：]\s*/, "").trim();
  const how = parts.filter((_, i) => i !== idx).join("\n\n").trim();
  return { how, who };
}
