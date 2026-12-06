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
  todayKST,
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

test("학년: 「중·고등학생」처럼 묶어 쓴 제목은 중학생·고등학생 모두에게 보인다", () => {
  for (const title of [
    "중·고등학생 진로 캠프",
    "중고등학생 멘토링",
    "초·중·고등학생 독서 공모전",
    "중/고등학생 코딩 교실",
    "중ㆍ고교생 토론대회",
    "중고교 연합 동아리",
    "중고생 봉사단 모집",
    "중학생·고등학생 장학금",
  ]) {
    assert.equal(fitsGrade(p({ title }), "middle"), true, `${title} → 중학생`);
    assert.equal(fitsGrade(p({ title }), "high"), true, `${title} → 고등학생`);
  }
  // 한쪽만 적힌 건 그대로 가린다
  assert.equal(fitsGrade(p({ title: "초·중학생 과학 교실" }), "high"), false);
  assert.equal(fitsGrade(p({ title: "고교생 경제 캠프" }), "middle"), false);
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

test("지역: 글자만 들어 있다고 전국 공고를 빼지 않는다", () => {
  // 실제 공고에서 있었던 모양들 (2026-12-06 공개 공고 47개에서 확인)
  const cases = [
    p({ title: "전국 중학생 작품 공모전", org: "서울영상고등학교", description: "서울영상고등학교가 여는 공모전이에요. 전국 어디 살든 중학생이면 낼 수 있어요." }),
    p({ title: "대한민국청소년밀알영상제", org: "울산 동구·남목청소년센터", description: "청소년이 직접 만든 영상을 받는 영상제예요." }),
    p({ title: "국립현대미술관 만 24세 이하 무료 관람", org: "국립현대미술관", description: "서울관·과천관·청주관 모두 그래요." }),
    p({ title: "2026 청소년 인문캠프 <문문문>", org: "한국문화예술교육진흥원", description: "11월 14~15일에 강원 춘천 숲자연휴양림에서 해요. 17~19살은 충남 태안 캠핑장에서 해요." }),
    p({ title: "청소년 스포츠 리더 캠프", description: "축구 경기를 같이 보고 경기 규칙을 배워요." }),
    p({ title: "청소년 역사 백일장", description: "세종대왕과 한글을 주제로 글을 써요." }),
  ];
  for (const c of cases) assert.equal(fitsRegion(c, "부산", SRC), true, c.title);
});

test("지역: 지자체·지역 기관·사는 곳으로 적힌 건 그 지역만", () => {
  const only = (prog, region) => {
    assert.equal(fitsRegion(prog, region, SRC), true, `${prog.title} → ${region}`);
    assert.equal(fitsRegion(prog, region === "제주" ? "부산" : "제주", SRC), false, `${prog.title} → 다른 지역`);
  };
  only(p({ title: "가족돌봄청소년·청년 자기돌봄비 지원", org: "서울시" }), "서울");
  only(p({ title: "2026년 제29회 경기도 청소년자원봉사대회", org: "경기도청소년활동진흥센터" }), "경기");
  only(p({ title: "꿈꿈가죽공예사", org: "대구청소년창의센터 꿈&꿈", description: "대구 남구 봉덕로 45에서 해요." }), "대구");
  only(p({ title: "학교로 찾아가는 심리지원", org: "어느 재단", description: "서울시교육청과 같이 운영해요." }), "서울");
  only(p({ title: "청소년 문화 체험", description: "부산에 사는 청소년이면 신청할 수 있어요." }), "부산");
  only(p({ title: "2026 주거위기청년 지원사업", description: "서울에서 혼자 살 수 있는 사람이어야 해요." }), "서울");
  only(p({ title: "세종시 청소년 동아리 지원" }), "세종");
  only(p({ title: "학습 멘토링", description: "경기 지역 중학생을 모집해요." }), "경기");
});

test("오늘 날짜는 한국 시간 기준", () => {
  // 한국 12월 7일 새벽 1시 = 세계 표준시 12월 6일 16시
  assert.equal(todayKST(new Date("2026-12-06T16:00:00Z")), "2026-12-07");
  // 한국 12월 7일 아침 8시 59분
  assert.equal(todayKST(new Date("2026-12-06T23:59:00Z")), "2026-12-07");
  // 한국 12월 6일 밤 11시 59분
  assert.equal(todayKST(new Date("2026-12-06T14:59:00Z")), "2026-12-06");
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
      p({ id: "pastReopen", apply_deadline: "2026-09-20", reopen_note: "올해 접수 마감 · 다음 모집 공고 확인" }),
      p({ id: "pending", status: "pending" }),
    ],
    today
  );
  assert.deepEqual(g.deadline.map((x) => x.id), ["today", "soon", "late"]);
  assert.deepEqual(g.always.map((x) => x.id), ["always", "unknown"], "접수 방식이 확인된 게 먼저");
  assert.deepEqual(
    g.closed.map((x) => x.id),
    ["closed", "pastReopen"],
    "마감이 지났어도 다음 모집 안내가 있으면 「이번 모집은 끝났어요」에 남는다"
  );
  const all = [...g.deadline, ...g.always, ...g.closed].map((x) => x.id);
  assert.equal(all.includes("past"), false, "마감 지나고 안내도 없는 건 뺀다");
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
