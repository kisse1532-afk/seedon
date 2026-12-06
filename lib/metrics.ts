/**
 * 시범 지표 — 이름 없이 숫자만 세는 규칙 (조각 6, 이슈 #117).
 *
 * 로드가 정한 시범 지표 셋:
 *   ① 알림 열람 비율   = 알림함에서 연 알림 수 ÷ 알림함에 생긴 알림 수
 *   ② 신청 자기보고 비율 = 「신청했어요」 누른 수 ÷ 공고 상세를 연 수
 *   ③ 계속 쓰겠다는 학교 수 = 로드가 관리자 화면에 직접 적는다(학교 이름 대신 「학교 A」)
 *
 * 어떻게 "누구인지" 없이 세나
 *  - 서버(metric_daily 표)에는 「날짜 · 무엇 · (공고) · 몇 번」 네 칸만 있다.
 *    학생 계정 id, 기기 번호, 접속 주소 같은 건 칸 자체가 없다.
 *  - 같은 사람이 여러 번 눌러도 한 번만 세는 건 **학생 폰이** 한다. 폰이 「이건 이미
 *    보냈어요」를 자기 안에만 적어 두고, 서버로는 「+1」만 보낸다. 그래서 서버는
 *    누가 보냈는지 모르고, 알 방법도 없다.
 *  - 학생이 끌 수 있다(ANON_COUNT_DEFAULT · 「신청했어요」 버튼 아래 스위치).
 *  - 관리자 화면에서 5보다 작은 숫자는 「5 미만」으로만 보인다(사람 짐작 방지).
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const METRICS = ["program_view", "applied", "alert_shown", "alert_opened"] as const;
export type MetricName = (typeof METRICS)[number];

/** 공고별로 세는 것. 나머지(알림)는 공고 없이 전체 숫자만 센다. */
export const PER_PROGRAM: readonly MetricName[] = ["program_view", "applied"];

export function isMetric(x: unknown): x is MetricName {
  return typeof x === "string" && (METRICS as readonly string[]).includes(x);
}

/* ── 학생이 끄고 켜는 스위치 ───────────────────────── */

export const ANON_COUNT_STORAGE_KEY = "seedon_anon_count_v1";
export const ANON_COUNT_CHANGE_EVENT = "seedon-anon-count-change";

/**
 * 아무것도 고르지 않은 학생의 기본값. **로드가 OK 요청서에서 정한다**
 * (work/app-build/slice6-ok-request.md 「로드가 정할 것」 1번).
 * 이 한 줄만 바꾸면 된다. 이미 켜거나 끈 학생의 선택은 그대로 남는다.
 */
export const ANON_COUNT_DEFAULT = true;

export function anonCountOn(raw: string | null, fallback: boolean = ANON_COUNT_DEFAULT): boolean {
  if (raw === "off") return false;
  if (raw === "on") return true;
  return fallback;
}

/* ── 폰이 「이미 보냈어요」를 기억하는 방법 ───────────────── */

export const SENT_STORAGE_KEY = "seedon_count_sent_v1";
/** 이만큼 지난 기억은 지운다. 폰 저장 공간이 끝없이 늘지 않게. */
export const SENT_KEEP_DAYS = 400;

/** 같은 것을 두 번 세지 않게 하는 열쇠. 이 열쇠는 폰에만 남고 서버로 가지 않는다. */
export function sentKey(metric: MetricName, day: string, programId: string | null, alertKey?: string): string {
  switch (metric) {
    case "program_view":
      return `view|${programId}|${day}`; // 같은 공고는 하루 한 번
    case "applied":
      return `applied|${programId}`; // 같은 공고는 한 번(껐다 켜도 다시 안 셈)
    case "alert_shown":
      return `shown|${alertKey}`; // 같은 알림은 한 번
    case "alert_opened":
      return `opened|${alertKey}`;
  }
}

type SentMap = Record<string, string>; // 열쇠 → 처음 보낸 날

export function parseSent(raw: string | null): SentMap {
  if (!raw) return {};
  try {
    const obj: unknown = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: SentMap = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && k.length <= 300) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);
}

/**
 * 보낼지 정한다. 보낸다면 폰에 남길 새 기억(nextRaw)도 같이 돌려준다.
 * 오래된 기억은 이때 지운다.
 */
export function planSend(
  raw: string | null,
  metric: MetricName,
  day: string,
  programId: string | null,
  alertKey?: string,
): { send: boolean; key: string; nextRaw: string } {
  const map = parseSent(raw);
  for (const [k, d] of Object.entries(map)) {
    if (dayDiff(day, d) > SENT_KEEP_DAYS) delete map[k];
  }
  const key = sentKey(metric, day, programId, alertKey);
  const send = !(key in map);
  if (send) map[key] = day;
  return { send, key, nextRaw: JSON.stringify(map) };
}

/**
 * 서버로 가는 내용 전부. **이 두 칸 말고는 아무것도 안 보낸다.**
 * 알림 숫자는 공고도 빼고 보낸다(어느 공고 알림인지도 안 남긴다).
 */
export function buildPayload(metric: MetricName, programId: string | null): { p_metric: MetricName; p_program_id: string | null } {
  return { p_metric: metric, p_program_id: PER_PROGRAM.includes(metric) ? programId : null };
}

/* ── 날짜 ───────────────────────────────────────── */

/** 한국 날짜 "YYYY-MM-DD" (DB 함수도 한국 날짜로 센다) */
export function kstDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

export function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
}

/* ── 관리자 화면에서 보여주는 법 ─────────────────────── */

/** 이보다 작은 숫자는 「5 미만」으로 가린다. 한두 명이면 누구인지 짐작될 수 있어서. */
export const SMALL_COUNT = 5;
export const SMALL_TEXT = "5 미만";

/** 0은 그대로(아무도 없음은 누구도 드러내지 않는다), 1~4는 「5 미만」. */
export function maskCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < SMALL_COUNT) return SMALL_TEXT;
  return n.toLocaleString("ko-KR");
}

/**
 * 비율. 위·아래 숫자 중 하나라도 5보다 작으면 비율도 안 보여준다
 * (3 ÷ 100 = 3%라고 쓰면 3이 드러나니까).
 */
export function ratioText(num: number, den: number): string {
  if (den < SMALL_COUNT || num < SMALL_COUNT) return "아직 숫자가 적어요";
  return `${Math.round((num / den) * 100)}%`;
}

export type MetricRow = { day: string; metric: string; program_id: string | null; count: number };

export type WeekTotals = { start: string; end: string } & Record<MetricName, number>;

/** 오늘을 포함한 최근 4주(28일)를 7일씩 묶는다. 오래된 주가 앞. */
export function weeklyTotals(rows: MetricRow[], today: string, weeks = 4): WeekTotals[] {
  const out: WeekTotals[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const end = shiftDay(today, -7 * w);
    const start = shiftDay(end, -6);
    const t = { start, end, program_view: 0, applied: 0, alert_shown: 0, alert_opened: 0 } as WeekTotals;
    for (const r of rows) {
      if (!isMetric(r.metric) || r.day < start || r.day > end) continue;
      t[r.metric] += Math.max(0, Number(r.count) || 0);
    }
    out.push(t);
  }
  return out;
}

/** 공고별 「신청했어요」·상세 열기 합계 (많은 순) */
export function perProgramTotals(rows: MetricRow[]): { program_id: string; applied: number; program_view: number }[] {
  const m = new Map<string, { program_id: string; applied: number; program_view: number }>();
  for (const r of rows) {
    if (!r.program_id || (r.metric !== "applied" && r.metric !== "program_view")) continue;
    const cur = m.get(r.program_id) ?? { program_id: r.program_id, applied: 0, program_view: 0 };
    cur[r.metric] += Math.max(0, Number(r.count) || 0);
    m.set(r.program_id, cur);
  }
  return [...m.values()].sort((a, b) => b.applied - a.applied || b.program_view - a.program_view);
}

/* ── ③ 학교 ─────────────────────────────────────── */

export const SCHOOL_STATUSES = ["trying", "continue", "stop"] as const;
export type SchoolStatus = (typeof SCHOOL_STATUSES)[number];
export const SCHOOL_STATUS_LABEL: Record<SchoolStatus, string> = {
  trying: "써 보는 중",
  continue: "계속 쓰겠대요",
  stop: "그만 쓴대요",
};

/** 별칭 검사. 학교 이름이 들어가지 않게 짧게만 받는다. 문제가 없으면 null */
export function schoolAliasProblem(alias: string): string | null {
  const a = alias.trim();
  if (!a) return "별칭을 적어 주세요. 예: 학교 A";
  if (a.length > 12) return "12자 안으로 적어 주세요. 학교 이름 대신 「학교 A」처럼요.";
  if (/(초등학교|중학교|고등학교|학교$|중$|고$|여중|여고|공고|상고)/.test(a.replace(/^학교\s*/, ""))) {
    return "학교 이름처럼 보여요. 「학교 A」 「학교 B」처럼 별칭만 적어 주세요.";
  }
  return null;
}
