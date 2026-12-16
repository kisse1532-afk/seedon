import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { kstToday } from "@/lib/alerts/options";
import { SOURCES } from "./sources";
import { collectAll, defaultDeps } from "./collect";

/** 수집기가 켜져 있는지. 기본은 꺼짐 — Vercel 환경변수 COLLECTOR_ENABLED=1을 넣어야 돈다. */
export const collectorEnabled = () => process.env.COLLECTOR_ENABLED === "1";

/**
 * 하루 한 번(마감 알림 예약 작업 끝에) 돈다. 꺼져 있으면 아무것도 안 한다.
 * 새 줄만 'new'로 넣는다. 이미 있는 줄(버린 것 포함)은 건드리지 않는다.
 * 학생에게 보이는 카드는 만들지 않는다 — 운영자가 관리자 화면에서 고르고 고친 뒤 게시한다.
 */
export async function runCollector() {
  if (!collectorEnabled()) return { skipped: "off" as const };
  const db = supabaseAdmin;
  if (!db) throw new Error("SUPABASE_SERVICE_ROLE_KEY가 없어요.");
  const today = kstToday();
  const report: Record<string, { found: number; added: number; note: string }> = {};
  // 읽기는 출처마다 따로 실패해도 다른 출처를 막지 않는다(collectFrom은 던지지 않고 note로 알린다)
  for (const { source, items, note } of await collectAll(SOURCES, today, defaultDeps())) {
    try {
      let added = 0;
      if (items.length) {
        const { data, error } = await db
          .from("collected_notices")
          .upsert(
            items.map((i) => ({
              source: i.source,
              external_id: i.externalId,
              title: i.title,
              org: i.org,
              url: i.url,
              posted_on: i.postedOn,
              period_start: i.periodStart,
              period_end: i.periodEnd,
            })),
            { onConflict: "source,external_id", ignoreDuplicates: true }
          )
          .select("id");
        if (error) throw new Error(error.message);
        added = data?.length ?? 0;
      }
      report[source.key] = { found: items.length, added, note };
    } catch (e) {
      console.error(`[collector] ${source.key} failed`, e instanceof Error ? e.message : e);
      report[source.key] = { found: 0, added: 0, note: "실패" };
    }
  }
  return report;
}
