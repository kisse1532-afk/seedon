// 공공데이터 API 셋을 같은 모양으로 맞추는 규칙 (scripts/fetch-public-programs.mjs가 쓴다. 시험: scripts/test-pilot.mjs)
//
// API 문서 (2026-12-16 확인)
//  - 보조금24(행정안전부 공공서비스 혜택): https://www.data.go.kr/data/15113968/openapi.do
//  - 복지로(중앙부처 복지서비스):         https://www.data.go.kr/data/15090532/openapi.do
//  - e청소년(청소년활동 인증 프로그램):   https://www.data.go.kr/data/15069276/openapi.do

const YOUTH = /청소년|중학생|고등학생|중·고|중고등|초·중·고|초중고|학교\s*밖|대학\s*입학/;
const ADULT_ONLY = /영유아|임산부|노인|어르신|고령자|농업인|어업인|소상공인|제대군인|국가유공자/;

/** 씨드온 화면에 그대로 나가면 안 되는 말이 원문에 있는지 — 있으면 운영자가 풀어 써야 한다(CLAUDE.md 규칙 1·3) */
const HARD = /저소득\S*|지원\s*대상자|취약\s*계층|결손\s*가정|차상위\S*|수급자\S*|중위\s*소득|소득\s*인정액|가구원|산정|선정/g;

const clean = (v) =>
  String(v ?? "")
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

/** 응답이 XML뿐인 API라 필요한 칸만 꺼낸다. 중첩 없는 목록(item/servList)만 다룬다. */
export function xmlRows(xml, tag) {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map(([, body]) =>
    Object.fromEntries([...body.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)].map(([, k, v]) => [k, clean(v)])),
  );
}

/** 2026-12-31 · 2026.12.31 · 20261231 → 2026-12-31. 글로만 적힌 기한은 짐작하지 않고 null */
export function toDate(v) {
  const m = /(20\d{2})[.\-/년\s]*(\d{1,2})[.\-/월\s]*(\d{1,2})/.exec(String(v ?? ""));
  if (!m) return null;
  const d = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const t = new Date(`${d}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d ? d : null;
}

/** https만. http로 온 정부 주소는 https로 바꾸고, 주소가 없으면 그 서비스 대문을 쓴다 */
export function httpsUrl(v, fallback) {
  try {
    const u = new URL(clean(v).replace(/^http:/i, "https:"));
    return u.protocol === "https:" && !u.username && u.href.length <= 1000 ? u.href : fallback;
  } catch {
    return fallback;
  }
}

const row = (source, id, o) => ({
  source,
  external_id: String(id).slice(0, 200),
  title: clean(o.title).slice(0, 300),
  org: (clean(o.org) || "기관 확인 필요").slice(0, 100),
  url: o.url,
  posted_on: o.posted ?? null,
  period_start: null,
  period_end: o.end ?? null,
  // 사람이 쉬운 말로 고칠 재료. 원문 그대로이고 학생에게 바로 보이지 않는다
  material: { summary: clean(o.summary), who: clean(o.who), how: clean(o.how), what: clean(o.what), phone: clean(o.phone) },
});

export const fromGov24 = (r) =>
  row("gov24", r["서비스ID"], {
    title: r["서비스명"], org: r["소관기관명"], url: httpsUrl(r["상세조회URL"], "https://www.gov.kr/"),
    // 「2026.01.01~2026.12.31」이면 뒤 날짜가 마감이다. 날짜가 하나도 없으면(상시 등) 비워 둔다
    end: toDate(String(r["신청기한"] ?? "").split(/~|∼|부터/).at(-1)), posted: null,
    summary: r["서비스목적요약"], who: r["지원대상"], how: r["신청방법"], what: r["지원내용"], phone: r["전화문의"],
  });
export const fromBokjiro = (r) =>
  row("bokjiro", r.servId, {
    title: r.servNm, org: r.jurMnofNm || r.jurOrgNm, url: httpsUrl(r.servDtlLink, "https://www.bokjiro.go.kr/"),
    posted: toDate(r.svcfrstRegTs), summary: r.servDgst, who: r.trgterIndvdlArray, phone: r.rprsCtadr,
  });
export const fromYouthGo = (r) =>
  row("youth-go", r.key2 || r.nums, {
    title: r.pgmNm, org: r.organNm, url: "https://www.youth.go.kr/", posted: toDate(r.sdate),
    summary: "", who: r.target, what: r.price ? `참가비: ${r.price}` : "",
  });

/** 중·고등학생이 볼 만한 것만. e청소년 자료는 전부 청소년 활동이라 그대로 둔다 */
export function isForYouth(x) {
  if (x.source === "youth-go") return !/초등/.test(x.material.who) || /중|고/.test(x.material.who);
  const all = [x.title, x.material.summary, x.material.who].join(" ");
  return YOUTH.test(all) && !ADULT_ONLY.test(x.title);
}

const key = (t) => t.replace(/20\d{2}년?/g, "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();

/** 같은 사업이 두 곳에 올라온 것은 먼저 온 것 하나만. 이미 씨드온에 있는 이름도 뺀다 */
export function dedupe(rows, existingTitles = []) {
  const seen = new Set(existingTitles.map(key));
  return rows.filter((r) => {
    const ids = [`${r.source}|${r.external_id}`, key(r.title)];
    if (!r.title || !r.external_id || r.external_id === "undefined" || ids.some((i) => seen.has(i))) return false;
    ids.forEach((i) => seen.add(i));
    return true;
  });
}

/** 검수함에 같이 넣는 쉬운 말 초안 재료. toPlain은 lib/pilot/notice-rules.ts */
export function plainDraft(x, toPlain) {
  const m = x.material;
  const hard = [...new Set([x.title, m.summary, m.who, m.how, m.what].join(" ").match(HARD) ?? [])];
  return {
    description: toPlain(m.summary || m.what).slice(0, 600),
    who: toPlain(m.who).slice(0, 600),
    apply_method: toPlain(m.how).slice(0, 600),
    phone: m.phone.slice(0, 60),
    link_kind: "info",
    // 이 말들은 기계가 바꾸지 않는다. 실제 금액·쉬운 문장으로 사람이 고쳐야 게시할 수 있다
    must_rewrite: hard,
    note: "공공데이터 원문에서 옮긴 초안이에요. 공식 페이지에서 금액·기간을 확인한 뒤 고쳐 주세요.",
  };
}
