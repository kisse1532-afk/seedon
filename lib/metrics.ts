/**
 * 시범 지표 — 이름 없이 숫자만 세는 규칙 (조각 6, 이슈 #117).
 *
 * 로드가 정한 시범 지표 셋:
 *   ① 알림 열람 비율   = 알림함에서 연 알림 수 ÷ 알림함에 생긴 알림 수
 *   ② 신청 자기보고 비율 = 「신청했어요」 누른 수 ÷ 공고 상세를 연 수
 *   ③ 계속 쓰겠다는 학교 수 = 로드가 관리자 화면에 직접 적는다(학교 이름 대신 「학교 A」)
 *   + 합격 기록 수(result_passed, 2026-12-11) = 「내 신청」에서 결과를 「붙었어요」로 고른 수.
 *     공고·사람 없이 날짜별 합계만. 「아쉽게 안 됐어요」는 세지 않는다.
 *
 * 누구를 세나 (로드 결정 2026.12.07)
 *  - **로그인한 학생만** 센다. 로그인 안 한 화면은 아무것도 보내지 않는다(lib/metrics-client.ts).
 *    서버(app/api/metric)가 로그인을 확인한 뒤에만 +1 한다. 운영자 계정은 DB 함수가 뺀다.
 *  - 같은 학생·같은 무엇·같은 공고는 **하루 한 번**. 서버 DB 함수가 그날만 쓰는 비밀 소금으로
 *    만든 가림값(hmac)으로 막고, 날이 바뀌면 소금과 가림값을 지운다. 계정 id는 어느 표에도 남지 않는다.
 *    단, 합격 기록(result_passed)은 가림값도 만들지 않는다(검사 #136 P1). 중복은 폰의 기억으로만 막아서
 *    숫자가 실제보다 커질 수 있다.
 *  - 폰도 「이미 보냈어요」를 기억해 같은 요청을 다시 보내지 않는다(서버 부담 줄이기).
 *
 * 어떻게 "누구인지" 없이 모으나
 *  - 합계 표(metric_daily)에는 「날짜 · 무엇 · (공고) · 몇 번」 네 칸만 있다.
 *    학생 계정 id, 기기 번호, 접속 주소 같은 건 칸 자체가 없다.
 *  - 학생이 끌 수 있다(ANON_COUNT_DEFAULT · 「신청했어요」 버튼 아래 스위치, 로그인했을 때만 보임).
 *  - 관리자 화면에서 5보다 작은 숫자는 「5 미만」으로만 보인다(사람 짐작 방지).
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const METRICS = ["program_view", "applied", "alert_shown", "alert_opened", "result_passed"] as const;
export type MetricName = (typeof METRICS)[number];

/** 공고별로 세는 것. 나머지(알림)는 공고 없이 전체 숫자만 센다. */
export const PER_PROGRAM: readonly MetricName[] = ["program_view", "applied"];

/**
 * 공고 id를 **서버로 아예 보내지 않는** 숫자 (검사 #136 P1).
 * 합격 기록은 어느 공고에 붙었는지가 사정을 드러낼 수 있어서 공고를 보내지 않고, DB 함수는 계정에서 나온 값
 * (하루 중복 막기 가림값 포함)도 쓰지 않는다. 같은 공고를 두 번 세지 않는 건 폰의 기억(sentKey)만 한다.
 */
export const NO_PROGRAM_SENT: readonly MetricName[] = ["result_passed"];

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
    case "result_passed":
      // 같은 공고는 한 번(바꿨다 다시 골라도 다시 안 셈). 공고 id는 이 폰의 기억(alertKey)에만 쓰고
      // 서버로는 보내지 않는다(검사 #136 P1 — 학생 계정과 공고가 이어지지 않게).
      return `passed|${alertKey}`;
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

/** 「내 신청」에서 기록을 지울 때 합격을 보냈다는 기억도 지운다(검사 #136 P2). programId가 null이면 모든 공고. */
export function forgetPassed(raw: string | null, programId: string | null): string {
  const map = parseSent(raw);
  for (const key of Object.keys(map)) {
    if (programId === null ? key.startsWith("passed|") : key === `passed|${programId}`) delete map[key];
  }
  return JSON.stringify(map);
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

/* ── 서버로 보내는 길 (검사 반영 #126) ─────────────────── */

/**
 * 「+1」을 받는 씨드온 서버 주소. 브라우저는 Supabase를 직접 부르지 않는다.
 *  - 로그인에 쓰는 Supabase 연결로 부르면 학생 계정 열쇠(토큰)가 저절로 붙는다(검사 P1).
 *  - DB 함수를 공개로 열어 두면 아무나 숫자를 부풀릴 수 있다(검사 P1).
 * 그래서 씨드온 서버(app/api/metric)가 받아서 검사한 뒤 서버 키로만 +1 한다.
 */
export const METRIC_ENDPOINT = "/api/metric";

/** 요청 한 번의 최대 크기(글자). 이보다 크면 서버가 읽지도 않고 거절한다. */
export const METRIC_BODY_MAX = 300;

/**
 * 브라우저가 보내는 요청 모양 전부 (로드 결정 2026.12.07: 로그인한 학생만 센다).
 * 로그인 확인에 쓰는 열쇠(Authorization)는 **씨드온 서버(/api/metric)로만** 간다. 서버는 그걸로
 * 로그인을 확인만 하고, 계정 id를 합계 표에 남기지 않는다. 쿠키·이전 화면 주소는 붙이지 않는다.
 */
export function metricRequestInit(metric: MetricName, programId: string | null, accessToken: string): {
  method: "POST";
  headers: Record<string, string>;
  body: string;
  credentials: "omit";
  referrerPolicy: "no-referrer";
  cache: "no-store";
  keepalive: true;
} {
  return {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(buildPayload(metric, programId)),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    keepalive: true,
  };
}

/** 공고 id로 받아들이는 모양. 실제로 게시 중인 공고인지는 DB 함수가 한 번 더 본다. */
const PROGRAM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;

/**
 * 서버가 받은 요청을 검사한다. 이상하면 null(= 안 센다).
 *  - 칸은 p_metric · p_program_id 둘뿐. 다른 칸(횟수·날짜·계정 등)이 하나라도 있으면 거절
 *  - 허용된 숫자 이름(METRICS) 중 하나만
 *  - 공고 숫자는 공고 id 모양이어야 한다. 알림 숫자의 공고는 없어도 되고, 오면 하루 중복 막기에만 쓴다
 *    (DB 함수가 합계 표에는 null로 남긴다)
 *  - 한 번 요청은 언제나 +1. 몇을 더할지는 보내는 쪽이 정할 수 없다
 */
export function parseMetricRequest(text: string): { p_metric: MetricName; p_program_id: string | null } | null {
  if (typeof text !== "string" || text.length === 0 || text.length > METRIC_BODY_MAX) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(text);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  const keys = Object.keys(rec);
  if (keys.some((k) => k !== "p_metric" && k !== "p_program_id")) return null;
  if (!isMetric(rec.p_metric)) return null;
  const metric = rec.p_metric;
  const pid = rec.p_program_id ?? null;
  if (PER_PROGRAM.includes(metric)) {
    if (typeof pid !== "string" || !PROGRAM_ID_RE.test(pid)) return null;
    return { p_metric: metric, p_program_id: pid };
  }
  if (pid === null) return { p_metric: metric, p_program_id: null };
  // 공고를 보내면 안 되는 숫자에 공고가 붙어 오면 요청째 거절한다(조용히 버리지 않고 — 잘못 보낸 걸 드러나게)
  if (NO_PROGRAM_SENT.includes(metric)) return null;
  if (typeof pid !== "string" || !PROGRAM_ID_RE.test(pid)) return null;
  return { p_metric: metric, p_program_id: pid };
}

/**
 * 짧은 시간에 너무 많이 보내는 계정을 멈춘다(부풀리기 줄이기). 서버 메모리에만 있고 1분마다 비운다.
 * 계정 id는 그대로 담지 않고 서버가 켜질 때 정한 무작위 글자와 섞은 값(되돌릴 수 없음)으로만 센다.
 * 접속 주소(IP)는 읽지 않는다(2026.12.07부터).
 */
export class RateWindow {
  private start = 0;
  private total = 0;
  private perKey = new Map<string, number>();
  readonly perKeyMax: number;
  readonly totalMax: number;
  readonly windowMs: number;
  constructor(perKeyMax: number, totalMax: number, windowMs: number = 60_000) {
    this.perKeyMax = perKeyMax;
    this.totalMax = totalMax;
    this.windowMs = windowMs;
  }
  allow(key: string, nowMs: number): boolean {
    if (nowMs - this.start >= this.windowMs) {
      this.start = nowMs;
      this.total = 0;
      this.perKey.clear();
    }
    const used = this.perKey.get(key) ?? 0;
    if (used >= this.perKeyMax || this.total >= this.totalMax) return false;
    this.perKey.set(key, used + 1);
    this.total += 1;
    return true;
  }
}

/** 한 계정이 1분에 보낼 수 있는 수, 서버 한 대가 1분에 받는 수 */
export const RATE_PER_KEY_PER_MIN = 60;
export const RATE_TOTAL_PER_MIN = 1200;

/**
 * DB 함수의 하루 상한(한 줄 = 하루·숫자 종류·공고). 여기에 닿은 날은 관리자 화면이 「부풀리기 의심」으로 표시한다.
 * 시범 규모(학교 몇 곳)에서 진짜로는 닿을 수 없는 크기. SQL(20261209_pilot_metrics.sql)과 같은 값이어야 한다.
 */
export const DAILY_CAP: Record<MetricName, number> = {
  program_view: 1000,
  applied: 300,
  alert_shown: 3000,
  alert_opened: 3000,
  result_passed: 300,
};

/** 상한에 닿은 날(오래된 순). 그날 숫자는 빼고 보는 게 낫다. */
export function suspiciousDays(rows: MetricRow[]): string[] {
  const days = new Set<string>();
  for (const r of rows) {
    if (isMetric(r.metric) && Number(r.count) >= DAILY_CAP[r.metric]) days.add(r.day);
  }
  return [...days].sort();
}

/* ── 학생 스위치 문구 (검사 반영 #126 P1) ───────────────── */

/**
 * 같은 공고 화면에는 원래 있던 「공고를 본 기록」(TrackPageView·TrackedLink, 처리방침 「앱을 쓰는 동안」)이
 * 따로 돌아간다. 이 스위치는 **이번에 더한 이름 없는 숫자만** 끈다. 그래서 문구도 그만큼만 말한다.
 * (「아무 숫자도 안 가요」라고 쓰면 실제보다 많이 꺼진다고 믿게 된다.)
 */
export const SWITCH_TEXT = {
  on: "로그인한 학생이 누른 「신청 1건」 같은 숫자를 날짜별 합계로만 모아요. 합계에는 누가 눌렀는지 안 남아요.",
  off: "숫자 보태기를 껐어요. 공고를 열어 본 기록은 이 스위치와 따로 남아요(로그인했으면 계정에 붙어요).",
  loggedOut: "로그인하지 않았으면 씨드온은 이 숫자를 세지 않아요.",
} as const;

/**
 * 서버로 가는 내용 전부. **이 두 칸 말고는 아무것도 안 보낸다.**
 * 알림 숫자의 공고는 같은 학생의 같은 알림을 하루 한 번만 세는 데만 쓰고, 합계 표에는 남기지 않는다.
 */
export function buildPayload(metric: MetricName, programId: string | null): { p_metric: MetricName; p_program_id: string | null } {
  // 합격 숫자(result_passed)는 공고 없이 숫자만 — 부르는 쪽이 실수로 넘겨도 버린다(검사 #136 P1)
  if (NO_PROGRAM_SENT.includes(metric)) return { p_metric: metric, p_program_id: null };
  return { p_metric: metric, p_program_id: programId };
}

/**
 * 이 계정을 세도 되나 — **로그인한 학생만** (로드 결정 2026.12.07, 검사 #126 P1).
 * 서버(app/api/metric)가 서버 키로 user_profiles를 읽어 넘긴다. 나이 확인(lib/age.ts checkAge)은 서버가 먼저 해서 ageOk로 준다.
 *  - 회원 정보가 없거나(프로필 없음) 역할을 안 골랐으면 안 센다
 *  - 어른 계정(선생님·보호자 등, role='adult')은 안 센다
 *  - 청소년이어도 몇 년생인지 없거나 만 14세 확인이 안 되면 안 센다
 *  - 운영자 계정(is_internal)은 안 센다(DB 함수도 한 번 더 뺀다)
 */
export type CountableProfile = { role: string | null; birth_year: number | null; is_internal: boolean | null } | null;

export function isCountableStudent(profile: CountableProfile, ageOk: boolean): boolean {
  if (!profile) return false;
  if (profile.role !== "youth") return false;
  if (!profile.birth_year) return false;
  if (profile.is_internal) return false;
  return ageOk;
}

/** 「Authorization: Bearer 열쇠」에서 열쇠만. 모양이 이상하면 null */
export function parseBearer(header: string | null): string | null {
  if (!header) return null;
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(header.trim());
  return m ? m[1] : null;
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

/** 단위를 붙여 읽을 때: 「0건」 「5건 미만」 「12건」 */
export function maskCountWithUnit(n: number, unit: string): string {
  const shown = maskCount(n);
  return shown === SMALL_TEXT ? `${SMALL_COUNT}${unit} 미만` : `${shown}${unit}`;
}

/** 10 단위 어림. 1~4는 여전히 「5 미만」 */
export function roundCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n < SMALL_COUNT) return SMALL_TEXT;
  return `약 ${Math.max(10, Math.round(n / 10) * 10).toLocaleString("ko-KR")}`;
}

/**
 * 비율. 위·아래 숫자 중 하나라도 5보다 작으면 비율도 안 보여준다
 * (3 ÷ 100 = 3%라고 쓰면 3이 드러나니까). rounded면 10% 단위로 어림한다.
 */
export function ratioText(num: number, den: number, rounded: boolean = false): string {
  if (den < SMALL_COUNT || num < SMALL_COUNT) return "아직 숫자가 적어요";
  if (rounded) return `약 ${Math.round((num / den) * 10) * 10}%`;
  return `${Math.round((num / den) * 100)}%`;
}

export type CountFormat = { rounded: boolean; count: (n: number) => string };

/**
 * 화면에 4주 합계 하나만 보여주고 주별·공고별 칸이 없는 숫자. 빼 볼 칸이 없으니 어림하지 않고 1~4만 가린다.
 * 나중에 주별 칸을 만들면 여기서 빼야 한다.
 */
export const NO_BREAKDOWN: readonly MetricName[] = ["result_passed"];

/**
 * 지표마다 숫자를 어떻게 보여줄지 정한다 (검사 반영 #126 P2 — 빼기로 가림 풀기 막기).
 *
 * 한 지표의 숫자는 화면에 두 번 쪼개져 나온다: 주별 4칸, 공고별 목록. 그리고 위 칸에 합계.
 * 1~4만 「5 미만」으로 가리면, 합계에서 나머지 칸을 빼거나(56 − 10 − 18 − 26 = 2)
 * 주별 합과 공고별 합을 맞대 보면 가린 칸이 그대로 나온다.
 * 그래서 그 지표에 가린 칸이 **하나라도** 있으면, 그 지표의 숫자는 합계·주별·공고별 모두 10 단위로 어림한다.
 * 가린 칸이 없으면 지금처럼 정확한 숫자를 보여준다.
 */
export function metricFormats(rows: MetricRow[], weeks: WeekTotals[]): Record<MetricName, CountFormat> {
  const programs = perProgramTotals(rows);
  const out = {} as Record<MetricName, CountFormat>;
  for (const m of METRICS) {
    const parts = NO_BREAKDOWN.includes(m) ? [] : weeks.map((w) => w[m]);
    if (m === "applied" || m === "program_view") for (const p of programs) parts.push(p[m]);
    const rounded = parts.some((n) => n > 0 && n < SMALL_COUNT);
    out[m] = { rounded, count: rounded ? roundCount : maskCount };
  }
  return out;
}

export type MetricRow = { day: string; metric: string; program_id: string | null; count: number };

export type WeekTotals = { start: string; end: string } & Record<MetricName, number>;

/** 오늘을 포함한 최근 4주(28일)를 7일씩 묶는다. 오래된 주가 앞. */
export function weeklyTotals(rows: MetricRow[], today: string, weeks = 4): WeekTotals[] {
  const out: WeekTotals[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const end = shiftDay(today, -7 * w);
    const start = shiftDay(end, -6);
    const t = { start, end, program_view: 0, applied: 0, alert_shown: 0, alert_opened: 0, result_passed: 0 } as WeekTotals;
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
