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

/** 기기 거르기가 바뀌었다고 같은 탭의 화면들에 알리는 이벤트 */
export const FILTER_EVENT = "seedon-program-filters-change";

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

/**
 * 제목에 박힌 학교급. 둘 다 있거나 없으면 null(= 가리지 않음).
 * 「중·고등학생」「중고등학생」「초·중·고등학생」「중고생」처럼 한데 묶어 쓴 것도
 * 중학생이 들어 있는 것으로 본다 — 그냥 찾으면 "고등학생"만 걸려 중학생에게서 숨는다.
 */
function titleSchoolLevel(title: string): "middle" | "high" | null {
  const mid = /중학생|중학교|중고생|중\s*[·ㆍ・.,/~\-]?\s*고(?:등|교)/.test(title);
  const high = /고등학|고교|중고생/.test(title);
  if (mid && !high) return "middle";
  if (high && !mid) return "high";
  return null;
}

export function fitsGrade(
  program: Pick<Program, "title" | "description" | "target_grades">,
  grade: Grade | ""
): boolean {
  if (!grade) return true;

  // 대상 학년 칸이 채워져 있으면 그걸 믿는다(글을 읽어 짐작하지 않는다).
  if (program.target_grades?.length) {
    return program.target_grades.some((t) => isAccountGrade(t) && gradeGroup(t) === grade);
  }

  const level = titleSchoolLevel(program.title);
  if (level && grade !== "out" && level !== grade) return false;

  const ranges = parseAgeRanges(`${program.title} ${program.description}`);
  if (ranges.length === 0) return true;
  const [lo, hi] = GRADE_AGE[grade];
  return ranges.some(([a, b]) => a <= hi && b >= lo);
}

/**
 * 지역 이름이 "이 지역 사람만"이라는 뜻으로 쓰였는지 본다.
 *
 * 그냥 글자가 들어 있는지만 보면 전국 공고가 엉뚱하게 빠진다(실제로 있었던 것):
 * 「전국 중학생 작품 공모전」은 여는 곳이 서울영상고등학교라서, 전국 인문캠프는
 * 설명에 "강원 춘천에서 해요"가 있어서, 국립현대미술관은 "서울관"이 있어서
 * 다른 지역 학생에게서 숨었다. 설명 속 "축구 경기"도 경기도로 읽힐 수 있었다.
 *
 * 그래서 어디에 적혔는지에 따라 다르게 읽는다.
 * - 제목: 지역 이름이 있으면 지역 사업("서울미래꿈터장학금"). 다만 "경기"·"세종"은
 *   보통 낱말(경기 대회, 세종대왕)로도 쓰여 "경기도"·"세종시"처럼 적혔을 때만.
 * - 기관명: 지자체·교육청·지역 청소년기관일 때만("서울시", "경기도청소년활동진흥센터",
 *   "대구청소년창의센터"). "서울영상고등학교"·"울산 동구·남목청소년센터"는 안 본다.
 * - 설명: 행정 이름("서울시", "경기도", "서울시교육청")이나 "서울에 사는",
 *   "경기 지역", "대구 남구 봉덕로" 같은 사는 곳·주소 꼴일 때만.
 * - 제목이나 설명에 "전국"이 있으면 지역을 안 가린다.
 * 그래도 못 읽는 건 전국 공고로 보고 보여준다(모르면 보여준다).
 */
const AMBIGUOUS_REGION = new Set(["경기", "세종"]);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function longNames(region: string, src: RegionSource): string[] {
  return src.aliases(region).filter((a) => a !== region);
}

/** 기관명·설명 공통: 행정 이름이나 "~교육청" */
function officialMention(text: string, region: string, src: RegionSource): boolean {
  if (longNames(region, src).some((a) => text.includes(a))) return true;
  return new RegExp(`${esc(region)}\\s*(?:교육청|시청|도청)`).test(text);
}

function mentionedInTitle(title: string, region: string, src: RegionSource): boolean {
  if (officialMention(title, region, src)) return true;
  return !AMBIGUOUS_REGION.has(region) && title.includes(region);
}

function mentionedInOrg(org: string, region: string, src: RegionSource): boolean {
  if (officialMention(org, region, src)) return true;
  return new RegExp(`${esc(region)}(?:청소년|시립|도립|광역|특별)`).test(org);
}

// "서울에 사는", "서울에서 혼자 살 수 있는"처럼 사이에 한 낱말까지는 봐 준다
const LIVES_IN =
  "\\s*(?:지역|거주|소재|권역|북부|남부|도내|시내|관내|(?:에|에서)\\s*(?:[가-힣]+\\s+)?(?:사는|살고|살면|살 수|거주))";

function mentionedInDescription(desc: string, region: string, src: RegionSource): boolean {
  if (officialMention(desc, region, src)) return true;
  if (new RegExp(`${esc(region)}${LIVES_IN}`).test(desc)) return true;
  // 주소 꼴: "대구 남구 봉덕로", "부산 해운대구" (춘천·태안처럼 구·군이 아니면 안 본다)
  return new RegExp(`${esc(region)}\\s+[가-힣]{1,4}(?:구|군)(?![가-힣])`).test(desc);
}

/** 제목이나 설명에 "전국"이 적혀 있으면 지역을 안 가린다 */
export function saysNationwide(program: Pick<Program, "title" | "description">): boolean {
  return /전국(?!적)/.test(`${program.title} ${program.description ?? ""}`);
}

/** 이 공고가 "그 지역 사람만"으로 적어 둔 시/도 목록 */
export function regionsMentioned(
  program: Pick<Program, "title" | "org" | "description">,
  src: RegionSource
): string[] {
  return src.regions.filter(
    (r) =>
      mentionedInTitle(program.title ?? "", r, src) ||
      mentionedInOrg(program.org ?? "", r, src) ||
      mentionedInDescription(program.description ?? "", r, src)
  );
}

export function fitsRegion(
  program: Pick<Program, "title" | "org" | "description" | "target_regions">,
  region: string,
  src: RegionSource
): boolean {
  if (!region) return true;
  // 대상 지역 칸이 채워져 있으면 그걸 믿는다. "경기 수원시"처럼 시·군·구까지 적힌 공고도
  // 시·도가 같으면 보여준다 — 학생에게 시·군·구는 묻지 않으니 모르면 보여준다.
  if (program.target_regions?.length) {
    return program.target_regions.some((r) => r.trim().split(/\s+/)[0] === region);
  }
  if (saysNationwide(program)) return true;
  const hits = regionsMentioned(program, src);
  // 지역 이름이 하나도 없으면 전국 사업으로 본다
  return hits.length === 0 || hits.includes(region);
}

/**
 * 관심 분야. 고른 게 없으면 전부. 공고에 관심 분야 칸(target_interests)이 있으면 그걸,
 * 없으면 공고의 분야(category) 하나로 본다.
 */
export function fitsInterests(
  program: Pick<Program, "category" | "target_interests">,
  picked: readonly string[]
): boolean {
  if (picked.length === 0) return true;
  const topics: string[] = program.target_interests?.length ? program.target_interests : [program.category];
  return topics.some((t) => picked.includes(t));
}

export function fitsFilters(program: Program, f: ProgramFilters, src: RegionSource): boolean {
  if (!fitsInterests(program, f.categories)) return false;
  return fitsGrade(program, f.grade) && fitsRegion(program, f.region, src);
}

/* ── 계정에 저장하는 맞춤 설정 (/alerts) ────────────────────────────
 * 기기 거르기(위)는 "중학생/고등학생/학교 안 다녀요" 셋으로 고른다. 계정 설정은 공고의
 * 대상 학년 칸과 맞추려고 한 학년씩 고른다(고3만 받는 공고가 있다).
 * 값은 supabase/migrations/20261206_student_settings.sql의 check 조건과 같아야 한다.
 */

export type AccountGrade = "m1" | "m2" | "m3" | "h1" | "h2" | "h3" | "out";

export const ACCOUNT_GRADES: { value: AccountGrade; label: string }[] = [
  { value: "m1", label: "중1" },
  { value: "m2", label: "중2" },
  { value: "m3", label: "중3" },
  { value: "h1", label: "고1" },
  { value: "h2", label: "고2" },
  { value: "h3", label: "고3" },
  { value: "out", label: "학교 안 다녀요" },
];

export function isAccountGrade(v: unknown): v is AccountGrade {
  return ACCOUNT_GRADES.some((g) => g.value === v);
}

/** 한 학년 → 기기 거르기의 묶음 */
export function gradeGroup(g: AccountGrade): Grade {
  return g === "out" ? "out" : g.startsWith("m") ? "middle" : "high";
}

export type AccountSettings = {
  grade: AccountGrade | null;
  /** 시·도. 비어 있으면 지역을 안 가린다 */
  sido: string | null;
  /** 비어 있으면 모든 분야 */
  interests: Category[];
};

export const EMPTY_ACCOUNT: AccountSettings = { grade: null, sido: null, interests: [] };

/** 학년 하나. 대상 학년 칸이 있으면 그 칸에 내 학년이 있어야 하고, 없으면 글을 읽어 짐작한다 */
export function fitsAccountGrade(
  program: Pick<Program, "title" | "description" | "target_grades">,
  grade: AccountGrade | null
): boolean {
  if (!grade) return true;
  if (program.target_grades?.length) return program.target_grades.includes(grade);
  return fitsGrade(program, gradeGroup(grade));
}

/**
 * 「나에게 맞는 기회」에 넣을지. 공고 목록 거르기와 같은 원칙 — 확실히 안 맞는 것만 뺀다.
 * 지금 공고 대부분은 대상 칸이 비어 있어서 글을 읽어 짐작하는 쪽으로 간다.
 */
export function fitsAccount(program: Program, s: AccountSettings, src: RegionSource): boolean {
  return (
    fitsInterests(program, s.interests) &&
    fitsAccountGrade(program, s.grade) &&
    fitsRegion(program, s.sido ?? "", src)
  );
}

/**
 * 교육급여 칸을 켠 학생이면 "교육급여 받는 학생을 먼저 뽑는" 공고를 위로 올린다.
 * 거르는 조건이 아니다 — 빼는 건 없고 순서만 바뀐다. 끈 학생에게는 원래 순서 그대로.
 * 같은 무리 안에서는 원래 순서(마감 가까운 순 등)를 지킨다.
 */
export function eduBenefitFirst<T extends Pick<Program, "edu_benefit_priority">>(cards: T[], on: boolean): T[] {
  if (!on) return cards;
  return [...cards.filter((c) => c.edu_benefit_priority), ...cards.filter((c) => !c.edu_benefit_priority)];
}

/** 계정 설정을 기기 거르기 값으로 (저장하면 이 폰의 공고 목록도 같은 조건으로 맞춘다) */
export function accountToDevice(s: AccountSettings): ProgramFilters {
  return { grade: s.grade ? gradeGroup(s.grade) : "", region: s.sido ?? "", categories: [...s.interests] };
}

/**
 * 기기 거르기 값을 계정 설정 초안으로. 「중학생」은 몇 학년인지 모르니 학년은 비워 두고
 * 학생이 고르게 한다. 저장은 학생이 「저장」을 눌러야 된다 — 여기서는 미리 채우기만 한다.
 */
export function deviceToAccount(f: ProgramFilters): AccountSettings {
  return { grade: f.grade === "out" ? "out" : null, sido: f.region || null, interests: [...f.categories] };
}

/** 기기 거르기가 계정 설정과 같은 조건인지 */
export function sameFilters(a: ProgramFilters, b: ProgramFilters): boolean {
  return (
    a.grade === b.grade &&
    a.region === b.region &&
    a.categories.length === b.categories.length &&
    a.categories.every((c) => b.categories.includes(c))
  );
}

export function isEmptyFilters(f: ProgramFilters): boolean {
  return f.grade === "" && f.region === "" && f.categories.length === 0;
}

/** 계정에서 읽은 줄을 화면 값으로. 모양이 이상한 값은 버린다 */
export function parseAccountRow(
  row: { grade?: unknown; sido?: unknown; interests?: unknown } | null,
  valid: { regions: readonly string[]; categories: readonly string[] }
): AccountSettings | null {
  if (!row) return null;
  const grade = isAccountGrade(row.grade) ? row.grade : null;
  const sido = typeof row.sido === "string" && valid.regions.includes(row.sido) ? row.sido : null;
  const interests = Array.isArray(row.interests)
    ? (row.interests.filter((c) => typeof c === "string" && valid.categories.includes(c)) as Category[])
    : [];
  return { grade, sido, interests: [...new Set(interests)] };
}

/** 고른 조건을 한 줄로: "고1 · 경기 · 진로·취업, 교육" */
export function describeAccount(s: AccountSettings, categoryLabel: (c: Category) => string): string {
  const parts = [
    s.grade ? ACCOUNT_GRADES.find((g) => g.value === s.grade)!.label : "학년 안 고름",
    s.sido ?? "전국",
    s.interests.length ? s.interests.map(categoryLabel).join(", ") : "모든 분야",
  ];
  return parts.join(" · ");
}

export type ProgramGroups = {
  /** 마감일이 있고 아직 안 지난 것. 마감 가까운 순 */
  deadline: Program[];
  /** 마감 없이 아무 때나 되는 것 */
  always: Program[];
  /** 이번 모집이 끝난 것(다음 모집 안내가 있음). 마감일이 지났어도 안내가 있으면 여기 */
  closed: Program[];
};

/**
 * 목록을 셋으로 나눈다. 이번 회차가 끝난 건(reopen_note) 마감일이 지났든 아니든
 * 맨 아래 「이번 모집은 끝났어요」로 보낸다 — 지금 신청 못 하는 걸 신청할 수 있는 것처럼
 * 앞에 두지 않되, 다음 모집 안내는 볼 수 있게 남긴다. 마감이 지났는데 다음 모집 안내도
 * 없는 것만 뺀다.
 */
/**
 * 이번 모집이 끝났는지 — 공고 목록의 「이번 모집은 끝났어요」와 같은 기준(groupPrograms).
 * 다음 모집 안내(reopen_note)가 있거나, 마감일이 오늘보다 앞이면 끝난 것이다.
 */
export function isClosedNow(p: Pick<Program, "apply_deadline" | "reopen_note">, today: string): boolean {
  return Boolean(p.reopen_note) || Boolean(p.apply_deadline && p.apply_deadline < today);
}

export function groupPrograms(programs: Program[], today: string): ProgramGroups {
  const deadline: Program[] = [];
  const always: Program[] = [];
  const closed: Program[] = [];
  for (const p of programs) {
    if (p.status && p.status !== "published") continue;
    if (p.reopen_note) closed.push(p);
    else if (p.apply_deadline && p.apply_deadline < today) continue;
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

/**
 * 한국 시간으로 오늘 날짜("2026-12-06").
 * 서버(Vercel)는 세계 표준시로 돌아서 그냥 쓰면 한국 밤 12시~아침 9시 사이에 하루 전
 * 날짜가 나온다 — 오늘 마감인 공고가 "어제 마감"처럼 계산될 수 있다.
 * 한국은 서머타임이 없어서 9시간을 더하면 된다.
 */
export function todayKST(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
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
