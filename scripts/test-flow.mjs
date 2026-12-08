// 학생 한 흐름 시험 — `node --test scripts/test-flow.mjs`
//  로그인·가입을 마친 뒤 「원래 가려던 곳」이 없을 때 어디로 보내는지 (lib/next-destination.ts, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeAfterLogin, nextButtonLabel, resolveAfterLogin, safeNextPath } from "../lib/next-destination.ts";
import { isClosedNow } from "../lib/program-filter.ts";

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
