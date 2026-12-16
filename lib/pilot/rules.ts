/**
 * 시범 흐름(알림 → 쉬운 말 → 신청 → 선생님·부모님 → 신청 완료 → 결과)에서 같이 쓰는 말과 규칙.
 * 화면·서버·시험이 같이 쓴다. 다른 파일을 불러오지 않는다.
 */

/* ── 선생님 ─────────────────────────────────────── */
export const TEACHER_ROLES = ["homeroom", "wee", "welfare", "career", "other"] as const;
export type TeacherRole = (typeof TEACHER_ROLES)[number];
export const TEACHER_ROLE_LABEL: Record<TeacherRole, string> = {
  homeroom: "담임",
  wee: "Wee 클래스 상담",
  welfare: "교육복지사",
  career: "진로전담",
  other: "기타",
};
export const isTeacherRole = (x: unknown): x is TeacherRole =>
  typeof x === "string" && (TEACHER_ROLES as readonly string[]).includes(x);

export const HELP_KINDS = ["ask", "recommend", "school-doc"] as const;
export type HelpKind = (typeof HELP_KINDS)[number];
export const HELP_KIND_LABEL: Record<HelpKind, string> = {
  ask: "신청 방법 물어보기",
  recommend: "추천서",
  "school-doc": "학교 서류",
};
export const isHelpKind = (x: unknown): x is HelpKind =>
  typeof x === "string" && (HELP_KINDS as readonly string[]).includes(x);

export const REQUEST_STATUSES = ["new", "doing", "done"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  new: "새 요청",
  doing: "돕는 중",
  done: "다 했어요",
};
export const isRequestStatus = (x: unknown): x is RequestStatus =>
  typeof x === "string" && (REQUEST_STATUSES as readonly string[]).includes(x);

/** 초대 코드·선생님 번호: 띄어쓰기·소문자는 봐준다. 글자·숫자·붙임표만, 4~24자. */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const c = raw.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z0-9-]{4,24}$/.test(c) ? c : null;
}

/** 학생이 적는 이름표. 선생님이 알아볼 짧은 별명이면 된다. */
export const NAME_TAG_MAX = 12;
export function cleanNameTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/[\p{Cc}<>]/gu, "").trim();
  // 숫자 7개 이상이면 전화번호·주민등록번호일 수 있어 받지 않는다
  return t && t.length <= NAME_TAG_MAX && (t.match(/\d/g)?.length ?? 0) < 7 ? t : null;
}

/* ── 신청 뒤 기록 ────────────────────────────────── */
export const NOT_YET_REASONS = ["docs", "parent", "time", "unsure", "other"] as const;
export type NotYetReason = (typeof NOT_YET_REASONS)[number];
export const NOT_YET_LABEL: Record<NotYetReason, string> = {
  docs: "서류 준비가 막혔어요",
  parent: "부모님 도움이 필요해요",
  time: "시간이 없거나 마감이 가까워요",
  unsure: "내가 되는지 헷갈려요",
  other: "다른 이유예요",
};
/** 이유마다 바로 해볼 수 있는 한 가지 */
export const NOT_YET_NEXT: Record<NotYetReason, string> = {
  docs: "학교 서류는 선생님께 부탁할 수 있어요. 「도움 받기」에서 요청해 보세요.",
  parent: "「도움 받기」에서 부모님께 링크를 보내보세요. 앱을 안 깔아도 열려요.",
  time: "오늘은 서류 하나만 챙겨도 돼요. 저장해 두면 마감 3일 전에 알림함에 보여요.",
  unsure: "선생님이나 청소년전화 1388에 물어보는 게 제일 정확해요.",
  other: "괜찮아요. 혼자 하기 어려우면 선생님께 편하게 물어보세요.",
};
export const isNotYetReason = (x: unknown): x is NotYetReason =>
  typeof x === "string" && (NOT_YET_REASONS as readonly string[]).includes(x);

/** 합계로만 세는 것들. DB 함수 count_outcome의 목록과 같아야 한다(시험이 본다). */
export const OUTCOME_KINDS = [
  ...NOT_YET_REASONS.map((r) => `not_yet_${r}` as const),
  "result_passed",
  "result_missed",
] as const;
export type OutcomeKind = (typeof OUTCOME_KINDS)[number];
export const isOutcomeKind = (x: unknown): x is OutcomeKind =>
  typeof x === "string" && (OUTCOME_KINDS as readonly string[]).includes(x);

/* ── 쓰면 안 되는 말 · 개인정보 ───────────────────── */

/** 절대규칙 1·3: 화면에 나가면 안 되는 말 */
const STIGMA = /저소득|지원\s*대상자|취약\s*계층|결손\s*가정|차상위|수급자|중위\s*소득|소득\s*인정액/;
/** 씨드온은 되는지 안 되는지 정해 주지 않는다 (절대규칙 2) */
const JUDGING = /자격이\s*(돼|되|있|없|안)|해당(돼요|됩니다|되세요)|받을 수 (있어요|없어요|있습니다|없습니다)|대상(이에요|입니다|이세요)/;
export const hasStigma = (s: string) => STIGMA.test(s);
export const isUnsafeAnswer = (s: string) => STIGMA.test(s) || JUDGING.test(s);

const RRN = /\d{6}\s*[-–]?\s*[1-8]\d{6}/;
const PHONE = /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;

/** 주민등록번호·휴대전화·이메일이 있으면 무엇이 있는지. 없으면 null */
export function findPii(text: string): string | null {
  if (RRN.test(text)) return "주민등록번호";
  if (PHONE.test(text)) return "휴대전화 번호";
  if (EMAIL.test(text)) return "이메일 주소";
  return null;
}
/** AI 회사로 보내기 전에 지운다 */
export function maskPii(text: string): string {
  return [RRN, PHONE, EMAIL].reduce((t, re) => t.replace(new RegExp(re.source, "g"), "○○○"), text);
}
