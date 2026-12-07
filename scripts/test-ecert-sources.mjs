// 「어디서 뗄 수 있나요」 안내 시험 — `node --test scripts/test-ecert-sources.mjs`
//  (lib/ecert-sources.ts, lib/program-docs.ts)
//  - 서류 × 앱 줄마다 근거 URL과 확인 날짜가 있다 (빠지면 깨진다)
//  - 링크는 공식 웹 주소(https)만, 앱 내부 주소(supertoss:// 등)는 없다
//  - 교차 확인에서 「목록에 없다」고 나온 조합이 들어가지 않았다
//  - 문구: 금지어 0, 「~요」 말투, 1회 열람·열람용 PDF를 내는 방법으로 안내하지 않음
//  - 부모님이 떼는 서류에 학생용 주의(만 14~16세 토스 신분증)가 붙지 않는다 (로드 정정 2026-12-07)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  APP_GUIDE,
  CERT_SOURCES,
  ECERT_APP_CAUTION,
  ECERT_HOW_TO_SEND,
  ECERT_NO_UPLOAD,
  ECERT_PARENT_APP_CAUTION,
  GOV24_GUIDE,
  GOV24_HOW_TO,
  GOV24_HOW_TO_PARENT,
  ecertView,
  gov24SearchHref,
} from "../lib/ecert-sources.ts";
import { PROGRAM_DOCS } from "../lib/program-docs.ts";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isHttps = (u) => {
  try {
    return new URL(u).protocol === "https:";
  } catch {
    return false;
  }
};
/** 정확히 그 호스트이거나 점 경계가 있는 하위 도메인 (nottoss.im 같은 건 안 됨) */
const onHost = (u, host) => {
  const h = new URL(u).hostname;
  return h === host || h.endsWith("." + host);
};
const APP_HOST = { toss: "toss.im", kakao: "kakao.com", naver: "naver.com" };
const PUBLIC_HOSTS = ["gov.kr", "scourt.go.kr", "nhis.or.kr"];

test("서류마다 공공 발급 근거 URL과 확인 날짜가 있다", () => {
  for (const [kind, s] of Object.entries(CERT_SOURCES)) {
    assert.ok(Array.isArray(s.publicEvidence) && s.publicEvidence.length > 0, `${kind}: 공공 근거 URL이 없어요`);
    for (const u of s.publicEvidence) {
      assert.ok(isHttps(u), `${kind}: 근거 ${u}`);
      assert.ok(PUBLIC_HOSTS.some((h) => onHost(u, h)), `${kind}: 공공 기관 주소가 아니에요 ${u}`);
    }
    assert.match(s.checkedOn ?? "", DATE, `${kind}: 확인 날짜`);
    assert.ok(s.searchName.trim().length > 0, `${kind}: 찾을 이름`);
    assert.ok(s.fallback?.trim(), `${kind}: 앱이 어려울 때 갈 곳`);
  }
});

test("앱 줄마다 그 앱 공식 도메인의 근거 URL이 있다", () => {
  for (const [kind, s] of Object.entries(CERT_SOURCES)) {
    assert.equal(new Set(s.apps).size, s.apps.length, `${kind}: 앱 겹침`);
    for (const a of s.apps) {
      const u = s.appEvidence?.[a];
      assert.ok(u && isHttps(u), `${kind}: ${a} 근거 URL이 없어요`);
      assert.ok(onHost(u, APP_HOST[a]), `${kind}: ${a} 근거가 공식 도메인이 아니에요 ${u}`);
    }
    for (const a of Object.keys(s.appEvidence ?? {})) assert.ok(s.apps.includes(a), `${kind}: 안 쓰는 앱 근거 ${a}`);
  }
});

test("앱 안내도 근거 URL·날짜가 있고, 링크는 공식 https 주소만", () => {
  for (const [app, g] of Object.entries(APP_GUIDE)) {
    assert.ok(g.evidence.length > 0, `${app} 근거`);
    for (const u of g.evidence) assert.ok(isHttps(u), `${app} 근거 ${u}`);
    assert.match(g.checkedOn, DATE);
    assert.ok(isHttps(g.href), `${app} 링크 ${g.href}`);
  }
  assert.ok(GOV24_GUIDE.evidence.length > 0);
  assert.match(GOV24_GUIDE.checkedOn, DATE);
  assert.ok(isHttps(gov24SearchHref("가족관계증명서")));
  const official = {
    toss: "paper.toss.im",
    kakao: "digitaldocs.kakao.com",
    naver: "certificate.nid.naver.com",
  };
  assert.deepEqual(Object.keys(APP_GUIDE).sort(), Object.keys(official).sort());
  for (const [app, host] of Object.entries(official)) assert.equal(new URL(APP_GUIDE[app].href).hostname, host);
});

test("앱 내부 주소는 쓰지 않는다", () => {
  const all = JSON.stringify({ APP_GUIDE, CERT_SOURCES, GOV24_GUIDE });
  assert.ok(!/supertoss:|kakaotalk:|naversearchapp:|onelink\.me|intent:/.test(all));
});

test("교차 확인에서 「목록에 없다」고 나온 조합은 넣지 않는다", () => {
  // 토스: 가족관계증명서·초중고 재학증명서 없음 (Codex·Gemini 둘 다)
  assert.ok(!CERT_SOURCES["family-relation"].apps.includes("toss"));
  assert.deepEqual(CERT_SOURCES["school-enrollment"].apps, []);
  // 학교생활기록부: 정부24 기준이 졸업자라 재학생이 앱에서 뗄 근거가 없다 (PR #127 검토)
  assert.deepEqual(CERT_SOURCES["school-record"].apps, []);
});

test("학교 행정실은 학교 서류에만 안내한다", () => {
  const school = new Set(["school-enrollment", "school-record"]);
  for (const [kind, s] of Object.entries(CERT_SOURCES)) {
    const t = [s.fallback, s.gov24Note ?? "", s.appNote ?? ""].join(" ");
    if (!school.has(kind)) assert.ok(!t.includes("행정실"), `${kind}: ${t}`);
  }
  assert.ok(!ECERT_APP_CAUTION.includes("행정실"));
});

test("토스 신분증 조건을 알린다", () => {
  assert.match(ECERT_APP_CAUTION, /토스/);
  assert.match(ECERT_APP_CAUTION, /신분증/);
});

test("체크리스트가 가리키는 증명서 종류는 다 표에 있다", () => {
  for (const [id, d] of Object.entries(PROGRAM_DOCS))
    for (const i of d.items) if (i.cert) assert.ok(CERT_SOURCES[i.cert], `${id}/${i.key}: ${i.cert}`);
});

const BANNED = [
  "저소득", "지원대상자", "취약계층", "결손", "차상위", "수급", "교육급여", "소득", "기초생활",
  "한부모", "중위", "가구원", "산정", "선정", "합니다", "됩니다", "업로드",
  // Gemini 지적: 기관이 안 받아 줄 수 있어 내는 방법으로 안내하지 않는다
  "1회 열람", "열람용", "PDF", "저장하기",
];

const sentences = [
  ECERT_APP_CAUTION,
  ECERT_HOW_TO_SEND,
  ECERT_NO_UPLOAD,
  ECERT_PARENT_APP_CAUTION,
  GOV24_HOW_TO,
  GOV24_HOW_TO_PARENT,
  ...Object.values(CERT_SOURCES).flatMap((s) => [s.fallback, s.gov24Note, s.appNote].filter(Boolean)),
  ...Object.keys(CERT_SOURCES).flatMap((k) => {
    const v = ecertView(k);
    return [v.lead, v.caution, v.gov24HowTo].filter(Boolean);
  }),
];

test("문구에 금지어가 없고 「~요」로 끝난다", () => {
  const shown = [
    ...sentences,
    ...Object.values(APP_GUIDE).flatMap((g) => [g.name, g.path ?? ""]),
    ...Object.values(CERT_SOURCES).map((s) => s.searchName),
  ];
  for (const s of shown) for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
  for (const s of sentences) assert.match(s.trim(), /요\.$/, s);
});

test("화면 파일에도 1회 열람·열람용 PDF 안내가 없다", () => {
  const src = readFileSync(new URL("../app/apply/[programId]/EcertSources.tsx", import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");
  for (const w of BANNED) assert.ok(!src.includes(w), `EcertSources.tsx에 「${w}」`);
});

test("씨드온은 서류를 받지 않는다는 문장이 그대로 있다", () => {
  assert.equal(ECERT_NO_UPLOAD, "뗀 서류는 신청하는 곳에 바로 내요. 씨드온에는 올리지 않아요.");
});

// ── 누가 떼나 (로드 정정 2026-12-07: 서류는 부모님이 뗀다) ──────────────────

const PARENT_CERTS = ["resident-register", "family-relation", "nhis-status", "nhis-payment"];
const STUDENT_CERTS = ["school-enrollment", "school-record"];
const viewText = (v) => [v.lead, v.gov24HowTo, v.gov24Note, v.fallback, v.appNote, v.caution].filter(Boolean).join(" ");

test("서류마다 누가 떼는지 정해져 있다 — 부모님 이름 서류는 부모님, 학교 서류는 나", () => {
  for (const [kind, s] of Object.entries(CERT_SOURCES)) assert.ok(["me", "parent"].includes(s.issuer), `${kind}: issuer`);
  for (const k of PARENT_CERTS) assert.equal(CERT_SOURCES[k].issuer, "parent", k);
  for (const k of STUDENT_CERTS) assert.equal(CERT_SOURCES[k].issuer, "me", k);
});

test("부모님 서류에 학생용 주의(토스 신분증·만 14~16세)가 붙으면 깨진다", () => {
  for (const [kind, s] of Object.entries(CERT_SOURCES)) {
    if (s.issuer !== "parent") continue;
    const v = ecertView(kind);
    const t = viewText(v);
    assert.notEqual(v.caution, ECERT_APP_CAUTION, `${kind}: 학생용 주의가 붙었어요`);
    for (const w of ["만 14", "14~16", "신분증", "내 이름으로 된 휴대폰", "은행 계좌"])
      assert.ok(!t.includes(w), `${kind}: 부모님 서류에 학생용 문구 「${w}」`);
    // 부모님 기준 안내가 맨 위에, 앱이 있으면 부모님 기준 주의가 붙는다
    assert.match(v.lead ?? "", /^부모님 이름으로 나오는 서류예요\. 부모님이 .+에서 떼서 신청하는 곳에 내요\.$/, kind);
    for (const a of v.apps) assert.ok(v.lead.includes(APP_GUIDE[a].name), `${kind}: ${a}가 안내에 없어요`);
    if (v.apps.length > 0) assert.equal(v.caution, ECERT_PARENT_APP_CAUTION, kind);
    assert.equal(v.gov24HowTo, GOV24_HOW_TO_PARENT, kind);
    assert.match(s.fallback, /부모님이/, `${kind}: 앱이 어려울 때도 부모님이 가요`);
  }
});

test("가족관계증명서는 토스 없이 「카카오톡·네이버」로 안내한다", () => {
  assert.equal(
    ecertView("family-relation").lead,
    "부모님 이름으로 나오는 서류예요. 부모님이 카카오톡·네이버에서 떼서 신청하는 곳에 내요.",
  );
  assert.equal(
    ecertView("resident-register").lead,
    "부모님 이름으로 나오는 서류예요. 부모님이 카카오톡·네이버·토스에서 떼서 신청하는 곳에 내요.",
  );
});

test("학생 서류는 학생 기준 — 부모님 안내가 붙지 않고, 앱이 생기면 학생용 주의가 붙는다", () => {
  for (const k of STUDENT_CERTS) {
    const v = ecertView(k);
    assert.equal(v.lead, undefined, k);
    assert.equal(v.gov24HowTo, GOV24_HOW_TO, k);
    assert.ok(!viewText(v).includes(ECERT_PARENT_APP_CAUTION), k);
  }
  // 지금 학생 서류는 앱이 없어 주의가 안 보인다. 앱이 생기면 학생용 주의가 붙는지 잠깐 바꿔서 본다
  const s = CERT_SOURCES["school-enrollment"];
  const saved = s.apps;
  try {
    s.apps = ["naver"];
    assert.equal(ecertView("school-enrollment").caution, ECERT_APP_CAUTION);
  } finally {
    s.apps = saved;
  }
});

test("체크리스트의 「누가 준비」가 증명서를 떼는 사람과 맞다", () => {
  for (const [id, d] of Object.entries(PROGRAM_DOCS))
    for (const i of d.items) {
      if (!i.cert) continue;
      const issuer = CERT_SOURCES[i.cert].issuer;
      assert.ok(i.who.includes(issuer), `${id}/${i.key}: ${i.cert}는 ${issuer}가 떼는데 who=${i.who}`);
    }
});
