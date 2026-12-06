// 공고 목록 거르기 시험 — `node --test scripts/test-program-filter.mjs`
//  학년·지역·분야로 거를 때 "확실히 안 맞는 것만" 빼는지, 순서가 마감 가까운 순인지,
//  기기에 저장된 값이 이상해도 화면이 깨지지 않는지 본다. (lib/program-filter.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_FILTERS,
  deadlineSentence,
  fitsFilters,
  fitsGrade,
  fitsRegion,
  groupPrograms,
  parseAgeRanges,
  parseSavedFilters,
  splitWhoCanApply,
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

test("나이 범위를 숫자로 읽는다", () => {
  assert.deepEqual(parseAgeRanges("만 19~34세 청년"), [[19, 34]]);
  assert.deepEqual(parseAgeRanges("만 9세~24세"), [[9, 24]]);
  assert.deepEqual(parseAgeRanges("국립현대미술관 만 24세 이하 무료"), [[0, 24]]);
  assert.deepEqual(parseAgeRanges("만 18세 이상"), [[18, 99]]);
  assert.deepEqual(parseAgeRanges("나이 제한 없음"), []);
});

test("학년: 제목에 다른 학교급이 박힌 것만 뺀다", () => {
  const mid = p({ title: "전국 중학생 작품 공모전" });
  const high = p({ title: "대한민국 고등학생 AI·SW 개발 공모전" });
  assert.equal(fitsGrade(mid, "middle"), true);
  assert.equal(fitsGrade(mid, "high"), false);
  assert.equal(fitsGrade(high, "middle"), false);
  assert.equal(fitsGrade(high, "high"), true);
  // 학교 밖이면 학교급으로는 빼지 않는다 (모르면 보여준다)
  assert.equal(fitsGrade(high, "out"), true);
  // 학년을 안 골랐으면 아무것도 안 뺀다
  assert.equal(fitsGrade(high, ""), true);
});

test("학년: 나이가 숫자로 적혀 있는데 안 겹치면 뺀다", () => {
  const young = p({ title: "2026 주거위기청년 지원사업", description: "만 19~34세 청년에게 월세를 지원해요" });
  assert.equal(fitsGrade(young, "middle"), false);
  assert.equal(fitsGrade(young, "high"), true, "고3은 만 19살일 수 있어 남긴다");
  assert.equal(fitsGrade(young, "out"), true);
  const wide = p({ description: "만 13~24세 청소년 누구나" });
  assert.equal(fitsGrade(wide, "middle"), true);
  // 나이가 안 적힌 건 보여준다
  assert.equal(fitsGrade(p({ description: "청소년 누구나" }), "middle"), true);
});

test("지역: 다른 지역 이름만 적힌 것만 뺀다", () => {
  const seoul = p({ title: "서울미래꿈터장학금", description: "서울에 사는 청소년" });
  const gg = p({ title: "경기도 청소년 생활장학금" });
  const nation = p({ title: "교육급여", description: "학용품 살 돈을 줘요" });
  assert.equal(fitsRegion(seoul, "서울", SRC), true);
  assert.equal(fitsRegion(seoul, "부산", SRC), false);
  assert.equal(fitsRegion(gg, "경기", SRC), true);
  assert.equal(fitsRegion(gg, "서울", SRC), false);
  assert.equal(fitsRegion(nation, "부산", SRC), true, "지역 이름이 없으면 전국으로 본다");
  assert.equal(fitsRegion(seoul, "", SRC), true);
});

test("분야: 고른 칸만, 안 고르면 전부", () => {
  const edu = p({ category: "education" });
  const cul = p({ category: "culture" });
  const f = { ...EMPTY_FILTERS, categories: ["culture"] };
  assert.equal(fitsFilters(edu, f, SRC), false);
  assert.equal(fitsFilters(cul, f, SRC), true);
  assert.equal(fitsFilters(edu, EMPTY_FILTERS, SRC), true);
});

test("순서: 마감 가까운 순 → 아무 때나 → 이번 모집 끝남, 지난 마감은 뺀다", () => {
  const today = "2026-12-06";
  const g = groupPrograms(
    [
      p({ id: "late", apply_deadline: "2026-12-30" }),
      p({ id: "past", apply_deadline: "2026-11-30" }),
      p({ id: "soon", apply_deadline: "2026-12-07" }),
      p({ id: "today", apply_deadline: "2026-12-06" }),
      p({ id: "unknown" }),
      p({ id: "always", enrollment_status: "상시 신청" }),
      p({ id: "closed", reopen_note: "매년 3월 모집" }),
      p({ id: "pending", status: "pending" }),
    ],
    today
  );
  assert.deepEqual(g.deadline.map((x) => x.id), ["today", "soon", "late"]);
  assert.deepEqual(g.always.map((x) => x.id), ["always", "unknown"], "접수 방식이 확인된 게 먼저");
  assert.deepEqual(g.closed.map((x) => x.id), ["closed"]);
});

test("기기에 저장된 값이 이상해도 빈 값으로 시작한다", () => {
  assert.deepEqual(parseSavedFilters(null, VALID), EMPTY_FILTERS);
  assert.deepEqual(parseSavedFilters("{not json", VALID), EMPTY_FILTERS);
  assert.deepEqual(
    parseSavedFilters(JSON.stringify({ grade: "high", region: "경기", categories: ["career", "career", "hack"] }), VALID),
    { grade: "high", region: "경기", categories: ["career"] }
  );
  assert.deepEqual(
    parseSavedFilters(JSON.stringify({ grade: "college", region: "화성", categories: "career" }), VALID),
    EMPTY_FILTERS
  );
});

test("「언제까지」 문장", () => {
  const today = "2026-12-06";
  assert.equal(deadlineSentence({ apply_deadline: "2026-12-10" }, today), "12월 10일까지예요 (4일 남았어요)");
  assert.equal(deadlineSentence({ apply_deadline: "2026-12-06" }, today), "12월 6일, 오늘까지예요");
  assert.equal(deadlineSentence({ reopen_note: "매년 3월 모집" }, today), "이번 모집은 끝났어요. 매년 3월 모집");
  assert.match(deadlineSentence({ enrollment_status: "상시 신청" }, today), /아무 때나 신청/);
  assert.match(deadlineSentence({}, today), /확인 못 했어요/);
});

test("「신청할 수 있는 사람」 문단을 떼어 낸다", () => {
  const r = splitWhoCanApply("홈페이지에서 신청해요.\n\n신청할 수 있는 사람: 고등학생이에요.\n\n헷갈리면 물어보세요.");
  assert.equal(r.who, "고등학생이에요.");
  assert.equal(r.how, "홈페이지에서 신청해요.\n\n헷갈리면 물어보세요.");
  assert.deepEqual(splitWhoCanApply("그냥 신청해요"), { how: "그냥 신청해요", who: null });
  assert.deepEqual(splitWhoCanApply(undefined), { how: "", who: null });
});

test("화면 문구에 금지어가 없다", () => {
  const banned = /저소득|수급자|중위소득|취약계층|차상위|결손가정|지원대상자/;
  for (const s of [
    deadlineSentence({}, "2026-12-06"),
    deadlineSentence({ enrollment_status: "기관 통해 신청" }, "2026-12-06"),
  ]) {
    assert.doesNotMatch(s, banned);
  }
});

// ── 「신청했어요」 기기 저장 (lib/applied-local.ts) ──
import { parseApplied, toggleApplied } from "../lib/applied-local.ts";

test("「신청했어요」 표시: 켜고 끄기, 이상한 값은 버리기", () => {
  const now = "2026-12-06T10:00:00.000Z";
  let list = toggleApplied([], "a", now);
  assert.deepEqual(list, [{ id: "a", at: now }]);
  list = toggleApplied(list, "b", now);
  assert.deepEqual(list.map((m) => m.id), ["a", "b"]);
  list = toggleApplied(list, "a", now);
  assert.deepEqual(list.map((m) => m.id), ["b"]);

  assert.deepEqual(parseApplied(null), []);
  assert.deepEqual(parseApplied("nope"), []);
  assert.deepEqual(parseApplied(JSON.stringify({ id: "a" })), []);
  assert.deepEqual(
    parseApplied(JSON.stringify([{ id: "a", at: now }, { id: "a", at: now }, { id: 3, at: now }, { id: "c", at: "x" }, null])),
    [{ id: "a", at: now }]
  );
});
