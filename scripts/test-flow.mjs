// 학생 한 흐름 시험 — `node --test scripts/test-flow.mjs`
//  로그인·가입을 마친 뒤 「원래 가려던 곳」이 없을 때 어디로 보내는지 (lib/next-destination.ts, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeAfterLogin, nextButtonLabel, resolveAfterLogin, safeNextPath } from "../lib/next-destination.ts";
import { isClosedNow } from "../lib/program-filter.ts";
import { inboxEmptyView } from "../lib/inbox-empty.ts";

test("막 가입한 학생은 학년·지역 고르기로 간다", () => {
  assert.equal(homeAfterLogin("youth", true), "/alerts/settings");
});

test("다시 로그인한 학생은 나에게 맞는 공고로 간다", () => {
  assert.equal(homeAfterLogin("youth", false), "/alerts");
});

test("어른이나 역할을 모르는 계정은 지금처럼 마이페이지로 간다", () => {
  for (const role of ["adult", null, undefined, ""]) {
    assert.equal(homeAfterLogin(role, true), "/mypage");
    assert.equal(homeAfterLogin(role, false), "/mypage");
  }
});

test("버튼 문구가 가는 곳을 말한다", () => {
  assert.equal(nextButtonLabel("/alerts/settings"), "내 학년·지역 고르러 가기");
  assert.equal(nextButtonLabel("/alerts"), "나에게 맞는 공고 보기");
  assert.equal(nextButtonLabel("/mypage"), "내 정보로 가기");
  assert.equal(nextButtonLabel("/bookmarks"), "하던 것 이어서 하기");
});

test("버튼 문구에 판정형·행정 말투가 없다", () => {
  for (const p of ["/alerts/settings", "/alerts", "/mypage", "/x"]) {
    assert.doesNotMatch(nextButtonLabel(p), /대상|합니다|됩니다|수급|저소득|중위소득/);
  }
});

// ── 검사 #130 P2 다듬기 ──

test("앱 안 경로만 기억한다 — 주소로 풀어 봐서 출처가 그대로인지 본다", () => {
  assert.equal(safeNextPath("/alerts/settings"), "/alerts/settings");
  assert.equal(safeNextPath("/apply/dream-01?from=mine#docs"), "/apply/dream-01?from=mine#docs");
  assert.equal(safeNextPath("/a/../bookmarks"), "/bookmarks");
  for (const bad of [
    "//evil.com",
    "/\\evil.com",
    "/\\/evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
    "/\tevil",
    "/\nhttps://evil.com",
    "/%5Cevil.com".replace("%5C", "\\"),
    "",
    null,
    undefined,
    42,
  ]) {
    assert.equal(safeNextPath(bad), null, String(bad));
  }
});

test("선생님·보호자 계정은 학생 전용 화면을 기억해 뒀어도 계정 기본 화면으로 간다", () => {
  assert.equal(resolveAfterLogin("/alerts/settings", "adult", true), "/mypage");
  assert.equal(resolveAfterLogin("/alerts", "adult", false), "/mypage");
  assert.equal(resolveAfterLogin("/alerts?x=1", "adult", false), "/mypage");
  assert.equal(resolveAfterLogin("/alerts/settings", null, true), "/mypage");
  // 학생 전용이 아닌 곳은 어른도 그대로
  assert.equal(resolveAfterLogin("/bookmarks", "adult", false), "/bookmarks");
  assert.equal(resolveAfterLogin("/alerts/inbox", "adult", false), "/alerts/inbox");
});

test("학생은 기억해 둔 곳으로, 없으면 기본 화면으로 간다", () => {
  assert.equal(resolveAfterLogin("/alerts/settings", "youth", true), "/alerts/settings");
  assert.equal(resolveAfterLogin("/bookmarks", "youth", true), "/bookmarks");
  assert.equal(resolveAfterLogin("", "youth", true), "/alerts/settings");
  assert.equal(resolveAfterLogin(null, "youth", false), "/alerts");
  assert.equal(resolveAfterLogin("//evil.com", "youth", false), "/alerts");
});

test("이번 모집이 끝났는지 — 공고 목록과 같은 기준", () => {
  const today = "2026-12-09";
  assert.equal(isClosedNow({ apply_deadline: null, reopen_note: null }, today), false);
  assert.equal(isClosedNow({ apply_deadline: "2026-12-09", reopen_note: null }, today), false);
  assert.equal(isClosedNow({ apply_deadline: "2026-12-08", reopen_note: null }, today), true);
  assert.equal(isClosedNow({ apply_deadline: null, reopen_note: "보통 3월에 모집해요" }, today), true);
});

// ── 검사 #131 다듬기 ──

test("점 경로를 풀면 남의 사이트가 되는 주소는 거절한다 (#131 P1)", () => {
  for (const bad of [
    "/.//evil.com",
    "/..//evil.com",
    "/a/..//evil.com",
    "/a/%2e%2e//evil.com",
    "/a/%2E%2E//evil.com",
    "/%2e//evil.com",
    "/././/evil.com",
    "/a/b/../..//evil.com",
    "/a/.%2e//evil.com",
    "/.\\evil.com",
    "/a/..\\evil.com",
    "/.\\/evil.com",
    "/%2e%2e/\\evil.com",
  ]) {
    assert.equal(safeNextPath(bad), null, bad);
  }
  // 퍼센트로 쓴 슬래시·역슬래시는 풀리지 않고 그대로 남아 씨드온 안 경로다
  assert.equal(safeNextPath("/%2f%2fevil.com"), "/%2f%2fevil.com");
  assert.equal(safeNextPath("/%5cevil.com"), "/%5cevil.com");
  // 결과는 언제나 "/" 하나로 시작한다
  for (const ok of ["/a/../bookmarks", "/./alerts", "/a/%2e%2e/bookmarks"]) {
    const out = safeNextPath(ok);
    assert.ok(out && out[0] === "/" && out[1] !== "/" && out[1] !== "\\", ok);
  }
});

test("끝 슬래시가 붙어도 학생 전용 화면으로 본다 (#131 P2)", () => {
  assert.equal(resolveAfterLogin("/alerts/", "adult", false), "/mypage");
  assert.equal(resolveAfterLogin("/alerts/settings/", "adult", true), "/mypage");
  assert.equal(resolveAfterLogin("/alerts/settings/?x=1", "adult", true), "/mypage");
  assert.equal(resolveAfterLogin("/alerts/./settings", "adult", true), "/mypage");
  assert.equal(resolveAfterLogin("/alerts/settings/", "youth", true), "/alerts/settings/");
});

test("빈 알림함은 까닭을 아는 만큼만 말한다", () => {
  assert.equal(inboxEmptyView("failed").title, "알림을 불러오지 못했어요");
  assert.equal(inboxEmptyView({ tracked: 2, missing: 2 }).title, "알림을 불러오지 못했어요");
  const partial = inboxEmptyView({ tracked: 3, missing: 1 });
  assert.doesNotMatch(partial.body, /알려 줄 건 없어요/);
  assert.match(partial.body, /불러오지 못해서/);
  assert.match(inboxEmptyView({ tracked: 2, missing: 0 }).body, /지금 알려 줄 건 없어요/);
  assert.match(inboxEmptyView({ tracked: 0, missing: 0 }).body, /눌러 두면/);
  for (const m of ["failed", { tracked: 0, missing: 0 }, { tracked: 1, missing: 0 }, { tracked: 3, missing: 1 }]) {
    const v = inboxEmptyView(m);
    assert.doesNotMatch(v.title + v.body, /합니다|됩니다|수급|저소득|중위소득|대상자/);
  }
});
