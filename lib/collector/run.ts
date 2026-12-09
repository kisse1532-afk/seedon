import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { kstToday } from "@/lib/alerts/options";
import { COLLECTOR_UA, SOURCES, isRelevant, isStillOpen, robotsAllows, type CollectedItem, type Source } from "./sources";

/** 수집기가 켜져 있는지. 기본은 꺼짐 — Vercel 환경변수 COLLECTOR_ENABLED=1을 넣어야 돈다. */
export const collectorEnabled = () => process.env.COLLECTOR_ENABLED === "1";

async function getText(url: string, charset: Source["charset"]) {
  const res = await fetch(url, {
    headers: { "user-agent": COLLECTOR_UA, accept: "text/html,text/plain" },
    redirect: "follow",
    signal: AbortSignal.timeout(8_000),
    cache: "no-store",
  });
  if (!res.ok) return { ok: false as const, status: res.status };
  const buf = await res.arrayBuffer();
  return { ok: true as const, text: new TextDecoder(charset).decode(buf) };
}

/** 출처 하나: robots.txt 확인 → 목록 한 쪽 받기 → 청소년용·아직 열린 것만 */
export async function collectFrom(source: Source, today: string): Promise<{ items: CollectedItem[]; note: string }> {
  const u = new URL(source.listUrl);
  const robots = await getText(`${u.origin}/robots.txt`, "utf-8").catch(() => null);
  // 연결이 안 되면 규칙을 모르는 것이므로 건너뛴다. 파일이 없다(404)는 건 막지 않았다는 뜻이다.
  if (!robots || (!robots.ok && robots.status !== 404)) return { items: [], note: "robots.txt를 못 읽어 건너뜀" };
  if (!robotsAllows(robots.ok ? robots.text : null, u.pathname + u.search)) {
    return { items: [], note: "robots.txt가 막아서 건너뜀" };
  }
  const page = await getText(source.listUrl, source.charset);
  if (!page.ok) return { items: [], note: `목록을 못 받음(HTTP ${page.status})` };
  const all = source.parse(page.text);
  const items = all.filter((i) => isRelevant(i) && isStillOpen(i, today));
  return { items, note: `목록 ${all.length}줄 중 ${items.length}줄` };
}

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
  for (const source of SOURCES) {
    try {
      const { items, note } = await collectFrom(source, today);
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
