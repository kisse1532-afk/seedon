import { NextResponse } from "next/server";
import { runNoticePurge } from "@/lib/alerts/purge";
import { purgeParentLinks } from "@/lib/parent-request-server";

/**
 * 하루 한 번, 30일이 지난 안내문 원본을 지운다. 기존 하루 한 번 작업
 * (/api/cron/deadline-alerts)이 끝난 뒤 같이 부른다 — docs/맞춤알림-원문삭제.md.
 *
 * CRON_SECRET이 없으면 아무도 못 부른다. Vercel은 이 환경변수가 있으면 예약 실행 때
 * `Authorization: Bearer <값>`을 알아서 붙인다.
 */
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const result = await runNoticePurge();
    // 부모님 서류 부탁 링크 중 끝나거나 꺼진 지 1일 지난 것 (PARENT_LINK_ENABLED=1일 때만, 2026-12-10)
    const parentLinks = await purgeParentLinks().catch(() => null);
    return NextResponse.json({ ...result, parentLinks }, { status: result.failed ? 500 : 200 });
  } catch (e) {
    console.error("[cron/purge-notices] failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
