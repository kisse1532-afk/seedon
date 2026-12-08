import { NextResponse } from "next/server";
import { sendTestPushesToAllowed } from "@/lib/web-push-server";

/**
 * 휴대폰 알림 시험 발송 — 운영자만 (로드 결정 2026-12-08: 테스트 계정에만 1건 보내 봄).
 *
 * 허용 목록(PUSH_ALLOWED_USER_IDS)에 있는 계정의 폰에만 빈 알림(「새 기회가 있어요」)을 보낸다.
 * 목록이 비어 있으면 아무에게도 안 보낸다. 예약 작업과 같은 CRON_SECRET으로만 부를 수 있다:
 *
 *   curl -X POST -H "Authorization: Bearer <CRON_SECRET>" https://<사이트>/api/push/test
 *
 * 돌려주는 건 개수뿐(누구에게 갔는지는 안 남김). 하루 한 번 규칙도 그대로라, 같은 날 두 번째는 건너뛴다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await sendTestPushesToAllowed());
  } catch (e) {
    console.error("[push/test] failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
