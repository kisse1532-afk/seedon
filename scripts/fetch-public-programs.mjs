#!/usr/bin/env node
// 공공데이터에서 청소년 지원사업 모으기 → 쉬운 말 초안 → 검수함
//
//   node scripts/fetch-public-programs.mjs                모아서 .pages/public-programs.json 에만 적는다 (DB에 안 넣음)
//   node scripts/fetch-public-programs.mjs --pages 3      API마다 최대 3쪽까지 (기본 1쪽 100건)
//   node scripts/fetch-public-programs.mjs --write        검수함(collected_notices)에 넣는다. 게시는 안 한다
//
// 열쇠: 환경변수 DATA_GO_KR_API_KEY — 공공데이터포털(data.go.kr)에서 아래 세 API를 「활용신청」하면 나오는
//       「일반 인증키(Decoding)」. 없으면 안내만 하고 조용히 끝난다(오류 아님). 열쇠는 화면에 찍지 않는다.
// --write는 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 셸에 직접 있어야 하고, 먼저
//       supabase/migrations/20261216_pilot_flow.sql 이 적용돼 있어야 한다.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import "./lib/ts-alias.mjs";
import { dedupe, fromBokjiro, fromGov24, fromYouthGo, isForYouth, plainDraft, xmlRows } from "./lib/public-programs.mjs";

const { toPlain } = await import("@/lib/pilot/notice-rules");

const args = process.argv.slice(2);
const write = args.includes("--write");
const pages = Math.min(20, Math.max(1, Number(args[args.indexOf("--pages") + 1]) || 1));
const API_KEY = process.env.DATA_GO_KR_API_KEY?.trim();
const SIZE = 100;

if (!API_KEY) {
  console.log(`공공데이터 열쇠가 아직 없어서 아무것도 모으지 않았어요. (오류가 아니에요)

열쇠 받는 법
  1. https://www.data.go.kr 에 로그인
  2. 아래 세 개를 열고 「활용신청」
     · 보조금24   https://www.data.go.kr/data/15113968/openapi.do
     · 복지로     https://www.data.go.kr/data/15090532/openapi.do
     · e청소년    https://www.data.go.kr/data/15069276/openapi.do
  3. 마이페이지의 「일반 인증키(Decoding)」를 환경변수 DATA_GO_KR_API_KEY에 넣고 다시 실행`);
  process.exit(0);
}

const APIS = [
  {
    name: "보조금24",
    url: (page) => ["https://api.odcloud.kr/api/gov24/v3/serviceList", { page, perPage: SIZE, returnType: "JSON" }],
    rows: (text) => JSON.parse(text).data ?? [],
    map: fromGov24,
  },
  {
    name: "복지로",
    // lifeArray 003 = 청소년(생애주기). 코드가 바뀌어도 아래 isForYouth가 한 번 더 거른다
    url: (pageNo) => [
      "https://apis.data.go.kr/B554287/NationalWelfareInformationsV001/NationalWelfarelistV001",
      { callTp: "L", pageNo, numOfRows: SIZE, srchKeyCode: "003", lifeArray: "003" },
    ],
    rows: (text) => xmlRows(text, "servList"),
    map: fromBokjiro,
  },
  {
    name: "e청소년",
    url: (pageNo) => {
      const day = (n) => new Date(Date.now() + 9 * 3600_000 - n * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
      return ["https://apis.data.go.kr/1383000/YouthActivInfoCertiSrvc2/getCertiProgrmList", { pageNo, numOfRows: SIZE, sdate: day(180), edate: day(0) }];
    },
    rows: (text) => xmlRows(text, "item"),
    map: fromYouthGo,
  },
];

const hide = (s) => String(s).replaceAll(API_KEY, "(열쇠)").replaceAll(encodeURIComponent(API_KEY), "(열쇠)");

async function load(api) {
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const [base, query] = api.url(p);
    const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(query).map(([k, v]) => [k, String(v)])), serviceKey: API_KEY });
    const res = await fetch(`${base}?${qs}`, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "seedon-public-data/1.0" } });
    const text = await res.text();
    // data.go.kr은 열쇠가 틀려도 200으로 오류 글을 준다
    const problem = /<(?:returnAuthMsg|errMsg|resultMsg|resultMessage)>([^<]*)</.exec(text)?.[1];
    if (!res.ok) throw new Error(`응답 ${res.status}`);
    const rows = api.rows(text);
    if (rows.length === 0 && problem && !/NORMAL|SUCCESS|정상/i.test(problem)) throw new Error(problem);
    out.push(...rows.map(api.map));
    if (rows.length < SIZE) break;
    await new Promise((r) => setTimeout(r, 500)); // 기관 서버에 몰아 부르지 않는다
  }
  return out;
}

const all = [];
let ok = 0;
for (const api of APIS) {
  try {
    const rows = await load(api);
    const fit = rows.filter(isForYouth);
    ok++;
    console.log(`· ${api.name}: ${rows.length}건 중 청소년용 ${fit.length}건`);
    all.push(...fit);
  } catch (e) {
    console.log(`· ${api.name}: 못 가져왔어요 — ${hide(e instanceof Error ? e.message : e)}`);
  }
}
if (ok === 0) {
  console.error("세 곳 모두 못 가져왔어요. 활용신청이 승인됐는지, 열쇠가 「Decoding」인지 확인해 주세요.");
  process.exit(1);
}

const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const headers = { apikey: service ?? "", authorization: `Bearer ${service}`, "content-type": "application/json" };
if (write && (!base || !service)) {
  console.error("--write에는 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요해요. 아무것도 넣지 않았어요.");
  process.exit(1);
}

let existing = [];
if (write) {
  const res = await fetch(`${base}/rest/v1/programs?select=title&limit=5000`, { headers });
  if (!res.ok) {
    console.error(`이미 있는 공고를 못 읽어서 멈췄어요 (응답 ${res.status}). 아무것도 넣지 않았어요.`);
    process.exit(1);
  }
  existing = (await res.json()).map((p) => p.title);
}

const queue = dedupe(all, existing).map(({ material, ...r }) => ({ ...r, plain_draft: plainDraft({ ...r, material }, toPlain) }));
const dir = fileURLToPath(new URL("../.pages/", import.meta.url));
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}public-programs.json`, JSON.stringify(queue, null, 2));
console.log(`\n겹친 것을 빼고 ${queue.length}건 → .pages/public-programs.json`);

if (!write) {
  console.log("DB에는 넣지 않았어요. 검수함에 넣으려면 --write를 붙여요.");
} else {
  // 이미 있는 줄은 건드리지 않는다(운영자가 버렸거나 고친 것을 되살리지 않게)
  for (let i = 0; i < queue.length; i += 200) {
    const res = await fetch(`${base}/rest/v1/collected_notices?on_conflict=source,external_id`, {
      method: "POST",
      headers: { ...headers, prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(queue.slice(i, i + 200)),
    });
    if (!res.ok) {
      console.error(`검수함에 넣다가 멈췄어요 (${i}건까지 넣음, 응답 ${res.status}).`);
      process.exit(1);
    }
  }
  console.log("검수함에 넣었어요. 학생에게는 운영자가 게시한 뒤에만 보여요.");
}
