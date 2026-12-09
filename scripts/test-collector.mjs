// 공고 자동 수집 — 목록 읽기·거르기·robots.txt 시험
//   node --test scripts/test-collector.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import "./lib/ts-alias.mjs";
const { parseShsf, parseGwysc, isRelevant, isStillOpen, robotsAllows, toIsoDate } = await import("@/lib/collector/sources");
const { autoProgramId, PLACEHOLDER_DESC, isPlaceholderCard, guessCategory } = await import("@/lib/collector/draft");

// 실제 목록 페이지(2026-12-10)에서 한 칸을 그대로 줄여 온 것
const SHSF = `
<div class="col-lg-6 col-sm-6 py-3" onclick="go_businesslist(65)" style="cursor: pointer;">
  <div class="w-70 text-decoration-none color-00" href="#"><h5 class="mb-3 pt-4 intro-2-notice-title fw-700">2027년 신규 장학생 모집(자립준비청년-중학생)</h5></div>
  <div class="text-center rounded-4 bg-c-1 color-ff fw-normal py-1">모집중</div>
  <p class="display-15 color-9e pb-4"><span>2026.12.07</span> ~ <span>2027.01.07</span></p>
</div>
<div class="col-lg-6 col-sm-6 py-3" onclick="go_businesslist(64)" style="cursor: pointer;">
  <h5 class="mb-3">2027년 신규 장학생 모집(순직 공상 소방관-대학생)</h5>
  <p><span>2026.12.07</span> ~ <span>2027.01.07</span></p>
</div>`;

const GWYSC = `
<tr>
  <td>318</td>
  <td class="txt-left txt-ellipsis"><a href="https://www.gwysc.or.kr/notice318?mcode=510">[채용]2026년 제 3차 직원 채용 재공고</a></td>
  <td class="txt-center txt-ellipsis desktop-view">홍길동</td>
  <td class="desktop-view">2026-11-10</td>
</tr>
<tr>
  <td>330</td>
  <td class="txt-left txt-ellipsis"><a href="https://www.gwysc.or.kr/notice330?mcode=510">2027 청소년 겨울 캠프 참가자 모집&#40;중·고등학생&#41;</a></td>
  <td class="txt-center txt-ellipsis desktop-view">홍길동</td>
  <td class="desktop-view">2026-12-09</td>
</tr>
<tr><td><a href="https://evil.example/notice1?mcode=510">다른 도메인 캠프 모집</a></td></tr>`;

test("신한 목록: 제목·링크·접수 기간을 읽는다", () => {
  const items = parseShsf(SHSF);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    source: "shsf",
    externalId: "65",
    title: "2027년 신규 장학생 모집(자립준비청년-중학생)",
    org: "신한장학재단",
    url: "https://www.shsf.or.kr/business/view/65",
    postedOn: null,
    periodStart: "2026-12-07",
    periodEnd: "2027-01-07",
  });
});

test("강원 공지: 작성자(사람 이름)는 담지 않고 다른 도메인 링크는 버린다", () => {
  const items = parseGwysc(GWYSC);
  assert.equal(items.length, 2);
  assert.equal(items[1].title, "2027 청소년 겨울 캠프 참가자 모집(중·고등학생)");
  assert.equal(items[1].postedOn, "2026-12-09");
  assert.ok(!JSON.stringify(items).includes("홍길동"));
});

test("결과·시상·확정 안내는 거른다", () => {
  for (const t of ["대회 수상자 안내 및 시상식 참가 협조 요청", "환경프로그램 참가학교 확정안내", "청소년지도자대회 참가자 확정 안내"])
    assert.equal(isRelevant({ title: t }), false, t);
  assert.equal(isRelevant({ title: "2026년 강원 청소년자원봉사 및 우수활동대회 모집 공고" }), true);
});

test("청소년이 신청할 만한 것만 남긴다", () => {
  const titles = [...parseShsf(SHSF), ...parseGwysc(GWYSC)].filter(isRelevant).map((i) => i.title);
  assert.deepEqual(titles, ["2027년 신규 장학생 모집(자립준비청년-중학생)", "2027 청소년 겨울 캠프 참가자 모집(중·고등학생)"]);
});

test("접수가 끝난 것은 넣지 않는다", () => {
  assert.equal(isStillOpen({ periodEnd: "2026-12-09" }, "2026-12-10"), false);
  assert.equal(isStillOpen({ periodEnd: "2026-12-10" }, "2026-12-10"), true);
  assert.equal(isStillOpen({ periodEnd: null }, "2026-12-10"), true);
  // 기간을 모르면 게시일이 45일 안인 것만
  assert.equal(isStillOpen({ periodEnd: null, postedOn: "2026-10-26" }, "2026-12-10"), true);
  assert.equal(isStillOpen({ periodEnd: null, postedOn: "2026-10-25" }, "2026-12-10"), false);
});

test("날짜: 없는 날은 버린다", () => {
  assert.equal(toIsoDate("2026. 2. 3."), "2026-02-03");
  assert.equal(toIsoDate("2026-02-30"), null);
  assert.equal(toIsoDate(""), null);
});

test("robots.txt: 막힌 경로는 건너뛴다", () => {
  const txt = "User-agent: *\nDisallow: /page/\nDisallow: /*-or-\n\nUser-agent: GPTBot\nDisallow: /\n";
  assert.equal(robotsAllows(txt, "/feed/"), true);
  assert.equal(robotsAllows(txt, "/page/2"), false);
  assert.equal(robotsAllows(txt, "/a-or-b"), false);
  assert.equal(robotsAllows("User-agent: SeedOnCollector\nDisallow: /\n", "/business/list"), false);
  assert.equal(robotsAllows("User-agent: *\nDisallow: /\nAllow: /business/\n", "/business/list"), true);
  assert.equal(robotsAllows("User-agent: *\nAllow:/", "/x"), true);
  assert.equal(robotsAllows(null, "/x"), true);
  assert.equal(robotsAllows("<!doctype html><html>404</html>", "/x"), true);
});

test("카드 초안: 아이디·기본 설명·분류", () => {
  assert.equal(autoProgramId("shsf", "65"), "auto-shsf-65");
  assert.equal(autoProgramId("gwysc", "../x?y"), "auto-gwysc-xy");
  assert.ok(isPlaceholderCard({ description: PLACEHOLDER_DESC }));
  assert.ok(!isPlaceholderCard({ description: "겨울방학에 2박 3일 캠프에 가요." }));
  assert.equal(guessCategory("2027년 신규 장학생 모집"), "education");
  assert.equal(guessCategory("청소년 영상 공모전"), "contest");
  assert.equal(guessCategory("겨울 캠프 참가자 모집"), "culture");
});
