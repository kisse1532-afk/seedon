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
 * 문구 원칙: 제목은 늘 「마감이 다가와요」. 본문은 공고 이름인데, 이름에 집안 사정이나
 * 교육급여가 드러나는 말이 있으면 이름 대신 중립 문구를 쓴다(lock screen에도 같은 원칙).
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const REMIND_DAYS = 3;
/** 마감이 지난 알림을 며칠 더 보여줄지. 그 뒤엔 알림함에서 사라진다. */
export const KEEP_AFTER_DEADLINE_DAYS = 7;

export const ALERT_TITLE = "마감이 다가와요";
export const NEUTRAL_BODY = "눌러서 어떤 공고인지 확인해 보세요";

const REVEALING =
  /교육\s*급여|소득|수급|차상위|취약\s*계층|급식\s*카드|한부모|기초\s*생활|지원\s*대상|저소득|결손|보호\s*종료|자립\s*준비|위기|쉼터|학대|가정\s*폭력|장애/;

/** 알림함에 보일 본문. 이름에 사정이 드러나는 말이 있으면 이름을 빼고 중립 문구로. */
export function alertBody(programTitle: string): string {
  const title = programTitle.trim();
  return !title || REVEALING.test(title) ? NEUTRAL_BODY : title;
}

export type AlertReason = "applied" | "saved";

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
  apply_deadline?: string | null;
  status?: string | null;
  reopen_note?: string | null;
};

export type InboxItem = {
  /** 공고 id + 마감일. 마감일이 바뀌면(다음 모집) 새 알림이 된다 */
  key: string;
  programId: string;
  deadline: string;
  body: string;
  reason: AlertReason;
  read: boolean;
  /** 서버 알림이면 그 줄의 id(읽음 표시를 서버에도 남길 때 씀) */
  serverId?: string;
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
      body: alertBody(p.title),
      reason: applied.has(p.id) ? "applied" : "saved",
      read: readKeys.has(key),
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

export function fromServerRows(rows: ServerAlertRow[], today: string, readKeys: Set<string> = new Set()): InboxItem[] {
  const out: InboxItem[] = [];
  for (const row of rows) {
    const p = row.programs;
    if (!p || (p.status && p.status !== "published")) continue;
    if (!stillShown(row.deadline, today)) continue;
    const key = alertKey(row.program_id, row.deadline);
    out.push({
      key,
      programId: row.program_id,
      deadline: row.deadline,
      body: alertBody(p.title),
      reason: "saved",
      read: Boolean(row.read_at) || readKeys.has(key),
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

/** 마감 안 지난 것 먼저 → 그 안에서 안 읽은 것 먼저 → 마감이 빠른 순. 지난 것은 최근에 지난 것부터 */
export function sortInbox(items: InboxItem[], today: string): InboxItem[] {
  return [...items].sort((a, b) => {
    const ap = a.deadline < today;
    const bp = b.deadline < today;
    if (ap !== bp) return ap ? 1 : -1;
    if (a.read !== b.read) return a.read ? 1 : -1;
    const byDate = ap ? b.deadline.localeCompare(a.deadline) : a.deadline.localeCompare(b.deadline);
    return byDate || a.key.localeCompare(b.key);
  });
}

export const PASSED_TEXT = "마감이 지났어요. 다음 모집이 있는지 공고에서 확인해 보세요.";

/** 알림 아래 한 줄. 마감이 지났으면 그 말로 바꾼다 */
export function reasonLine(item: InboxItem, today: string): string {
  return item.deadline < today ? PASSED_TEXT : REASON_TEXT[item.reason];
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
