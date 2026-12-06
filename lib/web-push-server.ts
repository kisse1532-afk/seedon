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

export function vapidKeysFromEnv(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || "https://seedon.vercel.app" };
}

export function pushSendingEnabled() {
  return process.env.WEB_PUSH_ENABLED === "1" && vapidKeysFromEnv() !== null;
}

export type PushRunResult = { users: number; sent: number; removed: number; failed: number; skipped?: "off" };

const CHUNK = 200;

/** 이 학생들의 폰에 빈 알림을 하나씩 보낸다. 결과는 개수만 돌려준다(누구인지는 안 남김). */
export async function sendNewChancePushes(userIds: readonly string[]): Promise<PushRunResult> {
  const users = [...new Set(userIds)];
  const keys = vapidKeysFromEnv();
  if (process.env.WEB_PUSH_ENABLED !== "1" || !keys) return { users: users.length, sent: 0, removed: 0, failed: 0, skipped: "off" };
  const db = supabaseAdmin;
  if (!db || !users.length) return { users: users.length, sent: 0, removed: 0, failed: 0 };

  const subs: { id: string; endpoint: string }[] = [];
  for (let i = 0; i < users.length; i += CHUNK) {
    const { data, error } = await db
      .from("push_subscriptions")
      .select("id, endpoint")
      .in("user_id", users.slice(i, i + CHUNK));
    if (error) throw new Error(error.message);
    subs.push(...((data ?? []) as { id: string; endpoint: string }[]));
  }

  let sent = 0;
  let failed = 0;
  const gone: string[] = [];
  for (const s of subs) {
    try {
      const req = buildEmptyPushRequest(s.endpoint, keys);
      const res = await fetch(req.url, { method: req.method, headers: req.headers, signal: AbortSignal.timeout(10_000) });
      if (res.ok) sent++;
      else if (isGoneStatus(res.status)) gone.push(s.id);
      else failed++;
    } catch {
      failed++;
    }
  }
  if (gone.length) {
    const { error } = await db.from("push_subscriptions").delete().in("id", gone);
    if (error) console.error("[web-push] 없어진 구독 지우기 실패", error.message);
  }
  if (sent) {
    // 마지막으로 보낸 날만 적는다(하루 한 번 넘게 안 보내는지 확인용). 무엇을 보냈는지는 없다.
    await db
      .from("push_subscriptions")
      .update({ last_sent_at: new Date().toISOString() })
      .in("id", subs.map((s) => s.id).filter((id) => !gone.includes(id)));
  }
  return { users: users.length, sent, removed: gone.length, failed };
}
