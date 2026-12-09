/**
 * 출처 하나를 예의 바르게 읽는다 — 네트워크는 주입받아 시험(scripts/test-collector.mjs)으로 확인한다.
 *
 *   1. robots.txt를 먼저 읽는다. 연결 실패·404 아닌 오류·HTML이면 건너뛴다(404만 「규칙 없음」)
 *   2. 같은 곳에 보내는 요청 사이에 minGapMs 이상 쉰다
 *   3. 리다이렉트는 자동으로 따라가지 않는다. 한 번씩 직접 따라가며 매번
 *      https · 출처와 같은 도메인 · robots.txt 허용을 다시 확인한다(최대 3번)
 *   4. 읽은 줄은 청소년용·아직 열린 것만, 길이를 맞추고 출처 밖 링크는 버린다
 */
import {
  COLLECTOR_UA,
  isAllowedUrl,
  isRelevant,
  isStillOpen,
  normalizeItem,
  robotsAllows,
  type CollectedItem,
  type Source,
} from "@/lib/collector/sources";

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export type CollectDeps = {
  fetch: FetchLike;
  sleep: (ms: number) => Promise<void>;
  /** 같은 곳에 보내는 요청 사이 최소 간격 */
  minGapMs: number;
  timeoutMs: number;
};

export const MAX_REDIRECTS = 3;

export const defaultDeps = (): CollectDeps => ({
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  minGapMs: 2_000,
  timeoutMs: 6_000, // 마감 알림과 같은 예약 작업(60초) 안에 끝나게
});

type Got = { kind: "ok"; text: string } | { kind: "status"; status: number } | { kind: "blocked"; why: string };

export async function collectFrom(
  source: Source,
  today: string,
  deps: CollectDeps
): Promise<{ items: CollectedItem[]; note: string }> {
  const start = new URL(source.listUrl);
  const host = start.hostname;
  if (!isAllowedUrl(source.listUrl, host)) return { items: [], note: "목록 주소가 https가 아니라 건너뜀" };

  // 같은 곳에 연달아 보내지 않는다: 첫 요청 뒤로는 매번 minGapMs를 쉰다(응답 시간과 상관없이 넉넉하게).
  let sent = 0;
  const request = async (url: string): Promise<Response | null> => {
    if (sent++ > 0) await deps.sleep(deps.minGapMs);
    try {
      return await deps.fetch(url, {
        headers: { "user-agent": COLLECTOR_UA, accept: "text/html,text/plain" },
        redirect: "manual",
        signal: AbortSignal.timeout(deps.timeoutMs),
        cache: "no-store",
      });
    } catch {
      return null;
    }
  };
  const decode = async (res: Response, charset: Source["charset"]) =>
    new TextDecoder(charset).decode(await res.arrayBuffer());

  // 1. robots.txt — 이 파일 자체는 리다이렉트를 따라가지 않는다(다른 곳의 규칙을 우리 규칙으로 믿지 않는다)
  const robotsRes = await request(`${start.origin}/robots.txt`);
  if (!robotsRes) return { items: [], note: "robots.txt를 못 읽어 건너뜀" };
  let robots: string | null;
  if (robotsRes.status === 404) robots = null;
  else if (robotsRes.ok) robots = await decode(robotsRes, "utf-8");
  else return { items: [], note: `robots.txt를 못 읽어 건너뜀(HTTP ${robotsRes.status})` };

  const allowed = (u: URL) => robotsAllows(robots, u.pathname + u.search);

  // 2. 목록 — 리다이렉트를 한 번씩 확인하며 따라간다
  const get = async (): Promise<Got> => {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isAllowedUrl(url.href, host)) return { kind: "blocked", why: "출처 밖 주소나 https가 아닌 주소로 가라고 해서 멈춤" };
      if (!allowed(url)) return { kind: "blocked", why: "robots.txt가 막아서 건너뜀" };
      const res = await request(url.href);
      if (!res) return { kind: "blocked", why: "목록에 연결 못 함" };
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { kind: "status", status: res.status };
        url = new URL(loc, url);
        continue;
      }
      if (!res.ok) return { kind: "status", status: res.status };
      return { kind: "ok", text: await decode(res, source.charset) };
    }
    return { kind: "blocked", why: "리다이렉트가 너무 많아 멈춤" };
  };
  const page = await get();
  if (page.kind === "blocked") return { items: [], note: page.why };
  if (page.kind === "status") return { items: [], note: `목록을 못 받음(HTTP ${page.status})` };

  const all = source.parse(page.text);
  const items = all
    .filter((i) => isRelevant(i) && isStillOpen(i, today))
    .map((i) => normalizeItem(i, host))
    .filter((i): i is CollectedItem => i !== null);
  return { items, note: `목록 ${all.length}줄 중 ${items.length}줄` };
}

/** 여러 출처를 차례로. 출처 사이에도 minGapMs를 쉰다. */
export async function collectAll(sources: Source[], today: string, deps: CollectDeps) {
  const out: { source: Source; items: CollectedItem[]; note: string }[] = [];
  for (const [i, source] of sources.entries()) {
    if (i > 0) await deps.sleep(deps.minGapMs);
    try {
      out.push({ source, ...(await collectFrom(source, today, deps)) });
    } catch (e) {
      console.error(`[collector] ${source.key} read failed`, e instanceof Error ? e.message : e);
      out.push({ source, items: [], note: "읽다가 실패" });
    }
  }
  return out;
}
