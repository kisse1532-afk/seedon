/**
 * 알림함 — 브라우저에서 읽고 읽음 표시하기 (규칙은 lib/deadline-alerts.ts).
 *
 * - 이 폰의 「신청했어요」 표시와 저장한 공고로 「마감 3일 전」 알림을 바로 계산한다.
 *   서버로 새로 보내는 건 없다.
 * - 냈다고 표시한 공고에 결과 발표일이 적혀 있으면 「결과 나왔는지 확인해 보세요」도 이 폰이 계산한다
 *   (2026-12-11). 결과 기록은 이 폰에만 있어서 서버는 모른다. 휴대폰 알림으로는 안 보낸다.
 * - 로그인했으면 서버 알림(alert_notifications, 본인 것만 — RLS)도 읽어 합친다.
 *   표가 아직 없거나(SQL 적용 전) 읽기에 실패하면 서버 쪽만 조용히 빼고 보여준다.
 */
import { supabase } from "@/lib/supabase";
import { loadBookmarks } from "@/lib/bookmarks";
import { fetchProgramsByIds } from "@/lib/queries";
import { parseApplied, readAppliedRaw } from "@/lib/applied-local";
import { countOnceQuietly } from "@/lib/metrics-client";
import { parseTracker, readTrackerRaw, resultIds, submittedIds } from "@/lib/tracker-local";
import {
  KEEP_AFTER_DEADLINE_DAYS,
  READ_STORAGE_KEY,
  REMIND_DAYS,
  addReadKey,
  buildDeviceAlerts,
  buildResultAlerts,
  countsForAlertMetric,
  fromServerRows,
  kstToday,
  mergeInbox,
  parseReadKeys,
  type InboxItem,
  type ServerAlertRow,
} from "@/lib/deadline-alerts";

export const INBOX_CHANGE_EVENT = "seedon-inbox-change";

function readRaw(): string | null {
  try {
    return localStorage.getItem(READ_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function loadServerRows(): Promise<ServerAlertRow[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  // 알림함에 보일 수 있는 날짜(마감 7일 지남 ~ 3일 남음)만 DB에서 먼저 거른다.
  // 안 그러면 지난 기록이 쌓였을 때 최근 알림이 목록 밖으로 밀려난다(검사 P2).
  const today = kstToday();
  const shift = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("alert_notifications")
    .select("id, program_id, deadline, read_at, programs(id, title, category, apply_deadline, status, reopen_note)")
    .gte("deadline", shift(-KEEP_AFTER_DEADLINE_DAYS))
    .lte("deadline", shift(REMIND_DAYS))
    .order("deadline", { ascending: true })
    .limit(200);
  if (error || !data) return [];
  return data as unknown as ServerAlertRow[];
}

/** 알림 목록과 함께, 빈 알림함 안내를 사실대로 쓰는 데 필요한 수 (검사 #130 P2). */
export type InboxResult = {
  items: InboxItem[];
  /** 이 폰·계정에서 챙기는(저장·「신청했어요」) 공고 수 */
  tracked: number;
  /** 그중 공고 정보를 못 불러온 수 — 내려간 공고이거나 인터넷이 끊겼을 때 */
  missing: number;
};

export async function loadInbox(now: Date = new Date()): Promise<InboxItem[]> {
  return (await loadInboxWithMeta(now)).items;
}

export async function loadInboxWithMeta(now: Date = new Date()): Promise<InboxResult> {
  const today = kstToday(now);
  const readKeys = parseReadKeys(readRaw());
  const appliedIds = parseApplied(readAppliedRaw()).map((m) => m.id);
  const tracker = parseTracker(readTrackerRaw());
  const sentIds = submittedIds(appliedIds, tracker);
  const [savedIds, serverRows] = await Promise.all([loadBookmarks(), loadServerRows().catch(() => [])]);
  const ids = [...new Set([...appliedIds, ...savedIds])];
  const programs = await fetchProgramsByIds([...new Set([...ids, ...sentIds])]);
  const device = [
    ...buildDeviceAlerts(programs, appliedIds, savedIds, today, readKeys),
    ...buildResultAlerts(programs, sentIds, resultIds(tracker), today, readKeys),
  ];
  const server = fromServerRows(serverRows, today, readKeys);
  const items = mergeInbox(device, server, today);
  // 시범 지표 ①의 아래 숫자: 「알림이 생겼어요 +1」. 로그인한 학생만, 같은 알림은 한 번.
  // 공고 id는 하루 중복 막기에만 쓰고 합계에는 안 남는다(lib/metrics.ts). 이미 읽었거나 마감이 지난 알림은 세지 않는다.
  // 「열었어요」(markRead)도 같은 조건(countsForAlertMetric)으로만 센다 — 분모·분자 기준을 맞춘다.
  for (const item of items) {
    if (countsForAlertMetric(item, today)) countOnceQuietly("alert_shown", item.programId, item.key);
  }
  const found = new Set(programs.map((p) => p.id));
  return { items, tracked: ids.length, missing: ids.filter((id) => !found.has(id)).length };
}

/** 읽음 표시. 폰에 먼저 남기고, 서버 알림이면 서버에도 남긴다(실패해도 폰 표시는 유지). */
export async function markRead(item: InboxItem, now: Date = new Date()): Promise<void> {
  // 시범 지표 ①의 위 숫자: 「알림을 열었어요 +1」 (로그인한 학생만, 합계에는 공고·사람 없이)
  // 「생겼어요」와 같은 조건 — 이미 읽었거나 마감이 지난 알림을 눌러도 세지 않는다(검사 #126 P1).
  if (countsForAlertMetric(item, kstToday(now))) countOnceQuietly("alert_opened", item.programId, item.key);
  try {
    localStorage.setItem(READ_STORAGE_KEY, addReadKey(readRaw(), item.key));
    window.dispatchEvent(new Event(INBOX_CHANGE_EVENT));
  } catch {
    /* 저장소를 못 쓰는 브라우저 — 그냥 넘어간다 */
  }
  if (item.serverId) {
    await supabase.from("alert_notifications").update({ read_at: new Date().toISOString() }).eq("id", item.serverId);
  }
}

export function onInboxChange(callback: () => void): () => void {
  window.addEventListener(INBOX_CHANGE_EVENT, callback);
  return () => window.removeEventListener(INBOX_CHANGE_EVENT, callback);
}
