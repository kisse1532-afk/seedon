// 학생 맞춤 설정 시험 — `node --test scripts/test-student-settings.mjs`
//  공고의 대상 칸(target_grades·target_regions·target_interests)이 있으면 그걸 믿고, 없으면
//  공고 목록 거르기와 똑같이 "확실히 안 맞는 것만 뺀다"인지, 기기 거르기와 계정 설정이
//  서로 바르게 옮겨지는지 본다. (lib/program-filter.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_FILTERS,
  accountToDevice,
  describeAccount,
  deviceToAccount,
  eduBenefitFirst,
  fitsAccount,
  fitsFilters,
  fitsInterests,
  gradeGroup,
  isEmptyFilters,
  parseAccountRow,
  sameFilters,
} from "../lib/program-filter.ts";
import { REGIONS, regionAliases } from "../lib/regions.ts";
import { categories } from "../lib/data.ts";

const SRC = { regions: REGIONS, aliases: regionAliases };
const VALID = { regions: REGIONS, categories: categories.map((c) => c.slug) };

const p = (over) => ({
  id: over.id ?? "x",
  title: "청소년 지원",
  org: "어느 재단",
  description: "",
  category: "education",
  tags: [],
  status: "published",
  ...over,
});
const me = (over = {}) => ({ grade: "h1", sido: "경기", interests: [], ...over });

test("학년 묶음", () => {
  assert.equal(gradeGroup("m2"), "middle");
  assert.equal(gradeGroup("h3"), "high");
  assert.equal(gradeGroup("out"), "out");
});

test("대상 학년 칸이 있으면 그 칸을 믿는다", () => {
  const h3only = p({ target_grades: ["h3"] });
  assert.equal(fitsAccount(h3only, me({ grade: "h3" }), SRC), true);
  assert.equal(fitsAccount(h3only, me({ grade: "h1" }), SRC), false);
  // 기기 거르기(고등학생 묶음)에서는 고3 공고도 보인다
  assert.equal(fitsFilters(h3only, { ...EMPTY_FILTERS, grade: "high" }, SRC), true);
  assert.equal(fitsFilters(h3only, { ...EMPTY_FILTERS, grade: "middle" }, SRC), false);
  // 제목에 "중학생"이 있어도 칸에 고1이 있으면 칸을 따른다
  const odd = p({ title: "중학생 캠프", target_grades: ["m3", "h1"] });
  assert.equal(fitsAccount(odd, me({ grade: "h1" }), SRC), true);
});

test("대상 학년 칸이 비어 있으면 글을 읽어 짐작한다 (모르면 보여준다)", () => {
  assert.equal(fitsAccount(p({}), me({ grade: "m1" }), SRC), true);
  assert.equal(fitsAccount(p({ title: "전국 고등학생 공모전" }), me({ grade: "m2" }), SRC), false);
  assert.equal(fitsAccount(p({ description: "만 19~34세 청년" }), me({ grade: "m3" }), SRC), false);
});

test("대상 지역 칸: 시·도가 같으면 보여준다, 시·군·구는 묻지 않으니 막지 않는다", () => {
  assert.equal(fitsAccount(p({ target_regions: ["경기"] }), me(), SRC), true);
  assert.equal(fitsAccount(p({ target_regions: ["서울"] }), me(), SRC), false);
  assert.equal(fitsAccount(p({ target_regions: ["경기 수원시"] }), me(), SRC), true);
  assert.equal(fitsAccount(p({ target_regions: ["서울", "경기"] }), me(), SRC), true);
  // 지역을 안 골랐으면 안 뺀다
  assert.equal(fitsAccount(p({ target_regions: ["서울"] }), me({ sido: null }), SRC), true);
  // 칸이 비어 있으면 글을 읽는다
  assert.equal(fitsAccount(p({ title: "서울시 청소년 장학금" }), me(), SRC), false);
});

test("관심 분야: 칸이 있으면 칸, 없으면 분야(category)", () => {
  assert.equal(fitsInterests(p({ category: "career" }), []), true);
  assert.equal(fitsInterests(p({ category: "career" }), ["career", "culture"]), true);
  assert.equal(fitsInterests(p({ category: "career" }), ["culture"]), false);
  assert.equal(fitsInterests(p({ category: "career", target_interests: ["education", "career"] }), ["education"]), true);
});

test("계정 → 기기: 학년은 묶음으로", () => {
  assert.deepEqual(accountToDevice(me({ interests: ["career"] })), {
    grade: "high",
    region: "경기",
    categories: ["career"],
  });
  assert.deepEqual(accountToDevice({ grade: null, sido: null, interests: [] }), EMPTY_FILTERS);
});

test("기기 → 계정 초안: 묶음은 몇 학년인지 모르니 비워 둔다", () => {
  assert.deepEqual(deviceToAccount({ grade: "middle", region: "서울", categories: ["education"] }), {
    grade: null,
    sido: "서울",
    interests: ["education"],
  });
  assert.equal(deviceToAccount({ grade: "out", region: "", categories: [] }).grade, "out");
  assert.equal(deviceToAccount(EMPTY_FILTERS).sido, null);
});

test("같은 조건인지 (순서는 상관없다)", () => {
  const a = { grade: "high", region: "경기", categories: ["career", "education"] };
  assert.equal(sameFilters(a, { ...a, categories: ["education", "career"] }), true);
  assert.equal(sameFilters(a, { ...a, region: "서울" }), false);
  assert.equal(sameFilters(a, { ...a, categories: ["career"] }), false);
  assert.equal(isEmptyFilters(EMPTY_FILTERS), true);
  assert.equal(isEmptyFilters(a), false);
});

test("계정에서 읽은 값이 이상하면 버린다", () => {
  assert.equal(parseAccountRow(null, VALID), null);
  assert.deepEqual(parseAccountRow({ grade: "x9", sido: "평양", interests: ["career", "hack", "career", 3] }, VALID), {
    grade: null,
    sido: null,
    interests: ["career"],
  });
  assert.deepEqual(parseAccountRow({ grade: "out", sido: "제주", interests: null }, VALID), {
    grade: "out",
    sido: "제주",
    interests: [],
  });
});

test("고른 조건 한 줄", () => {
  const label = (s) => categories.find((c) => c.slug === s).label;
  assert.equal(describeAccount(me({ interests: ["career"] }), label), "고1 · 경기 · 진로·취업");
  assert.equal(describeAccount({ grade: "out", sido: null, interests: [] }, label), "학교 안 다녀요 · 전국 · 모든 분야");
});

test("교육급여 칸: 켠 학생만 순서가 바뀌고, 빠지는 공고는 없다", () => {
  const list = [p({ id: "a" }), p({ id: "b", edu_benefit_priority: true }), p({ id: "c" }), p({ id: "d", edu_benefit_priority: true })];
  const ids = (xs) => xs.map((x) => x.id);
  assert.deepEqual(ids(eduBenefitFirst(list, false)), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(eduBenefitFirst(list, true)), ["b", "d", "a", "c"]);
  assert.equal(eduBenefitFirst(list, true).length, list.length);
});
