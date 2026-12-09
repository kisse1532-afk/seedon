/**
 * AI 초안 하루 한도의 「한 번 쓰기」를 얻는 곳.
 *
 * 규칙은 하나다: **확인하지 못했으면 AI를 부르지 않는다.** 마이그레이션이 아직 없거나,
 * DB 연결이 안 되거나, 응답이 이상하면 전부 false다. 사람이 직접 쓰는 빈 초안으로 이어진다.
 * 날짜 계산과 세기는 DB 함수(claim_notice_ai_slot)가 한 번에 한다 — 서버 시계에 기대지 않는다.
 *
 * rpc를 받는 모양이라 시험에서 가짜를 끼울 수 있다.
 */
export type SlotRpc = (limit: number) => PromiseLike<{ data: unknown; error: unknown }>;

export async function claimAiSlot(rpc: SlotRpc, limit: number): Promise<boolean> {
  try {
    const { data, error } = await rpc(limit);
    return !error && data === true;
  } catch {
    return false;
  }
}
