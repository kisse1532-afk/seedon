/**
 * 휴대폰 알림(웹 푸시) 보내기 — 서버에서만 (조각 5, 이슈 #116).
 *
 * 하루 작업(/api/cron/deadline-alerts)이 알림함에 새 줄을 만든 학생에게만,
 * 하루에 한 번, **내용 없는 빈 알림**을 보낸다. 폰은 그걸 「새 기회가 있어요」로 띄운다.
 * 이 함수는 학생 id 목록만 받는다 — 공고 이름·분야·마감일을 받는 자리가 없다.
 *
 * 켜지는 조건 (셋 다 있어야 보낸다. 하나라도 없으면 조용히 건너뛴다):
 *  - WEB_PUSH_ENABLED=1              ← 로드 OK 뒤 운영자가 넣는다
 *  - NEXT_PUBLIC_VAPID_PUBLIC_KEY    ← 공개 키(폰이 구독할 때도 씀)
 *  - VAPID_PRIVATE_KEY               ← 비밀 키. NEXT_PUBLIC_을 절대 붙이지 않는다
 *  - (선택) VAPID_SUBJECT            ← 중계 회사가 연락할 곳. 없으면 https://seedon.vercel.app
 */
import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { buildEmptyPushRequest, isGoneStatus, type VapidKeys } from "@/lib/web-push-request";
import { sentTodayKst } from "@/lib/web-push";

export function vapidKeysFromEnv(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || "https://seedon.vercel.app" };
}

export function pushSendingEnabled() {
  return process.env.WEB_PUSH_ENABLED === "1" && vapidKeysFromEnv() !== null;
}

export type PushRunResult = {
  users: number;
  sent: number;
  removed: number;
  failed: number;
  /** 오늘(한국 날짜) 이미 보낸 폰이라 건너뛴 수 — 「하루에 한 번까지만」 */
  alreadyToday?: number;
  skipped?: "off";
};

const CHUNK = 200;
/** 한 번에 같이 보내는 수. 하나당 최대 10초라, 순서대로 하나씩 보내면 예약 작업 60초 안에 못 끝날 수 있다. */
const PARALLEL = 10;

/** 이 학생들의 폰에 빈 알림을 하나씩 보낸다. 결과는 개수만 돌려준다(누구인지는 안 남김). */
export async function sendNewChancePushes(userIds: readonly string[]): Promise<PushRunResult> {
  const users = [...new Set(userIds)];
  const keys = vapidKeysFromEnv();
  if (process.env.WEB_PUSH_ENABLED !== "1" || !keys) return { users: users.length, sent: 0, removed: 0, failed: 0, skipped: "off" };
  const db = supabaseAdmin;
  if (!db || !users.length) return { users: users.length, sent: 0, removed: 0, failed: 0 };

  type Sub = { id: string; endpoint: string; last_sent_at: string | null };
  const subs: Sub[] = [];
  for (let i = 0; i < users.length; i += CHUNK) {
    const { data, error } = await db
      .from("push_subscriptions")
      .select("id, endpoint, last_sent_at")
      .in("user_id", users.slice(i, i + CHUNK));
    // 오류 문장에는 주소가 섞일 수 있어 코드만 남긴다
    if (error) throw new Error(`push_subscriptions 읽기 실패 (${error.code ?? "unknown"})`);
    subs.push(...((data ?? []) as Sub[]));
  }

  // 하루에 한 번까지만: 오늘(한국 날짜) 이미 보낸 폰은 건너뛴다
  const now = new Date();
  const todo = subs.filter((s) => !sentTodayKst(s.last_sent_at, now));

  const sentIds: string[] = [];
  let failed = 0;
  const gone: string[] = [];
  async function sendOne(s: Sub) {
    try {
      const req = buildEmptyPushRequest(s.endpoint, keys!);
      const res = await fetch(req.url, { method: req.method, headers: req.headers, signal: AbortSignal.timeout(10_000) });
      if (res.ok) sentIds.push(s.id);
      else if (isGoneStatus(res.status)) gone.push(s.id);
      else failed++;
    } catch {
      failed++;
    }
  }
  for (let i = 0; i < todo.length; i += PARALLEL) await Promise.all(todo.slice(i, i + PARALLEL).map(sendOne));

  let removed = 0;
  if (gone.length) {
    const { error } = await db.from("push_subscriptions").delete().in("id", gone);
    if (error) console.error("[web-push] 없어진 구독 지우기 실패", error.code ?? "unknown");
    else removed = gone.length;
  }
  if (sentIds.length) {
    // 실제로 보낸 폰에만 보낸 시각을 적는다(다음 실행의 하루 한 번 검사에 씀). 무엇을 보냈는지는 없다.
    const { error } = await db.from("push_subscriptions").update({ last_sent_at: now.toISOString() }).in("id", sentIds);
    if (error) console.error("[web-push] 보낸 시각 적기 실패", error.code ?? "unknown");
  }
  return { users: users.length, sent: sentIds.length, removed, failed, alreadyToday: subs.length - todo.length };
}
