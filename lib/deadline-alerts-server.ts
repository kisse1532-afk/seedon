/**
 * 하루 한 번 도는 「마감 3일 전」 작업 — 서버에서만 (규칙은 lib/deadline-alerts.ts).
 *
 * 로그인 학생이 계정에 저장한 공고 중 마감이 오늘~3일 뒤인 것을 찾아
 * alert_notifications에 한 줄씩 적는다. 마감이 30일 넘게 지난 기록은 지운다(보관 기간). 학생 id는 응답·로그에 싣지 않고 개수만 돌려준다.
 *
 * 휴대폰 알림(조각 5): 이번에 **새로 만든 줄이 있는 학생에게만** 빈 알림을 하나 보낸다
 * (lib/web-push-server.ts). 잠금화면 문구는 늘 「새 기회가 있어요」. WEB_PUSH_ENABLED=1이
 * 아니면 보내지 않고 건너뛴다. 넘기는 건 학생 id뿐 — 공고 이름·분야는 넘기지 않는다.
 */
import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  REMIND_DAYS,
  kstToday,
  retentionCutoff,
  planDeadlineRows,
  type AlertProgram,
  type BookmarkRow,
  type NotificationRow,
} from "@/lib/deadline-alerts";
import { sendNewChancePushes, type PushRunResult } from "@/lib/web-push-server";

const PAGE = 1000;
const CHUNK = 200;

export type DeadlineRunResult = { programs: number; created: number; purged: number; push?: PushRunResult };

/** 보관 기간(마감 뒤 30일)이 지난 알림함 기록을 지운다. 지운 개수만 돌려준다. */
async function purgeOld(today: string): Promise<number> {
  const db = supabaseAdmin;
  if (!db) return 0;
  const { data, error } = await db
    .from("alert_notifications")
    .delete()
    .lt("deadline", retentionCutoff(today))
    .select("id");
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

export async function runDeadlineAlerts(now: Date = new Date()): Promise<DeadlineRunResult> {
  const db = supabaseAdmin;
  if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY가 없어 알림을 만들 수 없어요.");

  const today = kstToday(now);
  const purged = await purgeOld(today);
  const last = new Date(Date.parse(today) + REMIND_DAYS * 86_400_000).toISOString().slice(0, 10);
  const closing = await db
    .from("programs")
    .select("id, title, category, apply_deadline, status, reopen_note")
    .eq("status", "published")
    .gte("apply_deadline", today)
    .lte("apply_deadline", last);
  if (closing.error) throw new Error(closing.error.message);
  const programs = (closing.data ?? []) as AlertProgram[];
  if (!programs.length) return { programs: 0, created: 0, purged };

  const bookmarks: BookmarkRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("bookmarks")
      .select("user_id, program_id")
      .in(
        "program_id",
        programs.map((p) => p.id)
      )
      .order("user_id")
      .order("program_id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    bookmarks.push(...((data ?? []) as BookmarkRow[]));
    if (!data || data.length < PAGE) break;
  }

  const rows: NotificationRow[] = planDeadlineRows(programs, bookmarks, today);
  let created = 0;
  const newFor = new Set<string>();
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { data, error } = await db
      .from("alert_notifications")
      .upsert(rows.slice(i, i + CHUNK), { onConflict: "user_id,program_id,deadline", ignoreDuplicates: true })
      .select("user_id");
    if (error) throw new Error(error.message);
    created += data?.length ?? 0;
    for (const r of (data ?? []) as { user_id: string }[]) newFor.add(r.user_id);
  }
  // 알림 보내기가 실패해도 알림함 기록은 이미 남았으니 작업 전체를 실패로 만들지 않는다.
  let push: PushRunResult | undefined;
  try {
    push = await sendNewChancePushes([...newFor]);
  } catch (e) {
    console.error("[deadline-alerts] 휴대폰 알림 실패", e instanceof Error ? e.message : e);
  }
  return { programs: programs.length, created, purged, push };
}
