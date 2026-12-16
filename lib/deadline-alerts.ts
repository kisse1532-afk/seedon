/**
 * 알림함 — 「마감 3일 전」 알림 (조각 3, 이슈 #115).
 *
 * 무엇을 알리나: 학생이 「신청했어요」를 눌렀거나 저장(관심 표시)한 공고의 마감이
 * 3일 안으로 다가오면 알림함에 한 줄이 생긴다. 웹 푸시·메일·문자는 아직 보내지 않는다
 * (조각 5). 학생이 씨드온을 열어야 본다.
 *
 * 알림은 두 군데서 생긴다.
 *  1) 이 폰에서: 「신청했어요」 표시는 이 폰에만 있으니(lib/applied-local.ts) 폰이
 *     직접 계산한다. 저장한 공고도 폰에 사본이 있어 같이 계산한다. 서버에 새로 보내는 건 없다.
 *  2) 서버에서: 하루 한 번 도는 작업(/api/cron/deadline-alerts, 지금은 꺼져 있음)이
 *     로그인 학생이 계정에 저장한 공고를 보고 alert_notifications 표에 적는다.
 *     나중에 웹 알림(조각 5)을 보낼 때 이 기록을 쓴다.
 *  같은 공고·같은 마감일 알림은 둘에서 겹쳐도 하나로 합친다.
 *
 * 문구 원칙: 제목은 「마감이 다가와요」(마감이 지났으면 「마감이 지났어요」).
 * 공고 이름은 **기본으로 숨기고** 「저장한 공모전·대회 공고」처럼 중립 문구를 쓴다.
 * 사람이 보고 괜찮다고 한 공고(아래 SAFE_TITLES)만 이름을 보인다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const REMIND_DAYS = 3;
/** 마감이 지난 알림을 며칠 더 보여줄지. 그 뒤엔 알림함에서 사라진다. */
export const KEEP_AFTER_DEADLINE_DAYS = 7;
/** 서버의 알림함 기록(alert_notifications)을 마감 뒤 며칠까지 갖고 있을지. 그 뒤 하루 작업이 지운다. */
export const RETAIN_AFTER_DEADLINE_DAYS = 30;

/** 이 날짜보다 마감이 이른 서버 기록은 지운다 (오늘 - 30일) */
export function retentionCutoff(today: string): string {
  return new Date(Date.parse(today) - RETAIN_AFTER_DEADLINE_DAYS * 86_400_000).toISOString().slice(0, 10);
}

export const ALERT_TITLE = "마감이 다가와요";
export const PASSED_TITLE = "마감이 지났어요";

export type AlertReason = "applied" | "saved";

/**
 * 알림함에 공고 이름을 그대로 보여도 되는 공고 — 허용 목록 (조각 3 검사 반영, 2026-12-06).
 *
 * 왜 허용 목록인가: 처음엔 "사정이 드러나는 말"을 정규식으로 걸러냈는데, 「가족돌봄」
 * 「미혼모」 「학교 밖」처럼 목록에 없는 말은 그대로 새어 나갔다(Codex P1). 알림은 옆 사람이
 * 볼 수 있는 화면이라, **기본은 이름을 숨기고**, 사람이 하나씩 보고 괜찮다고 한 것만 이름을 보인다.
 *
 * 기준: 이름만 보고 옆 사람이 "저 집은 형편이…"·"쟤 무슨 일 있나" 하고 짐작할 수 있으면 숨긴다.
 *   숨김: 돈·급여·생활장학금, 집·쉼터, 자립·가족돌봄·학교 밖·위기, 마음 건강 상담, 급식카드 등
 *   보임: 공모전·대회, 문화 체험, 누구나 쓰는 진로 검사·체험
 *   이름이 중립이어도 운영기관이 대상을 보호·가정 밖·경제적 어려움으로 안내하면 숨긴다
 *   (아는 사람은 이름으로 사정을 짐작한다 — 쉼표·미래꿈터·상상장학 등, PR #122 재검사)
 * 공고 id와 **이름이 둘 다 같을 때만** 보인다. 이름이 바뀌면 다시 보고 넣을 때까지 숨겨진다.
 * 새 공고도 여기 넣기 전에는 숨겨진다(안전한 쪽으로 틀린다).
 * 판정표: work/app-build/slice3-title-check.md
 * 2026-12-07: 판단이 갈리던 3개(청소년 방과후아카데미·삼성드림클래스·대학생청소년교육지원사업)는
 *   숨김으로 옮겼다. 「내 신청」 진행판이 쓰는 lib/safe-titles.ts와 **같은 목록**이어야 한다
 *   (시험 scripts/test-safe-titles.mjs가 둘이 같은지 본다). 고칠 땐 둘 다 고친다.
 */
export const SAFE_TITLES: Readonly<Record<string, string>> = {
  // 진로·취업
  "career-01": "꿈길 진로체험",
  "careernet-counsel-01": "커리어넷 진로상담",
  "careernet-test-01": "커리어넷 진로심리검사",
  "worknet-jobtest-01": "워크넷 직업심리검사",
  // 공모전·대회
  "contest-gangwon-volunteer-01": "2026년 강원 청소년자원봉사 및 우수활동대회",
  "contest-gyeonggi-volunteer-01": "2026년 제29회 경기도 청소년자원봉사대회",
  "contest-icm-comic-01": "2026 청소년 무예 만화 공모전",
  "contest-kosa-aisw-01": "대한민국 고등학생 AI·SW 개발 공모전",
  "contest-nammok-milal-01": "대한민국청소년밀알영상제",
  "contest-tk-enttech-01": "청소년 AI 영화·영상 공모전",
  "contest-ulsan-volunteer-01": "2026년 울산광역시 청소년자원봉사대회",
  "contest-youngsang-svm-01": "전국 중학생 작품 공모전",
  // 문화체험
  "arte-humancamp-01": "2026 청소년 인문캠프 <문문문>",
  "daegu-leathercraft-01": "꿈꿈가죽공예사 — 나만의 가죽지갑 만들기",
  "mmca-free-01": "국립현대미술관 만 24세 이하 무료 관람",
  "seoul-groupactivity-01": "서울시 청소년 그룹활동 지원사업",
  // 교육
  "eundtorak-mentor-01": "은뜨락멘토단 진로멘토링",
};

/** 허용 목록에 있어도 이런 말이 들어 있으면 숨긴다(목록을 잘못 고쳤을 때의 두 번째 안전장치). */
const REVEALING =
  /교육\s*급여|급여|소득|수급|차상위|취약|급식\s*카드|한부모|미혼|기초\s*생활|지원\s*대상|결손|보호\s*종료|자립|가족\s*돌봄|학교\s*밖|가정\s*밖|위기|쉼터|주거|학대|폭력|장애|정신|심리\s*상담|바우처|생활\s*장학/;

/** 이름을 숨길 때 붙여도 되는 분류. 주거·생활비·심리상담은 분류만으로도 짐작되니 안 붙인다. */
const SAFE_CATEGORY_LABEL: Readonly<Record<string, string>> = {
  education: "교육",
  career: "진로·취업",
  culture: "문화체험",
  contest: "공모전·대회",
};

/** 보여도 되는 이름이면 그 이름, 아니면 null */
export function safeTitle(p: { id: string; title: string }): string | null {
  const title = p.title.trim();
  if (!title || SAFE_TITLES[p.id] !== title || REVEALING.test(title)) return null;
  return title;
}

/** 이름을 숨길 때 쓰는 말: 「저장한 공모전·대회 공고」「신청한 공고」 */
export function neutralBody(reason: AlertReason, category?: string | null): string {
  const label = category ? SAFE_CATEGORY_LABEL[category] : undefined;
  return `${reason === "applied" ? "신청한" : "저장한"} ${label ? `${label} ` : ""}공고`;
}

/** 알림함 한 줄의 굵은 글자 */
export function displayBody(item: Pick<InboxItem, "safeTitle" | "reason" | "category">): string {
  return item.safeTitle ?? neutralBody(item.reason, item.category);
}

/** 알림함 한 줄의 제목 */
export function alertTitle(item: Pick<InboxItem, "deadline" | "kind">, today: string): string {
  if (item.kind === "result") return RESULT_TITLE;
  return item.deadline < today ? PASSED_TITLE : ALERT_TITLE;
}

export const REASON_TEXT: Record<AlertReason, string> = {
  applied: "「신청했어요」 표시한 공고예요. 접수가 잘 됐는지 한 번 더 확인해 보세요.",
  saved: "저장해 둔 공고예요. 신청하려면 마감 전에 해야 해요.",
};

export function kstToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

/** 마감까지 남은 날. 오늘이 마감이면 0, 지났으면 음수 */
export function daysLeft(deadline: string, today: string): number {
  return Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
}

/**
 * 시범 지표 ①(알림 열람 비율)에 넣는 알림인가 — 「생겼어요(alert_shown)」와 「열었어요(alert_opened)」가
 * **같은 조건**을 쓴다(검사 #126 P1). 아직 안 읽었고 마감이 안 지난 알림만.
 * 예전에는 열었어요만 조건 없이 세서, 마감 뒤에 처음 본 알림이 분자에만 들어가 비율이 부풀었다.
 */
export function countsForAlertMetric(item: { read: boolean; deadline: string; kind?: InboxKind }, today: string): boolean {
  // 결과 확인 알림은 지표 ①(마감 알림 열람 비율)에 넣지 않는다 — 분모·분자 모두 마감 알림만.
  if (item.kind === "result") return false;
  return !item.read && daysLeft(item.deadline, today) >= 0;
}

/** 오늘 「마감 3일 전」 알림을 만들 때인가: 마감이 오늘~3일 뒤 */
export function reminderDue(deadline: string | null | undefined, today: string): boolean {
  if (!deadline) return false;
  const left = daysLeft(deadline, today);
  return left >= 0 && left <= REMIND_DAYS;
}

/** 알림함에 아직 보여줄 것인가: 마감 3일 전부터 마감 뒤 7일까지 */
export function stillShown(deadline: string, today: string): boolean {
  const left = daysLeft(deadline, today);
  return left <= REMIND_DAYS && left >= -KEEP_AFTER_DEADLINE_DAYS;
}

/** 공고 한 건에서 알림에 필요한 것만 */
export type AlertProgram = {
  id: string;
  title: string;
  category?: string | null;
  apply_deadline?: string | null;
  status?: string | null;
  reopen_note?: string | null;
  /** 결과 발표일 (20261211 마이그레이션 적용 뒤에만 값이 온다) */
  result_date?: string | null;
};

/** deadline = 마감 알림(기본), result = 결과 확인 알림 (2026-12-11) */
export type InboxKind = "deadline" | "result";

export type InboxItem = {
  /** 공고 id + 마감일. 마감일이 바뀌면(다음 모집) 새 알림이 된다 */
  key: string;
  programId: string;
  deadline: string;
  /** 보여도 되는 이름(허용 목록). 없으면 화면이 중립 문구를 쓴다 */
  safeTitle: string | null;
  category: string | null;
  reason: AlertReason;
  read: boolean;
  /** 서버 알림이면 그 줄의 id(읽음 표시를 서버에도 남길 때 씀) */
  serverId?: string;
  /** 없으면 마감 알림. result면 deadline 칸에 결과 발표일이 들어 있다 */
  kind?: InboxKind;
};

export const alertKey = (programId: string, deadline: string) => `${programId}:${deadline}`;

/** 게시돼 있고 이번 회차가 안 끝난 공고만 알린다 */
function alertable(p: AlertProgram): p is AlertProgram & { apply_deadline: string } {
  if (!p.apply_deadline) return false;
  if (p.status && p.status !== "published") return false;
  if (p.reopen_note && p.reopen_note.trim()) return false;
  return true;
}

/**
 * 이 폰에서 만드는 알림.
 * appliedIds = 「신청했어요」 표시, savedIds = 저장(관심 표시). 둘 다면 「신청했어요」로 본다.
 * 처음 만드는 조건은 「마감 3일 안」이지만, 한 번 생긴 알림은 마감 뒤 7일까지 남겨 둔다
 * (폰을 마감 다음 날 처음 열어도 놓친 걸 알 수 있게).
 * 마감이 지난 알림은 「마감이 지났어요」로 보이고 처음부터 읽은 것으로 친다 — 마감 지난 공고를
 * 오늘 저장했을 때 안 읽은 「마감이 다가와요」가 새로 뜨면 안 되니까(검사 P2).
 */
export function buildDeviceAlerts(
  programs: AlertProgram[],
  appliedIds: Iterable<string>,
  savedIds: Iterable<string>,
  today: string,
  readKeys: Set<string> = new Set()
): InboxItem[] {
  const applied = new Set(appliedIds);
  const saved = new Set(savedIds);
  const out: InboxItem[] = [];
  for (const p of programs) {
    if (!applied.has(p.id) && !saved.has(p.id)) continue;
    if (!alertable(p) || !stillShown(p.apply_deadline, today)) continue;
    const key = alertKey(p.id, p.apply_deadline);
    out.push({
      key,
      programId: p.id,
      deadline: p.apply_deadline,
      safeTitle: safeTitle(p),
      category: p.category ?? null,
      reason: applied.has(p.id) ? "applied" : "saved",
      read: readKeys.has(key) || p.apply_deadline < today,
    });
  }
  return sortInbox(out, today);
}

/** 서버 alert_notifications 한 줄(공고와 같이 읽은 것) */
export type ServerAlertRow = {
  id: string;
  program_id: string;
  deadline: string;
  read_at: string | null;
  programs: AlertProgram | null;
};

/**
 * 서버 기록을 알림함 줄로. 공고를 지금 다시 보고, 내려갔거나 이번 회차가 끝났거나
 * 마감일이 바뀐 기록은 빼서 폰 계산과 같은 규칙을 따른다(바뀐 마감일은 폰 계산이 새로 잡는다).
 */
export function fromServerRows(rows: ServerAlertRow[], today: string, readKeys: Set<string> = new Set()): InboxItem[] {
  const out: InboxItem[] = [];
  for (const row of rows) {
    const p = row.programs;
    if (!p || !alertable(p) || p.apply_deadline !== row.deadline) continue;
    if (!stillShown(row.deadline, today)) continue;
    const key = alertKey(row.program_id, row.deadline);
    out.push({
      key,
      programId: row.program_id,
      deadline: row.deadline,
      safeTitle: safeTitle(p),
      category: p.category ?? null,
      reason: "saved",
      read: Boolean(row.read_at) || readKeys.has(key) || row.deadline < today,
      serverId: row.id,
    });
  }
  return out;
}

/** 폰 알림과 서버 알림을 합친다. 같은 공고·마감일은 하나로(읽음은 어느 한쪽이라도 읽었으면 읽음) */
export function mergeInbox(device: InboxItem[], server: InboxItem[], today: string): InboxItem[] {
  const byKey = new Map<string, InboxItem>();
  for (const item of [...server, ...device]) {
    const had = byKey.get(item.key);
    if (!had) {
      byKey.set(item.key, item);
      continue;
    }
    byKey.set(item.key, {
      ...had,
      reason: had.reason === "applied" || item.reason === "applied" ? "applied" : "saved",
      read: had.read || item.read,
      serverId: had.serverId ?? item.serverId,
    });
  }
  return sortInbox([...byKey.values()], today);
}

/**
 * 마감 안 지난 것 먼저 → 그 안에서 안 읽은 것 먼저 → 마감이 빠른 순. 지난 것은 최근에 지난 것부터.
 * 결과 확인 알림은 발표일이 지나도 「지난 것」으로 치지 않는다(발표일 당일·뒤에 보는 알림이라서).
 */
export function sortInbox(items: InboxItem[], today: string): InboxItem[] {
  const past = (i: InboxItem) => i.kind !== "result" && i.deadline < today;
  return [...items].sort((a, b) => {
    const ap = past(a);
    const bp = past(b);
    if (ap !== bp) return ap ? 1 : -1;
    if (a.read !== b.read) return a.read ? 1 : -1;
    const byDate = ap ? b.deadline.localeCompare(a.deadline) : a.deadline.localeCompare(b.deadline);
    return byDate || a.key.localeCompare(b.key);
  });
}

export const PASSED_TEXT = "마감이 지났어요. 다음 모집이 있는지 공고에서 확인해 보세요.";

/** 알림 아래 한 줄. 마감이 지났으면 그 말로 바꾼다 */
export function reasonLine(item: InboxItem, today: string): string {
  if (item.kind === "result") return item.deadline < today ? RESULT_PAST_TEXT : RESULT_TEXT;
  return item.deadline < today ? PASSED_TEXT : REASON_TEXT[item.reason];
}

/** 알림 오른쪽 위 작은 글자. 결과 확인 알림은 「결과 발표」 */
export function itemBadgeLabel(item: Pick<InboxItem, "deadline" | "kind">, today: string): string {
  if (item.kind === "result") return item.deadline === today ? "오늘 결과 발표" : "결과 발표";
  return ddayLabel(item.deadline, today);
}

/** 알림을 누르면 갈 곳. 결과 확인 알림은 결과를 남길 수 있는 「내 신청」으로 */
export function itemHref(item: Pick<InboxItem, "programId" | "kind">): string {
  return item.kind === "result" ? "/mypage/applications" : `/apply/${item.programId}`;
}

/* ── 결과 확인 알림 (기능 지도 I, 2026-12-11) ─────────────────
 * 공고에 결과 발표일(result_date)이 적혀 있으면, 그 공고를 냈다고 표시했고(「신청했어요」·냈어요·결과 기다림)
 * 아직 결과를 안 남긴 학생의 알림함에 발표일부터 14일 동안 한 줄이 생긴다.
 * **폰이 직접 계산한다.** 「신청했어요」·결과 기록이 폰에만 있어서 서버는 누가 냈는지 모른다.
 * 휴대폰 알림·메일·문자로는 보내지 않는다(꺼진 채). 학생이 씨드온을 열어야 본다.
 * 문구에는 붙었는지·떨어졌는지·사정을 짐작할 말을 쓰지 않는다. 공고 이름은 마감 알림과 같은 허용 목록만.
 */
export const RESULT_TITLE = "결과 나왔는지 확인해 보세요";
export const RESULT_TEXT = "오늘이 결과 발표일이에요. 기관 안내를 확인하고 「내 신청」에 결과를 남겨 두면 다음 할 일을 챙기기 쉬워요.";
/** 발표일 다음 날부터. 발표가 미뤄질 수도 있어서 「결과가 나왔어요」라고 단정하지 않는다 */
export const RESULT_PAST_TEXT = "결과 발표일이 지났어요. 기관 안내를 확인하고 「내 신청」에 결과를 남겨 두면 다음 할 일을 챙기기 쉬워요.";
/** 발표일 뒤 며칠까지 보여 줄지 */
export const RESULT_SHOW_DAYS = 14;

export const resultAlertKey = (programId: string, resultDate: string) => `result:${programId}:${resultDate}`;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 결과 발표일이 오늘~14일 전 사이인가 */
export function resultAlertDue(resultDate: string | null | undefined, today: string): boolean {
  if (!resultDate || !DATE_RE.test(resultDate)) return false;
  const left = daysLeft(resultDate, today);
  return left <= 0 && left >= -RESULT_SHOW_DAYS;
}

/**
 * 이 폰에서 만드는 결과 확인 알림.
 * submittedIds = 냈다고 표시한 공고(lib/tracker-local.ts submittedIds), resultIds = 이미 결과를 남긴 공고.
 */
export function buildResultAlerts(
  programs: AlertProgram[],
  submittedIds: Iterable<string>,
  resultIds: Iterable<string>,
  today: string,
  readKeys: Set<string> = new Set()
): InboxItem[] {
  const sent = new Set(submittedIds);
  const done = new Set(resultIds);
  const out: InboxItem[] = [];
  for (const p of programs) {
    if (!sent.has(p.id) || done.has(p.id)) continue;
    const date = p.result_date;
    if (!date || !resultAlertDue(date, today)) continue;
    const key = resultAlertKey(p.id, date);
    out.push({
      key,
      programId: p.id,
      deadline: date,
      safeTitle: safeTitle(p),
      category: p.category ?? null,
      reason: "applied",
      read: readKeys.has(key),
      kind: "result",
    });
  }
  return out;
}

/** D-day 글자. 0이면 「오늘 마감」, 지났으면 「마감됨」 */
export function ddayLabel(deadline: string, today: string): string {
  const left = daysLeft(deadline, today);
  if (left < 0) return "마감됨";
  if (left === 0) return "오늘 마감";
  return `D-${left}`;
}

/* ── 서버 작업이 쓰는 부분 ───────────────────────── */

export type BookmarkRow = { user_id: string; program_id: string };
export type NotificationRow = { user_id: string; program_id: string; deadline: string; kind: "deadline" };

/**
 * 하루 작업이 만들 줄. 마감이 오늘~3일 뒤인 공고를 저장한 학생 한 명당 한 줄.
 * 같은 학생·공고·마감일은 DB의 unique 조건이 한 번으로 막는다(작업이 두 번 돌아도 안전).
 */
export function planDeadlineRows(programs: AlertProgram[], bookmarks: BookmarkRow[], today: string): NotificationRow[] {
  const due = new Map<string, string>();
  for (const p of programs) {
    if (alertable(p) && reminderDue(p.apply_deadline, today)) due.set(p.id, p.apply_deadline);
  }
  const seen = new Set<string>();
  const rows: NotificationRow[] = [];
  for (const b of bookmarks) {
    const deadline = due.get(b.program_id);
    if (!deadline) continue;
    const k = `${b.user_id}:${b.program_id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push({ user_id: b.user_id, program_id: b.program_id, deadline, kind: "deadline" });
  }
  return rows;
}

/* ── 읽음 표시(폰에 남기는 것) ───────────────────────── */

export const READ_STORAGE_KEY = "seedon_alert_read_v1";
const READ_KEEP = 300;

export function parseReadKeys(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 240));
  } catch {
    return new Set();
  }
}

/** 읽은 열쇠를 더한 뒤 저장할 글. 너무 많아지지 않게 최근 것만 남긴다 */
export function addReadKey(raw: string | null, key: string): string {
  const keys = [...parseReadKeys(raw)].filter((k) => k !== key);
  keys.push(key);
  return JSON.stringify(keys.slice(-READ_KEEP));
}
