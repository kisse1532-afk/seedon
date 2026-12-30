import "server-only";
import { isAdmin } from "@/lib/admin-auth";
import { shiftDay } from "@/lib/metrics";
import { NOT_YET_REASONS, type NotYetReason } from "@/lib/pilot/rules";
import { pilotDb } from "@/lib/pilot/server";
import { DEMO_REPORT, type ReportRaw } from "@/lib/pilot/report";
import { fetchOpenNowCount } from "@/lib/queries";

export const REPORT_DAYS = 28;

/**
 * 보고서 숫자. 실제 합계는 운영자로 로그인했고 표가 준비됐을 때만 보인다.
 * 그 밖에는 전부 예시 수치다 — 실제 숫자와 예시를 한 장에 섞지 않는다.
 */
export async function loadReport(today: string): Promise<{ raw: ReportRaw; demo: boolean }> {
  const db = pilotDb();
  if (!db || !(await isAdmin())) return { raw: DEMO_REPORT, demo: true };
  const from = shiftDay(today, -(REPORT_DAYS - 1));
  const [metrics, outcomes, programs] = await Promise.all([
    db.from("metric_daily").select("metric, count").gte("day", from).lte("day", today).limit(10000),
    db.from("outcome_daily").select("kind, count").gte("day", from).lte("day", today),
    fetchOpenNowCount(),
  ]);
  if (metrics.error || outcomes.error) return { raw: DEMO_REPORT, demo: true };
  const metric = (m: string) => (metrics.data ?? []).reduce((n, r) => n + (r.metric === m ? r.count : 0), 0);
  const kind = (k: string) => (outcomes.data ?? []).reduce((n, r) => n + (r.kind === k ? r.count : 0), 0);
  return {
    demo: false,
    raw: {
      programs,
      alertShown: metric("alert_shown"),
      alertOpened: metric("alert_opened"),
      applied: metric("applied"),
      notYet: Object.fromEntries(NOT_YET_REASONS.map((r) => [r, kind(`not_yet_${r}`)])) as Record<NotYetReason, number>,
      passed: kind("result_passed"),
      missed: kind("result_missed"),
    },
  };
}
