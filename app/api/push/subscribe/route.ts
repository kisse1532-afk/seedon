import { NextResponse } from "next/server";
import { parseSubscription } from "@/lib/web-push";
import { logDbError, pushRequest } from "@/lib/push-route-server";

/**
 * 휴대폰 알림 켜기 — 이 폰의 "알림 받을 주소"를 로그인한 학생 계정에 붙인다 (조각 5).
 *
 * 왜 화면이 표에 직접 안 넣고 여기를 거치나:
 *  - 화면(브라우저)에는 이 표를 읽고 쓸 DB 권한이 아예 없다. 상태 확인·끄기도 서버 API로만 한다
 *    (/api/push/status, /api/push/unsubscribe).
 *  - 같은 폰을 형제·친구가 번갈아 로그인하면, 그 폰 줄은 마지막에 켠 사람 것이어야 한다.
 *  - 알림 주소가 정말 브라우저 회사의 알림 서버인지 여기서 한 번 더 확인한다(lib/web-push.ts).
 *  - 주소 하나만 저장한다. 구독에 딸려 오는 열쇠 두 개는 빈 알림에 안 써서 받지 않는다.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const r = await pushRequest(request);
  if (r instanceof NextResponse) return r;
  const sub = parseSubscription((r.body as { subscription?: unknown } | null)?.subscription);
  if (!sub) return NextResponse.json({ error: "bad" }, { status: 400 });

  const { error } = await r.db
    .from("push_subscriptions")
    .upsert({ user_id: r.userId, endpoint: sub.endpoint, last_sent_at: null }, { onConflict: "endpoint" });
  if (error) {
    logDbError("구독 저장", error);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
