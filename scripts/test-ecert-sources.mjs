// 「어디서 뗄 수 있나요」 안내 시험 — `node --test scripts/test-ecert-sources.mjs`
//  (lib/ecert-sources.ts, lib/program-docs.ts)
//  - 서류 × 앱 줄마다 근거 URL과 확인 날짜가 있다 (빠지면 깨진다)
//  - 링크는 공식 웹 주소(https)만, 앱 내부 주소(supertoss:// 등)는 없다
//  - 교차 확인에서 「목록에 없다」고 나온 조합이 들어가지 않았다
//  - 문구: 금지어 0, 「~요」 말투, 1회 열람·열람용 PDF를 내는 방법으로 안내하지 않음
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  APP_GUIDE,
  CERT_SOURCES,
  ECERT_APP_CAUTION,
  ECERT_HOW_TO_SEND,
  ECERT_NO_UPLOAD,
  ECERT_PARENT_NOTE,
  GOV24_GUIDE,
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

test("서류마다 근거 URL과 확인 날짜가 있다", () => {
  for (const [kind, s] of Object.entries(CERT_SOURCES)) {
    assert.ok(Array.isArray(s.evidence) && s.evidence.length > 0, `${kind}: 근거 URL이 없어요`);
    for (const u of s.evidence) assert.ok(isHttps(u), `${kind}: 근거 ${u}`);
    assert.match(s.checkedOn ?? "", DATE, `${kind}: 확인 날짜`);
    // 앱이 있으면 앱마다 근거가 하나 이상 있어야 한다 — 그 앱 도메인의 공식 목록
    const host = { toss: "toss.im", kakao: "kakao.com", naver: "naver.com" };
    for (const a of s.apps) {
      assert.ok(
        s.evidence.some((u) => new URL(u).hostname.endsWith(host[a])),
        `${kind}: ${a} 근거 URL이 없어요`
      );
    }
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
  ...Object.values(ECERT_PARENT_NOTE),
  ...Object.values(CERT_SOURCES).flatMap((s) => (s.alsoAt ? [s.alsoAt] : [])),
];

test("문구에 금지어가 없고 「~요」로 끝난다", () => {
  const shown = [
    ...sentences,
    GOV24_GUIDE.path,
    ...Object.values(APP_GUIDE).flatMap((g) => [g.name, g.path ?? ""]),
    ...Object.values(CERT_SOURCES).map((s) => s.searchName),
  ];
  for (const s of shown) for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
  for (const s of sentences) assert.match(s.trim(), /요\.$/, s);
});

test("씨드온은 서류를 받지 않는다는 문장이 그대로 있다", () => {
  assert.equal(ECERT_NO_UPLOAD, "뗀 서류는 신청하는 곳에 바로 내요. 씨드온에는 올리지 않아요.");
});
