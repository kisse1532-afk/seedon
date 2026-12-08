import { NextResponse } from "next/server";
import { pushSendingEnabled } from "@/lib/web-push-server";
import { endpointFrom, logDbError, pushRequest } from "@/lib/push-route-server";

/**
 * 이 폰의 휴대폰 알림이 켜져 있는지 — 상태만 돌려준다 (조각 5, PR #125 검사 P1).
 *
 * 폰은 자기 주소를 알고 있으니 본문으로 보내고(주소창에 남지 않게 POST), 서버가 로그인한 본인 줄인지 본다.
 * 돌려주는 건 { on, sending } 뿐 — 저장된 주소·다른 폰 정보는 내보내지 않는다.
 *
 * 이 폰 줄이 **다른 계정** 것이면 지운다. 앞사람이 로그아웃 버튼 없이 나갔고(세션 만료 등)
 * 지금 다른 사람이 이 폰으로 로그인한 경우다 — 앞사람 알림이 이 폰에 계속 오면 안 된다.
 * 주소는 그 폰만 아는 긴 글자라서, 주소를 보낸 쪽이 그 폰을 쥐고 있다고 본다(켜기와 같은 기준).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const r = await pushRequest(request);
  if (r instanceof NextResponse) return r;
  const endpoint = endpointFrom(r.body);
  if (!endpoint) return NextResponse.json({ error: "bad" }, { status: 400 });

  const { data, error } = await r.db.from("push_subscriptions").select("user_id").eq("endpoint", endpoint).maybeSingle();
  if (error) {
    logDbError("상태 확인", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  if (!data) return NextResponse.json({ on: false });
  if ((data as { user_id: string }).user_id !== r.userId) {
    const { error: delError } = await r.db.from("push_subscriptions").delete().eq("endpoint", endpoint);
    if (delError) {
      logDbError("다른 계정 줄 지우기", delError);
      return NextResponse.json({ error: "failed" }, { status: 500 });
    }
    return NextResponse.json({ on: false });
  }
  return NextResponse.json({ on: true, sending: pushSendingEnabled(r.userId) });
}
