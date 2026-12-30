/**
 * 시연판의 상태 하나. 학생·선생님·부모님·보고서 화면이 모두 이것을 읽는다 — 「전달」하는 코드가 없다.
 * 브라우저를 건드리지 않는 순수 함수만 둔다(저장은 lib/demo/store.ts, 시험은 scripts/test-demo.mjs).
 */
import { findPii, hasStigma } from "@/lib/demo/guard";
import { DOCS, PLAN_EXAMPLE, PLAN_MAX, letterDraft, type DocKey, type Plan } from "@/lib/demo/program";

export type Result = "selected" | "missed";
export type DemoState = {
  v: 1;
  /** 부모님 링크가 이 시연 것인지 맞춰 보는 무작위 글자. 개인정보가 아니다 */
  session: string;
  /** 시연하는 날(한국 시간). 마감일을 여기서 계산한다 */
  today: string;
  alertOpened: boolean;
  applicationStarted: boolean;
  /** 「교육급여 받고 있어요」 선택. 기본은 꺼짐, 학생 화면에서만 읽는다 */
  eduBenefit: boolean;
  studentDocs: DocKey[];
  plan: Plan;
  teacher: "none" | "requested" | "done";
  letter: string;
  schoolCheck: boolean;
  parent: "none" | "requested" | "done";
  parentDocs: DocKey[];
  submitted: boolean;
  result: Result | null;
};

export type DemoAction =
  | { type: "openAlert" }
  | { type: "startApplication" }
  | { type: "setEduBenefit"; on: boolean }
  | { type: "setPlan"; plan: Plan }
  | { type: "toggleStudentDoc"; key: DocKey }
  | { type: "askTeacher" }
  | { type: "askParent" }
  | { type: "draftLetter" }
  | { type: "setLetter"; text: string }
  | { type: "setSchoolCheck"; on: boolean }
  | { type: "teacherDone" }
  | { type: "toggleParentDoc"; key: DocKey }
  | { type: "parentDone"; confirmedByLink?: boolean }
  | { type: "submit" }
  | { type: "setResult"; result: Result };

const keysOf = (who: "student" | "teacher" | "parent") => DOCS.filter((d) => d.who === who).map((d) => d.key);
export const STUDENT_KEYS = keysOf("student");
export const TEACHER_KEYS = keysOf("teacher");
export const PARENT_KEYS = keysOf("parent");
export const TOTAL_DOCS = DOCS.length;
export const LETTER_MAX = 2000;

export const freshState = (session: string, today: string): DemoState => ({
  v: 1,
  session,
  today,
  alertOpened: false,
  applicationStarted: false,
  eduBenefit: false,
  studentDocs: [],
  plan: ["", "", ""],
  teacher: "none",
  letter: "",
  schoolCheck: false,
  parent: "none",
  parentDocs: [],
  submitted: false,
  result: null,
});

/** 계획서를 완료할 수 없는 이유. 없으면 null */
export function planProblem(plan: Plan): string | null {
  if (plan.some((l) => !l.trim())) return "세 줄을 모두 적어 주세요.";
  const pii = findPii(plan.join("\n"));
  if (pii) return `${pii}가 들어 있어요. 지우고 다시 눌러 주세요.`;
  if (hasStigma(plan.join("\n"))) return "집 형편을 나타내는 말은 안 적어도 돼요. 해보고 싶은 것만 적어 주세요.";
  return null;
}

/** 선생님이 완료할 수 없는 이유. 없으면 null */
export function letterProblem(letter: string): string | null {
  if (!letter.trim()) return "추천서 초안을 먼저 만들어 주세요.";
  const pii = findPii(letter);
  return pii ? `추천서에 ${pii}가 들어 있어요. 지우고 다시 눌러 주세요.` : null;
}

const flip = (list: DocKey[], key: DocKey) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

/** 조건이 안 맞는 행동은 받은 상태를 그대로 돌려준다. */
export function reduce(s: DemoState, a: DemoAction): DemoState {
  if (a.type === "setEduBenefit") return { ...s, eduBenefit: a.on };
  if (a.type === "setResult") return s.submitted ? { ...s, result: a.result } : s;
  // 신청을 마친 뒤에는 서류와 요청을 바꾸지 않는다
  if (s.submitted) return s;
  switch (a.type) {
    case "openAlert":
      return { ...s, alertOpened: true };
    case "startApplication":
      return { ...s, alertOpened: true, applicationStarted: true };
    case "setPlan":
      return !s.applicationStarted || s.studentDocs.includes("careerPlan") ? s : { ...s, plan: a.plan.map((l) => l.slice(0, PLAN_MAX)) as unknown as Plan };
    case "toggleStudentDoc": {
      if (!s.applicationStarted || !STUDENT_KEYS.includes(a.key)) return s;
      const on = s.studentDocs.includes(a.key);
      // 계획서는 선생님께 간 뒤에는 바꾸지 않는다 — 선생님이 본 것과 달라지면 안 된다
      if (a.key === "careerPlan" && (on ? s.teacher !== "none" : planProblem(s.plan) !== null)) return s;
      return { ...s, studentDocs: flip(s.studentDocs, a.key) };
    }
    case "askTeacher":
      return s.teacher === "none" && s.studentDocs.includes("careerPlan") ? { ...s, teacher: "requested" } : s;
    case "askParent":
      return s.applicationStarted && s.parent === "none" ? { ...s, parent: "requested" } : s;
    case "draftLetter":
      return s.teacher === "requested" ? { ...s, letter: letterDraft(s.plan) } : s;
    case "setLetter":
      return s.teacher === "requested" ? { ...s, letter: a.text.slice(0, LETTER_MAX) } : s;
    case "setSchoolCheck":
      return s.teacher === "requested" ? { ...s, schoolCheck: a.on } : s;
    case "teacherDone":
      return s.teacher === "requested" && s.schoolCheck && letterProblem(s.letter) === null ? { ...s, teacher: "done" } : s;
    case "toggleParentDoc":
      return s.parent === "requested" && PARENT_KEYS.includes(a.key) ? { ...s, parentDocs: flip(s.parentDocs, a.key) } : s;
    case "parentDone":
      if (s.parent !== "requested") return s;
      if (a.confirmedByLink) return { ...s, parent: "done", parentDocs: [...PARENT_KEYS] };
      return PARENT_KEYS.every((k) => s.parentDocs.includes(k)) ? { ...s, parent: "done" } : s;
    case "submit":
      return readyDocs(s).length === TOTAL_DOCS ? { ...s, submitted: true } : s;
  }
}

/* ── 계산해서 보여 주는 값 (저장하지 않는다) ── */

/** 준비가 끝난 서류. 선생님·부모님 것은 각자 「완료」를 눌러야 센다 */
export function readyDocs(s: DemoState): DocKey[] {
  return [...s.studentDocs, ...(s.teacher === "done" ? TEACHER_KEYS : []), ...(s.parent === "done" ? PARENT_KEYS : [])];
}

/** 선생님에게 보이는 요청. 학생이 요청하기 전에는 0건이고, 학생의 선택 설정은 싣지 않는다 */
export function teacherInbox(s: DemoState): { plan: Plan; letter: string; schoolCheck: boolean; done: boolean }[] {
  return s.teacher === "none" ? [] : [{ plan: s.plan, letter: s.letter, schoolCheck: s.schoolCheck, done: s.teacher === "done" }];
}

/** 역할 바의 진행 배지 */
export function stageLabel(s: DemoState): string {
  if (s.result) return s.result === "selected" ? "선정됐어요" : "이번엔 안 됐어요";
  if (s.submitted) return "신청 완료 · 결과 기다림";
  if (!s.applicationStarted) return s.alertOpened ? "안내 읽는 중" : "새 안내 도착";
  const n = readyDocs(s).length;
  const left = [s.teacher === "requested" && "선생님", s.parent === "requested" && "부모님"].filter(Boolean).join("·");
  if (n === TOTAL_DOCS) return `서류 ${n}/${TOTAL_DOCS} · 신청할 차례`;
  return `서류 ${n}/${TOTAL_DOCS}${left ? ` · ${left} 기다림` : ""}`;
}

export type RoleId = "student" | "teacher" | "parent" | "report";
export const ROLES: readonly { id: RoleId; label: string; href: string }[] = [
  { id: "student", label: "학생", href: "/demo/student" },
  { id: "teacher", label: "선생님", href: "/demo/teacher" },
  { id: "parent", label: "부모님", href: "/demo/parent" },
  { id: "report", label: "보고서", href: "/demo/report" },
];
export const roleName = (id: RoleId) => ROLES.find((r) => r.id === id)!.label;
export type Step = { role: RoleId; href: string; label: string };
const APPLY = "/demo/student/apply";
/** 다음에 할 일 한 가지 */
export function nextStep(s: DemoState): Step {
  if (!s.alertOpened) return { role: "student", href: "/demo/student", label: "새 안내 열기" };
  if (!s.applicationStarted) return { role: "student", href: "/demo/student/program", label: "신청 시작" };
  if (s.submitted) return s.result ? { role: "report", href: "/demo/report", label: "보고서 보기" } : { role: "student", href: APPLY, label: "결과 기록" };
  if (s.studentDocs.length < STUDENT_KEYS.length) return { role: "student", href: APPLY, label: "내 서류 준비" };
  if (s.teacher === "none" || s.parent === "none") return { role: "student", href: APPLY, label: "도움 요청" };
  if (s.teacher === "requested") return { role: "teacher", href: "/demo/teacher", label: "선생님 화면" };
  if (s.parent === "requested") return { role: "parent", href: "/demo/parent", label: "부모님 화면" };
  return { role: "student", href: APPLY, label: "신청 완료" };
}

/* ── 보고서 ── */

/** 가상 학교의 누적 시작값. 실제로 잰 숫자가 아니다. 12 + 8 + 21 = 41 */
const BASE = { shown: 240, opened: 149, started: 63, asked: 48, ready: 44, submitted: 41, selected: 12, missed: 8 } as const;
/** 멈춘 이유(가상). 가장 작은 2는 「5건 미만」이라 가려진다 */
export const STOP_REASONS = [
  { label: "서류 준비가 막혔어요", value: 9 },
  { label: "부모님 도움이 필요했어요", value: 6 },
  { label: "시간이 부족했어요", value: 5 },
  { label: "내가 되는지 헷갈렸어요", value: 2 },
] as const;

/** 이번 시연에서 일어난 일. 한 학생이라 칸마다 0 아니면 1이다 */
export function demoDelta(s: DemoState) {
  const n = (b: boolean) => (b ? 1 : 0);
  return {
    opened: n(s.alertOpened),
    started: n(s.applicationStarted),
    asked: n(s.teacher !== "none" || s.parent !== "none"),
    ready: n(readyDocs(s).length === TOTAL_DOCS),
    submitted: n(s.submitted),
    selected: n(s.result === "selected"),
    missed: n(s.result === "missed"),
  };
}
export function reportNumbers(s: DemoState) {
  const d = demoDelta(s);
  const submitted = BASE.submitted + d.submitted;
  const selected = BASE.selected + d.selected;
  const missed = BASE.missed + d.missed;
  return {
    shown: BASE.shown,
    opened: BASE.opened + d.opened,
    started: BASE.started + d.started,
    asked: BASE.asked + d.asked,
    ready: BASE.ready + d.ready,
    submitted,
    selected,
    missed,
    waiting: submitted - selected - missed,
  };
}

export const MIN_CELL = 5;
/** 5건 미만은 가린다(null). 한 칸만 가려지면 빼서 알 수 있으므로 다음으로 작은 칸도 가린다. 0은 그대로 */
export function maskGroup(values: readonly number[]): (number | null)[] {
  const out: (number | null)[] = values.map((n) => (n > 0 && n < MIN_CELL ? null : n));
  if (out.filter((v) => v === null).length === 1) {
    const rest = out.filter((v): v is number => v !== null && v > 0);
    if (rest.length) out[out.indexOf(Math.min(...rest))] = null;
  }
  return out;
}

/* ── 발표 장면으로 바로 가기: 실제 행동을 차례로 눌러 만든다 (생길 수 없는 상태가 안 나온다) ── */
const TO_REQUESTED: DemoAction[] = [
  { type: "openAlert" },
  { type: "startApplication" },
  { type: "setPlan", plan: PLAN_EXAMPLE },
  { type: "toggleStudentDoc", key: "applyForm" },
  { type: "toggleStudentDoc", key: "careerPlan" },
  { type: "askTeacher" },
  { type: "askParent" },
];
const TO_READY: DemoAction[] = [
  ...TO_REQUESTED,
  { type: "draftLetter" },
  { type: "setSchoolCheck", on: true },
  { type: "teacherDone" },
  ...PARENT_KEYS.map((key): DemoAction => ({ type: "toggleParentDoc", key })),
  { type: "parentDone" },
];
const TO_SUBMITTED: DemoAction[] = [...TO_READY, { type: "submit" }];
export const SCENES = [
  { id: "start", label: "처음 상태", href: "/demo/student", actions: [] as DemoAction[] },
  { id: "requested", label: "도움 요청 보냄", href: "/demo/teacher", actions: TO_REQUESTED },
  { id: "ready", label: "서류 6/6 완료", href: APPLY, actions: TO_READY },
  { id: "submitted", label: "신청 완료", href: APPLY, actions: TO_SUBMITTED },
  { id: "selected", label: "선정됨", href: APPLY, actions: [...TO_SUBMITTED, { type: "setResult", result: "selected" }] as DemoAction[] },
  { id: "missed", label: "선정 안 됨", href: APPLY, actions: [...TO_SUBMITTED, { type: "setResult", result: "missed" }] as DemoAction[] },
] as const;
export type SceneId = (typeof SCENES)[number]["id"];
export const sceneState = (id: SceneId, session: string, today: string) =>
  SCENES.find((x) => x.id === id)!.actions.reduce(reduce, freshState(session, today));

/* ── 저장된 값 읽기 ── */
const bool = (x: unknown) => x === true;
const oneOf = <T extends string>(x: unknown, list: readonly T[], or: T): T => (list.includes(x as T) ? (x as T) : or);

/** 저장된 글을 읽는다. 모양이 이상하거나 규칙에 어긋나는 상태면 null → 처음부터 시작한다 */
export function parseState(raw: string | null, today: string): DemoState | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (!o || o.v !== 1 || typeof o.session !== "string" || !/^[a-z0-9]{8}$/.test(o.session)) return null;
    const list = (x: unknown, allowed: DocKey[]) => (Array.isArray(x) ? allowed.filter((k) => x.includes(k)) : []);
    const plan = Array.isArray(o.plan) && o.plan.length === 3 && o.plan.every((l) => typeof l === "string") ? (o.plan as unknown as Plan) : null;
    if (!plan || typeof o.letter !== "string") return null;
    const s: DemoState = {
      v: 1,
      session: o.session,
      today, // 며칠 뒤에 다시 열어도 마감이 지나 있지 않게 늘 오늘로 맞춘다
      alertOpened: bool(o.alertOpened),
      applicationStarted: bool(o.applicationStarted),
      eduBenefit: bool(o.eduBenefit),
      studentDocs: list(o.studentDocs, STUDENT_KEYS),
      plan,
      teacher: oneOf(o.teacher, ["none", "requested", "done"] as const, "none"),
      letter: o.letter,
      schoolCheck: bool(o.schoolCheck),
      parent: oneOf(o.parent, ["none", "requested", "done"] as const, "none"),
      parentDocs: list(o.parentDocs, PARENT_KEYS),
      submitted: bool(o.submitted),
      result: o.result === "selected" || o.result === "missed" ? o.result : null,
    };
    if (s.submitted && readyDocs(s).length !== TOTAL_DOCS) return null;
    if (s.result && !s.submitted) return null;
    if (!s.applicationStarted && (readyDocs(s).length > 0 || s.teacher !== "none" || s.parent !== "none")) return null;
    if (s.applicationStarted && !s.alertOpened) return null;
    // 각 단계는 reduce()가 요구하는 앞 단계를 거쳐야만 생긴다
    if (s.plan.some((l) => l.length > PLAN_MAX) || s.letter.length > LETTER_MAX) return null;
    if (s.studentDocs.includes("careerPlan") && planProblem(s.plan)) return null;
    if (s.teacher !== "none" && !s.studentDocs.includes("careerPlan")) return null;
    if (s.teacher === "none" && (s.letter || s.schoolCheck)) return null;
    if (s.teacher === "done" && (!s.schoolCheck || letterProblem(s.letter))) return null;
    if (s.parent === "none" && s.parentDocs.length > 0) return null;
    if (s.parent === "done" && s.parentDocs.length !== PARENT_KEYS.length) return null;
    return s;
  } catch {
    return null;
  }
}
