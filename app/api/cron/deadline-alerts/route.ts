import { NextResponse } from "next/server";
import { runDeadlineAlerts } from "@/lib/deadline-alerts-server";
import { runNoticePurge } from "@/lib/alerts/purge";
import { runCollector } from "@/lib/collector/run";

/**
 * 하루 한 번 도는 「마감 3일 전」 알림 작업. vercel.json의 crons로 매일 한국 시간 오전 9시쯤 돈다
 * (#125에서 켬, 2026-12-07). 끄는 법은 docs/마감알림-예약작업.md.
 *
 * CRON_SECRET이 없으면 아무도 못 부른다. Vercel은 이 환경변수가 있으면 예약 실행 때
 * `Authorization: Bearer <값>`을 알아서 붙인다.
 *
 * 같은 실행에서 안내문 원본 30일 삭제도 한다(PR #133).
 * 공고 자동 수집도 여기 붙어 있지만 COLLECTOR_ENABLED=1을 넣기 전에는 돌지 않는다(docs/공고-자동수집.md).
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // 안내문 원본 30일 삭제(docs/맞춤알림-원문삭제.md)를 같이 한다. Hobby는 예약 작업이 하루 한 번이라
  // 새 항목을 만들지 않고 이 작업 끝에 붙였다. 서로의 실패가 서로를 막지 않는다.
  let purge: { purged: number; failed: number } | { error: string };
  try {
    purge = await runNoticePurge();
  } catch (e) {
    console.error("[cron/deadline-alerts] purge failed", e instanceof Error ? e.message : e);
    purge = { error: "failed" };
  }
  // 마감 알림이 먼저다. 수집은 그 뒤에, 서로의 실패가 서로를 막지 않게.
  let alerts: Awaited<ReturnType<typeof runDeadlineAlerts>> | null = null;
  try {
    alerts = await runDeadlineAlerts();
  } catch (e) {
    console.error("[cron/deadline-alerts] failed", e instanceof Error ? e.message : e);
  }
  // 공고 자동 수집 — 기본은 꺼짐(COLLECTOR_ENABLED). 켜져 있어도 'new'로만 모으고 학생 화면은 안 바뀐다.
  let collect: unknown;
  try {
    collect = await runCollector();
  } catch (e) {
    console.error("[cron/deadline-alerts] collect failed", e instanceof Error ? e.message : e);
    collect = { error: "failed" };
  }
  if (!alerts) return NextResponse.json({ error: "failed", purge, collect }, { status: 500 });
  return NextResponse.json({ ...alerts, purge, collect });
}
