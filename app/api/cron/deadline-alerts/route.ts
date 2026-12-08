import { NextResponse } from "next/server";
import { runDeadlineAlerts } from "@/lib/deadline-alerts-server";

/**
 * 하루 한 번 도는 「마감 3일 전」 알림 작업. 아직 켜지 않았다 — 켜는 법은
 * docs/마감알림-예약작업.md 와 vercel.json.example.
 *
 * CRON_SECRET이 없으면 아무도 못 부른다. Vercel은 이 환경변수가 있으면 예약 실행 때
 * `Authorization: Bearer <값>`을 알아서 붙인다.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runDeadlineAlerts());
  } catch (e) {
    console.error("[cron/deadline-alerts] failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
