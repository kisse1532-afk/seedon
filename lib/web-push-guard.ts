/**
 * 휴대폰 알림 — 보내기 바로 앞 마지막 확인 (PR #129 검토 P1 두 건).
 *
 * 「이 알림 주소의 **지금** 주인이 허용 목록(PUSH_ALLOWED_USER_IDS)에 있는가」를
 * **한 번의 조회로**(주소 + 주인 조건을 같은 질의에) 확인하고, 아니면 보내지 않는다.
 *
 * 왜 필요한가:
 *  - 같은 폰(같은 주소)을 형제·친구가 번갈아 로그인하면, 주소의 주인이 바뀐다
 *    (app/api/push/subscribe — 주소 기준으로 덮어씀). 예약 작업이 학생 목록으로 주소를 먼저
 *    모아 두고 나중에 보내면, 그 사이 목록 밖 계정으로 넘어간 주소에 보낼 수 있었다.
 *  - 로컬 시험(scripts/push-try.mjs)은 학생 id와 주소 파일을 따로 받아, 둘이 서로 다른 계정이어도
 *    통과했다.
 *
 * 그래서 세 길(예약 작업, /api/push/test, scripts/push-try.mjs)이 모두 이 함수 하나로 보낸다.
 * 이 파일은 아무것도 import 하지 않는다 — Next 서버와 node 스크립트가 같이 쓰기 때문.
 * DB 클라이언트와 실제 보내기(send)는 부르는 쪽이 넘긴다.
 */

/** supabase-js 클라이언트 중 여기서 쓰는 부분만 */
type GuardQuery = {
  eq(col: string, v: string): GuardQuery;
  in(col: string, v: readonly string[]): GuardQuery;
  limit(n: number): PromiseLike<{ data: unknown[] | null; error: unknown }>;
};
export type PushGuardDb = { from(table: string): { select(cols: string): GuardQuery } };

export type GuardedSend<T> = { sent: false; reason: "not-allowed" | "check-failed" } | { sent: true; result: T };

/**
 * endpoint 의 지금 주인이 allowed 에 있을 때만 send()를 부른다.
 * 목록이 비었거나, 주인이 목록 밖이거나, 주소가 없어졌거나, 조회가 실패하면 보내지 않는다(안전 쪽).
 */
export async function sendIfOwnerAllowed<T>(
  db: PushGuardDb,
  endpoint: string,
  allowed: ReadonlySet<string>,
  send: () => Promise<T>,
): Promise<GuardedSend<T>> {
  const ids = [...allowed];
  if (!ids.length || !endpoint) return { sent: false, reason: "not-allowed" };
  let rows: unknown[] | null;
  try {
    // 주소와 「주인이 목록 안」 조건을 한 질의에: 주인이 바뀌었으면 줄이 안 돌아온다
    const { data, error } = await db
      .from("push_subscriptions")
      .select("user_id")
      .eq("endpoint", endpoint)
      .in("user_id", ids)
      .limit(1);
    if (error) return { sent: false, reason: "check-failed" };
    rows = data;
  } catch {
    return { sent: false, reason: "check-failed" };
  }
  const owner = (rows?.[0] as { user_id?: unknown } | undefined)?.user_id;
  // 한 번 더: 돌아온 주인이 정말 목록에 있는지 (UUID 대소문자는 소문자로 맞춘다)
  if (typeof owner !== "string" || !allowed.has(owner.toLowerCase())) return { sent: false, reason: "not-allowed" };
  return { sent: true, result: await send() };
}
