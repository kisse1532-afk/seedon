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
 *
 * 그리고 시범 기간에는 받을 사람도 막는다 (로드 결정 2026-12-08):
 *  - PUSH_ALLOWED_USER_IDS           ← 받아도 되는 학생 id, 쉼표로 구분(테스트 계정만).
 *                                      **비어 있거나 없으면 아무에게도 안 보낸다.**
 *    위 셋을 다 켜도 이 목록에 없는 학생에게는 가지 않는다. 실제 학생에게 보내는 건 로드 OK 뒤
 *    이 장치를 빼는 별도 변경으로 한다.
 */
import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { buildEmptyPushRequest, isGoneStatus, type VapidKeys } from "@/lib/web-push-request";
import { allowedPushTargets, parseAllowedUserIds, sentTodayKst } from "@/lib/web-push";
import { sendIfOwnerAllowed, type PushGuardDb } from "@/lib/web-push-guard";

export function vapidKeysFromEnv(): VapidKeys | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || "https://seedon.vercel.app" };
}

/** 시범 허용 목록(PUSH_ALLOWED_USER_IDS). 비어 있으면 빈 목록 = 아무에게도 안 보냄 */
export function pushAllowedUserIds(): ReadonlySet<string> {
  return parseAllowedUserIds(process.env.PUSH_ALLOWED_USER_IDS);
}

/** 이 학생에게 지금 실제로 휴대폰 알림이 가는지. 켜짐 + 열쇠 + 허용 목록에 있음, 셋 다여야 true */
export function pushSendingEnabled(userId: string) {
  return process.env.WEB_PUSH_ENABLED === "1" && vapidKeysFromEnv() !== null && pushAllowedUserIds().has(userId.toLowerCase());
}

export type PushRunResult = {
  users: number;
  sent: number;
  removed: number;
  failed: number;
  /** 오늘(한국 날짜) 이미 보낸 폰이라 건너뛴 수 — 「하루에 한 번까지만」 */
  alreadyToday?: number;
  /** 허용 목록에 없어서 안 보낸 학생 수 (시범 기간) */
  notAllowed?: number;
  /** 보내기 직전 확인에서 주소의 지금 주인이 목록 밖(그 사이 다른 계정으로 바뀜)이거나 확인 실패라 안 보낸 폰 수 */
  blocked?: number;
  /** off = 꺼짐·열쇠 없음, no-allowlist = 허용 목록이 비어 아무에게도 안 보냄 */
  skipped?: "off" | "no-allowlist";
};

const CHUNK = 200;
/** 한 번에 같이 보내는 수. 하나당 최대 10초라, 순서대로 하나씩 보내면 예약 작업 60초 안에 못 끝날 수 있다. */
const PARALLEL = 10;

/** 이 학생들의 폰에 빈 알림을 하나씩 보낸다. 결과는 개수만 돌려준다(누구인지는 안 남김). */
export async function sendNewChancePushes(userIds: readonly string[]): Promise<PushRunResult> {
  const all = [...new Set(userIds)];
  const keys = vapidKeysFromEnv();
  if (process.env.WEB_PUSH_ENABLED !== "1" || !keys) return { users: all.length, sent: 0, removed: 0, failed: 0, skipped: "off" };
  // 시범 기간: 허용 목록에 있는 학생에게만. 목록이 비어 있으면 아무에게도 안 보낸다.
  const { targets: users, notAllowed, noAllowlist } = allowedPushTargets(all, pushAllowedUserIds());
  if (noAllowlist) return { users: all.length, sent: 0, removed: 0, failed: 0, notAllowed, skipped: "no-allowlist" };
  const db = supabaseAdmin;
  if (!db || !users.length) return { users: all.length, sent: 0, removed: 0, failed: 0, notAllowed };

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
  let blocked = 0;
  const gone: string[] = [];
  const allowed = pushAllowedUserIds();
  // supabase-js 의 깊은 타입을 확인 함수가 쓰는 부분(select·eq·in·limit)으로만 본다
  const guardDb = db as unknown as PushGuardDb;
  async function sendOne(s: Sub) {
    try {
      // 위에서 모은 주소는 몇 초 전 것이다. 그 사이 같은 폰이 목록 밖 계정으로 다시 등록됐을 수 있으니
      // 보내기 바로 앞에서 「이 주소의 지금 주인이 목록에 있나」를 한 번의 조회로 다시 본다.
      const r = await sendIfOwnerAllowed(guardDb, s.endpoint, allowed, async () => {
        const req = buildEmptyPushRequest(s.endpoint, keys!);
        return fetch(req.url, { method: req.method, headers: req.headers, signal: AbortSignal.timeout(10_000) });
      });
      if (!r.sent) blocked++;
      else if (r.result.ok) sentIds.push(s.id);
      else if (isGoneStatus(r.result.status)) gone.push(s.id);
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
  return { users: all.length, sent: sentIds.length, removed, failed, notAllowed, blocked, alreadyToday: subs.length - todo.length };
}

/**
 * 시험 발송: 허용 목록(PUSH_ALLOWED_USER_IDS)에 있는 계정 폰에만 빈 알림을 하나씩 보낸다.
 * 마감 공고가 없어도 받아 볼 수 있게 하는 용도다. 예약 작업과 똑같은 검사(켜짐·열쇠·허용 목록·하루 한 번)를 거친다.
 */
export async function sendTestPushesToAllowed(): Promise<PushRunResult> {
  return sendNewChancePushes([...pushAllowedUserIds()]);
}
