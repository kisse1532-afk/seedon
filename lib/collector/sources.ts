/**
 * 공고 자동 수집 — 출처별 목록 페이지를 읽어 「공고 한 줄」로 바꾸는 순수 함수들.
 * 네트워크·DB는 lib/collector/run.ts가 한다. 여기는 시험(scripts/test-collector.mjs)으로 확인한다.
 *
 * 출처를 고른 기준 (docs/공고-자동수집.md)
 *   - 키 없이, 로그인 없이 열리는 기관 자체 도메인의 공개 목록
 *   - robots.txt가 그 경로를 막지 않음 (돌 때마다 다시 확인한다 — robotsAllows)
 *   - 하루 한 번, 출처마다 목록 한 쪽만 받는다. 본문·첨부는 받지 않는다
 *   - 게시판 작성자(직원 이름) 같은 사람 정보는 버린다
 */

export type CollectedItem = {
  source: string;
  externalId: string;
  title: string;
  org: string;
  url: string;
  postedOn: string | null;
  periodStart: string | null;
  periodEnd: string | null;
};

export type Source = {
  key: string;
  org: string;
  /** 목록 페이지 */
  listUrl: string;
  /** 응답 글자표. 옛 기관 사이트는 EUC-KR(CP949)이 많다 */
  charset: "utf-8" | "euc-kr";
  parse: (html: string) => CollectedItem[];
};

export const COLLECTOR_UA = "SeedOnCollector/1.0 (+https://seedon.vercel.app)";

const decodeEntities = (s: string) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

const clean = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** "2026.12.07" · "2026-12-07" · "2026. 12. 7." → "2026-12-07". 없는 날짜(2월 30일)는 null */
export function toIsoDate(raw: string | null | undefined): string | null {
  const m = raw?.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/* ── 출처 1. 신한장학재단 장학생 모집 목록 ───────────────────────────
   카드마다 onclick="go_businesslist(65)" → /business/view/65, 제목 h5, 「2026.12.07 ~ 2027.01.07」 */
export function parseShsf(html: string): CollectedItem[] {
  const out: CollectedItem[] = [];
  const blocks = html.split(/go_businesslist\(/).slice(1);
  for (const b of blocks) {
    const id = b.match(/^(\d+)\)/)?.[1];
    const title = b.match(/<h5[^>]*>([\s\S]*?)<\/h5>/)?.[1];
    if (!id || !title) continue;
    const spans = [...b.matchAll(/<span>\s*([0-9.\-\s]+?)\s*<\/span>/g)].map((m) => toIsoDate(m[1]));
    out.push({
      source: "shsf",
      externalId: id,
      title: clean(title),
      org: "신한장학재단",
      url: `https://www.shsf.or.kr/business/view/${id}`,
      postedOn: null,
      periodStart: spans[0] ?? null,
      periodEnd: spans[1] ?? null,
    });
  }
  return out;
}

/* ── 출처 2. 강원특별자치도청소년활동진흥센터 공지사항 ───────────────
   <td><a href="https://www.gwysc.or.kr/notice321?mcode=510">제목</a></td><td>작성자</td><td>2026-12-04</td>
   작성자 칸은 읽지 않는다. 링크는 같은 도메인의 글만 받는다.
   (한국청소년활동진흥원 kywa.or.kr은 서버 인증서 체인이 빠져 있어 서버에서 안전하게 못 읽는다 → 보류) */
export function parseGwysc(html: string): CollectedItem[] {
  const out: CollectedItem[] = [];
  for (const row of html.split(/<tr[\s>]/i).slice(1)) {
    const a = row.match(/href="https:\/\/www\.gwysc\.or\.kr\/notice(\d+)\?mcode=510"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const date = row.match(/>\s*(20\d{2}-\d{2}-\d{2})\s*</)?.[1] ?? null;
    out.push({
      source: "gwysc",
      externalId: a[1],
      title: clean(a[2]),
      org: "강원특별자치도청소년활동진흥센터",
      url: `https://www.gwysc.or.kr/notice${a[1]}?mcode=510`,
      postedOn: toIsoDate(date),
      periodStart: null,
      periodEnd: null,
    });
  }
  return [...new Map(out.map((i) => [i.externalId, i])).values()];
}

export const SOURCES: Source[] = [
  {
    key: "shsf",
    org: "신한장학재단",
    listUrl: "https://www.shsf.or.kr/business/list",
    charset: "utf-8",
    parse: parseShsf,
  },
  {
    key: "gwysc",
    org: "강원특별자치도청소년활동진흥센터",
    listUrl: "https://www.gwysc.or.kr/notice?mcode=510",
    charset: "utf-8",
    parse: parseGwysc,
  },
];

/* ── 청소년이 신청할 만한 공고만 ─────────────────────────────────────
   기관 공지에는 채용·입찰·사칭 주의가 섞여 있다. 운영자가 볼 줄을 줄인다. */
const WANT = /모집|참가자|참여자|신청|공모|대회|캠프|장학|체험|멘토링|프로그램/;
const SKIP = /확정|수상자|시상|협조|선정 안내|직무교육|지도자|참가학교|참여학교|참여기관|실습기관|지도사|자격검정|채용|입찰|직원|사칭|계약|결과|합격|발표|선정자|임용|공무직|기간제|인턴십 채용|견적|용역|사업자|강사 모집|위원 모집|심사위원|(대학생|대학원생|순직|공상|소방관|경찰)/;

export function isRelevant(item: Pick<CollectedItem, "title">): boolean {
  return WANT.test(item.title) && !SKIP.test(item.title);
}

/** 이미 접수가 끝난 공고는 넣지 않는다. 기간을 모르면 기관 게시일이 45일 안인 것만.
 *  마감도 게시일도 없으면 얼마나 오래된 글인지 알 수 없으므로 넣지 않는다. */
export function isStillOpen(item: Pick<CollectedItem, "periodEnd"> & Partial<Pick<CollectedItem, "postedOn">>, today: string): boolean {
  if (item.periodEnd) return item.periodEnd >= today;
  if (item.postedOn) {
    const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - 45 * 86_400_000).toISOString().slice(0, 10);
    return item.postedOn >= cutoff;
  }
  return false;
}

/* ── 표에 넣기 전 정리 (collected_notices의 길이 제한과 같게) ─────────── */
export const LIMITS = { title: 300, org: 100, url: 1000, externalId: 200 } as const;

const clip = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`);

/** 출처 도메인의 https 기본 포트(443) 주소인지. 파서가 만든 링크도 한 번 더 본다.
 *  다른 포트는 다른 출처(origin)라 우리가 읽은 robots.txt의 규칙이 그쪽에 맞는지 알 수 없다. */
export function isAllowedUrl(url: string, host: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname === host && !u.port && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** 제목·기관은 잘라서 넣고, 주소가 출처 밖이거나 아이디가 이상하면 버린다(null). */
export function normalizeItem(item: CollectedItem, host: string): CollectedItem | null {
  const title = clip(item.title.trim(), LIMITS.title);
  const externalId = item.externalId.trim();
  if (!title || !externalId || externalId.length > LIMITS.externalId) return null;
  if (item.url.length > LIMITS.url || !isAllowedUrl(item.url, host)) return null;
  return { ...item, title, externalId, org: clip(item.org.trim(), LIMITS.org) };
}

/** "SeedOnCollector/1.0 (+https://…)" → "seedoncollector" */
export const productToken = (ua: string) => ua.trim().split(/[\s/(]/)[0].toLowerCase();

/* ── robots.txt ─────────────────────────────────────────────────────
   우리 이름(SeedOnCollector) 칸이 있으면 그 칸을, 없으면 '*' 칸을 따른다.
   가장 긴 규칙이 이긴다(Allow/Disallow 길이가 같으면 Allow). 파일이 없으면(404) 막지 않은 것으로 본다.
   연결 자체가 실패하면 부르는 쪽(run.ts)이 그 출처를 건너뛴다. */
export function robotsAllows(robotsTxt: string | null, path: string, agent = COLLECTOR_UA): boolean {
  // null = 파일이 없다(404). 200인데 HTML이면 robots.txt가 아니라 오류·안내 페이지라 규칙을 모른다 → 막힌 것으로 본다.
  if (robotsTxt === null) return true;
  if (/<\s*(!doctype|html|head|body)\b/i.test(robotsTxt)) return false;
  // RFC 9309: 제품 이름(버전·괄호 앞)만, 대소문자 무시하고 같아야 맞는다.
  const token = productToken(agent);
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let cur: Group | null = null;
  let lastWasAgent = false;
  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && cur) {
      lastWasAgent = false;
      if (val) cur.rules.push({ allow: key === "allow", path: val });
    } else {
      lastWasAgent = false;
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && productToken(a) === token));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  let best: { allow: boolean; len: number } | null = null;
  for (const g of chosen) {
    for (const r of g.rules) {
      const pattern = r.path.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$");
      if (new RegExp(`^${pattern}`).test(path)) {
        const len = r.path.length;
        if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
      }
    }
  }
  return best ? best.allow : true;
}
