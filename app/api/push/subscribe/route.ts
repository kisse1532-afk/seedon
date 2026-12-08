import { NextResponse } from "next/server";
import { parseSubscription, subscribeOwnerCheck } from "@/lib/web-push";
import { logDbError, pushRequest } from "@/lib/push-route-server";

/**
 * 휴대폰 알림 켜기 — 이 폰의 "알림 받을 주소"를 로그인한 학생 계정에 붙인다 (조각 5).
 *
 * 왜 화면이 표에 직접 안 넣고 여기를 거치나:
 *  - 화면(브라우저)에는 이 표를 읽고 쓸 DB 권한이 아예 없다. 상태 확인·끄기도 서버 API로만 한다
 *    (/api/push/status, /api/push/unsubscribe).
 *  - **이미 있는 주소는 덮어쓰지 않는다(주인을 바꾸지 않는다, PR #129 재검사 P1).** 주인이 바뀔 수 있으면
 *    서버가 「주인 확인 → 보내기」를 하는 사이 다른 계정 폰으로 알림이 갈 수 있다. 다른 계정 주소면 409를
 *    돌려주고, 화면은 이 폰 구독을 끊고 새 주소로 다시 켠다(lib/web-push.ts freshSubscribe).
 *  - 알림 주소가 정말 브라우저 회사의 알림 서버인지 여기서 한 번 더 확인한다(lib/web-push.ts).
 *  - 주소 하나만 저장한다. 구독에 딸려 오는 열쇠 두 개는 빈 알림에 안 써서 받지 않는다.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const r = await pushRequest(request);
  if (r instanceof NextResponse) return r;
  const sub = parseSubscription((r.body as { subscription?: unknown } | null)?.subscription);
  if (!sub) return NextResponse.json({ error: "bad" }, { status: 400 });

  // 없을 때만 넣는다(ON CONFLICT DO NOTHING). 있던 줄의 주인은 그대로 둔다.
  const { error } = await r.db
    .from("push_subscriptions")
    .upsert({ user_id: r.userId, endpoint: sub.endpoint }, { onConflict: "endpoint", ignoreDuplicates: true });
  if (error) {
    logDbError("구독 저장", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  const { data, error: readError } = await r.db
    .from("push_subscriptions")
    .select("user_id")
    .eq("endpoint", sub.endpoint)
    .maybeSingle();
  if (readError) {
    logDbError("구독 주인 확인", readError);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  const owner = subscribeOwnerCheck(data as { user_id?: unknown } | null, r.userId);
  if (owner === "other-account") return NextResponse.json({ error: "other-account" }, { status: 409 });
  if (owner === "failed") return NextResponse.json({ error: "failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
