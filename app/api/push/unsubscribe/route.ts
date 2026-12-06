import { NextResponse } from "next/server";
import { endpointFrom, logDbError, pushRequest } from "@/lib/push-route-server";

/**
 * 휴대폰 알림 끄기 — 이 폰 줄을 지운다 (조각 5, PR #125 검사 P1).
 *
 * 로그인한 본인 줄만 지운다. 지우기가 **실제로 성공했을 때만** 200을 준다 —
 * 화면은 200을 받아야 「꺼짐」으로 바꾸고 로그아웃을 이어 간다(lib/web-push.ts revokePush).
 * 이미 없는 줄이면(다른 폰에서 꺼졌거나 만료로 지워짐) 지울 게 없으니 그것도 성공이다.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const r = await pushRequest(request);
  if (r instanceof NextResponse) return r;
  const endpoint = endpointFrom(r.body);
  if (!endpoint) return NextResponse.json({ error: "bad" }, { status: 400 });

  const { error } = await r.db.from("push_subscriptions").delete().eq("endpoint", endpoint).eq("user_id", r.userId);
  if (error) {
    logDbError("구독 지우기", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
