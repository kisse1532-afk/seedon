// 안내문 첫머리 글 시험 — `node --test scripts/test-program-brief.mjs` (lib/program-brief.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROGRAM_BRIEFS,
  basisOf,
  briefFor,
  householdCond,
  mainButtonLabel,
  nextRoundText,
  sentences,
  whoFromTargets,
} from "../lib/program-brief.ts";
import { pickHomePrograms } from "../lib/home-picks.ts";

const BANNED = /저소득|지원대상자|취약계층|결손가정|차상위|수급|중위소득|소득인정액|가구원|시연|데모|가상/;

test("짧은 글: 금지어가 없고, 한 줄은 「~요.」로 끝나며 길지 않다", () => {
  for (const [id, b] of Object.entries(PROGRAM_BRIEFS)) {
    for (const s of [b.line, b.what, b.who ?? "", b.cond ?? ""]) assert.doesNotMatch(s, BANNED, `${id}: ${s}`);
    assert.match(b.line, /요\.$/, `${id}: ${b.line}`);
    assert.doesNotMatch(b.line, /니다\.$/, id);
    assert.ok(b.line.length <= 34 && b.what.length <= 32 && (b.who ?? "").length <= 28, id);
  }
});

test("설명이 바뀌면 표를 안 쓰고 지금 설명의 문장을 보여 준다 (옛 금액이 남지 않게)", () => {
  const p = { id: "gg-youth-scholar-01", description: "새로 고친 첫 문장이에요. 중학생은 120만원이에요. 셋째예요." };
  const v = briefFor(p);
  assert.equal(v.line, "새로 고친 첫 문장이에요.");
  assert.equal(v.what, "중학생은 120만원이에요.");
  assert.notEqual(basisOf(p.description), PROGRAM_BRIEFS[p.id].basis);
});

test("표에 없는 새 공고도 첫 문장으로 보인다", () => {
  assert.deepEqual(briefFor({ id: "새공고", description: "한 문장뿐이에요." }), {
    line: "한 문장뿐이에요.",
    what: null,
    who: null,
    cond: null,
  });
});

test("말줄임표에서는 문장을 끊지 않는다", () => {
  assert.deepEqual(sentences("의사, 요리사... 궁금했던 직업이에요. 무료예요."), [
    "의사, 요리사... 궁금했던 직업이에요.",
    "무료예요.",
  ]);
});

test("누가: 학년·지역 칸을 쉬운 말로, 비어 있으면 모른다", () => {
  assert.equal(whoFromTargets({ target_grades: ["m1", "h1", "out"], target_regions: ["경기"] }), "경기에 사는 중학생 · 고등학생 · 학교 밖 청소년");
  assert.equal(whoFromTargets({ target_grades: ["h2"], target_regions: null }), "고등학생");
  assert.equal(whoFromTargets({ target_grades: null, target_regions: ["서울"] }), null);
});

test("다음 모집: 「끝났다」는 말을 다시 하지 않는다", () => {
  assert.equal(nextRoundText("2026년 접수 마감(3월 27일) · 보통 3월에 모집해요"), "보통 3월에 모집해요");
  assert.equal(nextRoundText("매년 4~6월 모집"), "매년 4~6월 모집");
  for (const s of ["올해 접수 마감 · 다음 모집 공고 확인", undefined]) assert.match(nextRoundText(s), /아직 몰라요/);
});

test("주 버튼: 바로 신청할 수 없는 공고에 「신청」이라고 쓰지 않는다", () => {
  assert.equal(mainButtonLabel({ enrollment_status: "언제든 이용" }), "공식 사이트 열기");
  assert.equal(mainButtonLabel({ link_kind: "info", enrollment_status: "상시 신청" }), "기관 홈페이지 열기");
  assert.doesNotMatch(mainButtonLabel({ enrollment_status: "기관 통해 신청" }), /신청/);
  assert.doesNotMatch(mainButtonLabel({}, true), /신청/);
});

test("홈 대표 공고: 마감 있는 것을 먼저, 합쳐서 3건, 겹치지 않는다", () => {
  const p = (id, category) => ({ id, category });
  const always = [p("x", "living"), p("y", "living"), p("career-01", "career"), p("mmca-free-01", "culture"), p("z", "housing")];
  assert.deepEqual(pickHomePrograms([p("d", "education")], always).map((v) => v.id), ["d", "career-01", "mmca-free-01"]);
  assert.deepEqual(pickHomePrograms([1, 2, 3, 4].map((n) => p(`d${n}`, "education")), always).map((v) => v.id), ["d1", "d2", "career-01"]);
  // 대표로 정해 둔 공고가 내려가도 자리가 비지 않는다
  assert.deepEqual(pickHomePrograms([], always.slice(0, 2).concat(p("z", "housing"))).map((v) => v.id), ["x", "z", "y"]);
  assert.deepEqual(pickHomePrograms([], []), []);
});

// 검사 #141 P1: 청년내일저축계좌가 「일하고 있는 만 15~39세」로만 보여 수입 조건이 빠졌다.
test("집 수입 조건이 있는 공고는 「누가」에서 그 조건을 말한다", () => {
  const savings =
    "일하고 있는 만 15~39세 청소년·청년이 매달 10만원을 저축하면, 정부가 30만원을 더 보태줘요. 3년 모으면 1,440만원을 만들 수 있어요. 다만 일한다고 다 되는 건 아니에요 — 온 가족 한 달 수입도 봐요. 4명이 사는 집이면 한 달 수입이 324만원쯤보다 적을 때 해당돼요. 우리 집이 되는지는 주민센터나 보건복지상담센터 129에 물어보는 게 제일 정확해요.";
  const v = briefFor({ id: "youth-savings-01", description: savings });
  assert.equal(basisOf(savings), PROGRAM_BRIEFS["youth-savings-01"].basis, "표를 실제로 쓰는 경우를 본다");
  assert.equal(v.who, "일하고 있는 만 15~39세");
  assert.match(v.cond, /집 수입 조건/);
  // 설명이 바뀌거나 표에 없는 새 공고여도 조건은 남는다
  assert.match(briefFor({ id: "새공고", description: savings }).cond, /집 수입 조건/);
  assert.match(householdCond("집 수입이 일정 기준보다 적어야 해요."), /집 수입 조건/);
});

test("집마다 다른 조건은 물어보라고 하고, 조건이 없으면 아무 말도 안 한다", () => {
  assert.match(householdCond("우리 집이 되는지는 주민센터에 물어보세요."), /물어봐야 해요/);
  assert.equal(householdCond("중학생이면 누구나 낼 수 있어요."), null);
});

test("나이·학년만으로 정해지지 않는 공고는 나머지 조건도 적혀 있다", () => {
  const need = {
    "gg-youth-scholar-01": /생활비 도움/,
    "beautifulfund-swimmap-01": /지내는 곳/,
    "beautifulfund-housing-01": /지낼 곳.*서울/,
    "samsung-dreamclass-01": /지역/,
    "shinhan-jarip-01": /홀로서기/,
    "crisis-youth-01": /보호자/,
    "worldvision-crisischild-01": /큰일/,
    "living-01": /혼자/,
    "seoul-groupactivity-01": /학원 동아리는 안/,
    "eundtorak-mentor-01": /은평구/,
  };
  for (const [id, re] of Object.entries(need)) {
    const b = PROGRAM_BRIEFS[id];
    assert.match(`${b.who ?? ""} ${b.cond ?? ""}`, re, id);
  }
});
