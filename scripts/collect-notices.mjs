// 공고 자동 수집 — 지금 실제 목록에서 무엇이 모일지 미리 보기 (DB에는 아무것도 안 넣는다)
//   node scripts/collect-notices.mjs
// 실제로 모으는 건 하루 한 번 예약 작업(/api/cron/deadline-alerts)이고, COLLECTOR_ENABLED=1일 때만 돈다.
// 예약 작업과 같은 코드(lib/collector/collect.ts)를 쓴다 — robots.txt·리다이렉트·요청 간격 규칙이 같다.
import "./lib/ts-alias.mjs";
const { SOURCES } = await import("@/lib/collector/sources");
const { collectAll, defaultDeps } = await import("@/lib/collector/collect");

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
for (const { source, items, note } of await collectAll(SOURCES, today, defaultDeps())) {
  console.log(`\n■ ${source.org} — ${source.listUrl}\n  ${note}`);
  for (const i of items) console.log(`   · ${i.title} | ${i.periodStart ?? ""}~${i.periodEnd ?? ""} ${i.postedOn ?? ""} | ${i.url}`);
}
