// 부모님 서류 부탁 링크 시험 — `node --test scripts/test-parent-request.mjs`
//  (lib/parent-request.ts, lib/program-docs.ts parentHow, lib/ecert-sources.ts ecertParentView,
//   supabase/migrations/20261211_parent_doc_requests.sql, 화면 파일 문구)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PARENT_LINK_DAYS,
  SHARE_TEXT,
  SHARE_TITLE,
  dropExpired,
  expiresAtFrom,
  isToken,
  linkState,
  mergeParentDone,
  parentDocKeys,
  parseLocalLinks,
  setDone,
  toParentVoice,
  untilLabel,
} from "../lib/parent-request.ts";
import { PROGRAM_DOCS } from "../lib/program-docs.ts";
import { CERT_SOURCES, ecertParentView } from "../lib/ecert-sources.ts";

const BANNED = [
  "저소득", "지원대상자", "취약계층", "결손", "차상위", "수급", "교육급여", "소득", "기초생활",
  "한부모", "중위", "가구원", "산정", "선정", "합니다", "됩니다", "업로드",
];
const TOK = "A".repeat(43);
const TOK2 = "b_-".repeat(14) + "c";

test("링크 글자는 43글자 base64url만", () => {
  assert.ok(isToken(TOK));
  assert.ok(isToken(TOK2));
  assert.ok(!isToken("A".repeat(42)));
  assert.ok(!isToken("A".repeat(42) + "="));
  assert.ok(!isToken("../" + "A".repeat(40)));
  assert.ok(!isToken(null));
});

test("14일 뒤 끝나고, 끄면 바로 끝난다", () => {
  const now = new Date("2026-12-10T03:00:00Z");
  const exp = expiresAtFrom(now);
  assert.equal(Date.parse(exp) - now.getTime(), PARENT_LINK_DAYS * 86400000);
  assert.equal(PARENT_LINK_DAYS, 14);
  assert.equal(linkState({ expires_at: exp, revoked_at: null }, now), "active");
  assert.equal(linkState({ expires_at: exp, revoked_at: null }, new Date(Date.parse(exp))), "expired");
  assert.equal(linkState({ expires_at: exp, revoked_at: now.toISOString() }, now), "revoked");
  assert.equal(linkState({ expires_at: "이상한 값", revoked_at: null }, now), "expired");
  assert.equal(untilLabel("2026-12-24T03:00:00Z"), "12월 24일까지 열려요");
  assert.equal(untilLabel("2026-12-24T16:00:00Z"), "12월 25일까지 열려요"); // 한국 시간
});

test("링크에는 부모님이 준비하는 서류만 실린다", () => {
  assert.deepEqual(parentDocKeys(PROGRAM_DOCS["gg-youth-scholar-01"].items), ["form", "resident", "resident-abstract"]);
  assert.deepEqual(parentDocKeys(PROGRAM_DOCS["contest-icm-comic-01"].items), ["guardian"]);
  assert.deepEqual(parentDocKeys(PROGRAM_DOCS["dream-01"].items), []);
});

test("「다 했어요」는 부탁한 서류 키만 받는다", () => {
  const allowed = ["form", "resident"];
  assert.deepEqual(setDone([], allowed, "resident", true), ["resident"]);
  assert.deepEqual(setDone(["resident"], allowed, "form", true), ["form", "resident"]);
  assert.deepEqual(setDone(["form", "resident"], allowed, "form", false), ["resident"]);
  assert.deepEqual(setDone(["resident"], allowed, "evil", true), ["resident"]);
  assert.deepEqual(setDone(["resident", "evil"], allowed, "resident", true), ["resident"]);
});

test("부모님 표시는 학생 체크리스트에 더하기만 한다", () => {
  assert.deepEqual(mergeParentDone(["bankbook"], ["resident"]), ["bankbook", "resident"]);
  assert.equal(mergeParentDone(["resident"], ["resident"]), null);
  assert.equal(mergeParentDone(["bankbook"], []), null);
});

test("폰에 기억한 링크는 이상한 값을 버리고, 끝난 건 잊는다", () => {
  const good = { token: TOK, manage: TOK2, expiresAt: "2026-12-24T00:00:00Z" };
  const links = parseLocalLinks(
    JSON.stringify({ a: good, b: { ...good, token: "짧음" }, c: { ...good, expiresAt: "x" }, d: 3, "": good }),
  );
  assert.deepEqual(Object.keys(links), ["a"]);
  assert.deepEqual(parseLocalLinks("{망가짐"), {});
  assert.deepEqual(parseLocalLinks("[]"), {});
  assert.deepEqual(dropExpired(links, new Date("2026-12-25T00:00:00Z")), {});
  assert.deepEqual(Object.keys(dropExpired(links, new Date("2026-12-11T00:00:00Z"))), ["a"]);
});

test("공유 글에는 공고 이름이 없고 금지어도 없다", () => {
  for (const s of [SHARE_TEXT, SHARE_TITLE]) {
    for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
    for (const d of Object.keys(PROGRAM_DOCS)) assert.ok(!s.includes(d));
  }
  assert.match(SHARE_TEXT, /요\.$/);
});

test("부모님 화면 문장 — 부모님께 하는 말, 학생 말(「내 이름」) 없음, 금지어 0", () => {
  assert.equal(toParentVoice("앱이 어려우면 부모님이 주민센터에 가서 떼요."), "앱이 어려우면 주민센터에 가서 떼요.");
  const texts = [];
  for (const d of Object.values(PROGRAM_DOCS)) {
    for (const i of d.items) {
      if (!i.who.includes("parent")) {
        assert.equal(i.parentHow, undefined, `${i.key}: 부모님 서류가 아닌데 parentHow`);
        continue;
      }
      texts.push(i.parentHow ?? i.how);
    }
  }
  for (const [kind, src] of Object.entries(CERT_SOURCES)) {
    const v = ecertParentView(kind);
    if (src.issuer !== "parent") {
      assert.equal(v, undefined, `${kind}: 학생 서류는 부모님 화면에 안 실린다`);
      continue;
    }
    assert.ok(v && v.lead && v.lead.length >= 1, kind);
    assert.match(v.lead[0], /에서 떼서 신청하는 곳에 내요\.$/, kind);
    texts.push(...v.lead, v.office.howTo, v.office.note ?? "", v.fallback, v.appNote ?? "", v.caution ?? "", v.paper ?? "");
  }
  for (const s of texts.filter(Boolean)) {
    for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
    assert.ok(!/(^|[\s(])내(가|\s)|나 또는/.test(s), `학생 말투: ${s}`);
    assert.match(s.trim(), /요[.)]?$/, `「~해요」체: ${s}`);
  }
});

test("새 화면 문구에 금지어가 없다", () => {
  for (const f of [
    "app/parent/ParentDocsView.tsx",
    "app/parent/ParentDoneList.tsx",
    "app/parent/[token]/page.tsx",
    "app/apply/[programId]/ParentLinkPanel.tsx",
    "app/demo/parent/page.tsx",
  ]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    for (const w of BANNED) assert.ok(!src.includes(w), `${f}: 「${w}」`);
  }
});

test("부모님 화면은 이름·연락처·주민등록번호 입력 칸이 없고, 검색·referrer를 막는다", () => {
  const view = readFileSync(new URL("../app/parent/ParentDocsView.tsx", import.meta.url), "utf8");
  const list = readFileSync(new URL("../app/parent/ParentDoneList.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../app/parent/[token]/page.tsx", import.meta.url), "utf8");
  for (const src of [view, list, page]) {
    assert.ok(!/<input|<textarea|type="file"/.test(src), "입력 칸이 있으면 안 된다");
  }
  assert.match(page, /index: false/);
  assert.match(page, /referrer: "no-referrer"/);
  assert.match(page, /safeTitle\(/, "공고 이름은 허용 목록으로만 보인다");
});

test("표: 해시만 저장, 화면 키에 권한 없음, 14일 상한, 사람 칸 없음", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261211_parent_doc_requests.sql", import.meta.url), "utf8");
  const body = sql.replace(/--.*$/gm, "");
  assert.match(body, /token_hash text not null unique/);
  assert.match(body, /manage_hash text not null/);
  assert.match(body, /enable row level security/);
  assert.match(body, /revoke all on public\.parent_doc_requests from anon, authenticated/);
  assert.doesNotMatch(body, /grant [^;]* to (anon|authenticated)/);
  assert.match(body, /interval '14 days'/);
  assert.match(body, /done_keys <@ doc_keys/);
  for (const col of ["user_id", "phone", "name text", "email", "rrn", "ip"]) {
    assert.ok(!new RegExp(`\\b${col}\\b`).test(body), `사람을 알아보는 칸 「${col}」`);
  }
});

test("링크를 씨드온이 보내지 않는다 — 메일·문자·푸시 코드 없음", () => {
  for (const f of [
    "lib/parent-request-server.ts",
    "app/apply/[programId]/parent-link-actions.ts",
    "app/parent/actions.ts",
  ]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    assert.ok(!/web-push|sendMail|resend|nodemailer|sms/i.test(src), f);
  }
});
