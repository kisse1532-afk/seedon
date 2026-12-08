// 학생 한 흐름 시험 — `node --test scripts/test-flow.mjs`
//  로그인·가입을 마친 뒤 「원래 가려던 곳」이 없을 때 어디로 보내는지 (lib/next-destination.ts, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeAfterLogin, nextButtonLabel } from "../lib/next-destination.ts";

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
