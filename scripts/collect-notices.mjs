// 공고 자동 수집 — 지금 실제 목록에서 무엇이 모일지 미리 보기 (DB에는 아무것도 안 넣는다)
//   node scripts/collect-notices.mjs
// 실제로 모으는 건 하루 한 번 예약 작업(/api/cron/deadline-alerts)이고, COLLECTOR_ENABLED=1일 때만 돈다.
import "./lib/ts-alias.mjs";
const { SOURCES, COLLECTOR_UA, isRelevant, isStillOpen, robotsAllows } = await import("@/lib/collector/sources");

const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const get = async (url, charset) => {
  const res = await fetch(url, { headers: { "user-agent": COLLECTOR_UA }, signal: AbortSignal.timeout(15000) });
  return { ok: res.ok, status: res.status, text: new TextDecoder(charset).decode(await res.arrayBuffer()) };
};

for (const s of SOURCES) {
  const u = new URL(s.listUrl);
  const robots = await get(`${u.origin}/robots.txt`, "utf-8").catch(() => null);
  if (!robots || (!robots.ok && robots.status !== 404)) { console.log(`\n■ ${s.org} — robots.txt를 못 읽어 건너뜀`); continue; }
  const allowed = robotsAllows(robots.ok ? robots.text : null, u.pathname + u.search);
  console.log(`\n■ ${s.org} — ${s.listUrl}\n  robots.txt: ${allowed ? "허용" : "막힘 → 건너뜀"}`);
  if (!allowed) continue;
  const page = await get(s.listUrl, s.charset).catch((e) => ({ ok: false, status: e.message }));
  if (!page.ok) { console.log(`  목록을 못 받음 (${page.status})`); continue; }
  const all = s.parse(page.text);
  const kept = all.filter((i) => isRelevant(i) && isStillOpen(i, today));
  console.log(`  목록 ${all.length}줄 → 모을 것 ${kept.length}줄`);
  for (const i of kept) console.log(`   · ${i.title} | ${i.periodStart ?? ""}~${i.periodEnd ?? ""} ${i.postedOn ?? ""} | ${i.url}`);
}
