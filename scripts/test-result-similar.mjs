// 결과 기록·비슷한 공고 시험 (기능 지도 I·J·B) — `node --test scripts/test-result-similar.mjs`
//  ① 결과 단추 셋과 결과 확인 알림(발표일부터 14일, 결과 남기면 사라짐, 지표 ①에 안 섞임)
//  ② 비슷한 공고: 같은 분야·학년·지역, 마감 지남·이미 신청·자기 자신 빼기, 3개까지, AI 호출 없음
//  ③ 합격 숫자: 이름·공고 없이 합계만(SQL), 떨어진 기록은 안 보냄
//  ④ 새 문구에 금지어·사정이 드러나는 말이 없고 「~해요」 말투
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  RESULT_CHOICES,
  PROGRESS_STAGES,
  STAGE_LABEL,
  canPickResult,
  hasResult,
  resultIds,
  setStage,
  submittedIds,
} from "../lib/tracker-local.ts";
import {
  RESULT_PAST_TEXT,
  RESULT_SHOW_DAYS,
  RESULT_TEXT,
  RESULT_TITLE,
  alertTitle,
  buildDeviceAlerts,
  buildResultAlerts,
  countsForAlertMetric,
  itemBadgeLabel,
  itemHref,
  mergeInbox,
  reasonLine,
  resultAlertDue,
  sortInbox,
} from "../lib/deadline-alerts.ts";
import { MISSED_COMFORT, SIMILAR_LIMIT, openNow, pickSimilar, sameField, similarCriteria, slimCandidates } from "../lib/similar.ts";
import { fitsGrade, fitsRegion } from "../lib/program-filter.ts";
import { DAILY_CAP, METRICS, buildPayload, forgetPassed, maskCountWithUnit, metricFormats, metricRequestInit, parseSent, parseMetricRequest, planSend, sentKey, weeklyTotals } from "../lib/metrics.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const SQL = read("../supabase/migrations/20261211_result_date_and_passed_metric.sql");
const PAGE = read("../app/mypage/applications/page.tsx");
const SIMILAR_UI = read("../app/apply/[programId]/SimilarPrograms.tsx");
const SIMILAR_LIB = read("../lib/similar.ts");
const SIMILAR_CLIENT = read("../lib/similar-client.ts");
const METRICS_CLIENT = read("../lib/metrics-client.ts");
const ADMIN_PAGE = read("../app/admin/metrics/page.tsx");
const ROUTE = read("../app/api/metric/route.ts");
const INBOX_LIB = read("../lib/alert-inbox.ts");
const POLICY = read("../lib/policy.ts");

const BANNED = [
  "저소득", "지원대상자", "취약계층", "결손", "차상위", "수급", "교육급여", "소득", "기초생활",
  "한부모", "중위", "가구원", "산정", "선정", "합니다", "됩니다", "탈락", "불합격", "떨어",
];

/* ── ① 결과 기록 ─────────────────────────────── */

test("결과 단추는 붙었어요 / 아쉽게 안 됐어요 / 아직 몰라요 셋", () => {
  assert.deepEqual(RESULT_CHOICES.map((c) => c.label), ["붙었어요", "아쉽게 안 됐어요", "아직 몰라요"]);
  assert.deepEqual(RESULT_CHOICES.map((c) => c.stage), ["passed", "missed", "waiting"]);
  assert.equal(STAGE_LABEL.missed, "아쉽게 안 됐어요");
  assert.deepEqual([...PROGRESS_STAGES], ["prep", "docs", "sent"]);
});

test("결과는 냈어요 뒤에만 고를 수 있다", () => {
  assert.equal(canPickResult("prep"), false);
  assert.equal(canPickResult("docs"), false);
  for (const s of ["sent", "waiting", "passed", "missed"]) assert.equal(canPickResult(s), true);
});

test("냈다고 본 공고 / 결과 남긴 공고", () => {
  let t = {};
  t = setStage(t, "a", "waiting", "2026-12-01T00:00:00Z");
  t = setStage(t, "b", "passed", "2026-12-01T00:00:00Z");
  t = setStage(t, "c", "prep", "2026-12-01T00:00:00Z");
  // c는 「신청했어요」를 눌렀어도 학생이 준비 중으로 되돌렸으니 결과 알림 대상이 아니다
  assert.deepEqual(submittedIds(["c", "d"], t).sort(), ["a", "d"]);
  assert.deepEqual(resultIds(t), ["b"]);
  assert.equal(hasResult(t.b), true);
  assert.equal(hasResult(t.a), false);
});

test("결과 확인 알림은 발표일부터 14일 동안만", () => {
  assert.equal(resultAlertDue("2026-12-10", "2026-12-09"), false);
  assert.equal(resultAlertDue("2026-12-10", "2026-12-10"), true);
  assert.equal(resultAlertDue("2026-12-10", "2026-12-24"), true);
  assert.equal(RESULT_SHOW_DAYS, 14);
  assert.equal(resultAlertDue("2026-12-10", "2026-12-25"), false);
  assert.equal(resultAlertDue(null, "2026-12-10"), false);
  assert.equal(resultAlertDue("12월 10일", "2026-12-10"), false);
});

const progs = [
  { id: "p1", title: "어떤 장학금", category: "education", result_date: "2026-12-10" },
  { id: "p2", title: "다른 공고", category: "culture", result_date: "2026-12-10" },
  { id: "p3", title: "세 번째", category: "contest", result_date: null },
  { id: "p4", title: "네 번째", category: "contest", result_date: "2026-12-20" },
];

test("결과 확인 알림: 냈고 결과를 안 남긴 공고만, 발표일 칸이 있을 때만", () => {
  const items = buildResultAlerts(progs, ["p1", "p2", "p3", "p4"], ["p2"], "2026-12-10");
  assert.deepEqual(items.map((i) => i.programId), ["p1"]);
  const [it] = items;
  assert.equal(it.kind, "result");
  assert.equal(it.read, false);
  assert.equal(it.key, "result:p1:2026-12-10");
  // 허용 목록에 없는 이름은 숨긴다
  assert.equal(it.safeTitle, null);
  assert.equal(alertTitle(it, "2026-12-10"), RESULT_TITLE);
  // 당일과 지난 뒤(다음 날~14일째)의 글이 다르다 (검사 #136 P2)
  assert.equal(reasonLine(it, "2026-12-10"), RESULT_TEXT);
  assert.match(RESULT_TEXT, /^오늘이 결과 발표일이에요/);
  for (const day of ["2026-12-11", "2026-12-24"]) assert.equal(reasonLine(it, day), RESULT_PAST_TEXT);
  assert.match(RESULT_PAST_TEXT, /^결과 발표일이 지났어요/);
  assert.equal(itemBadgeLabel(it, "2026-12-10"), "오늘 결과 발표");
  assert.equal(itemBadgeLabel(it, "2026-12-11"), "결과 발표");
  assert.equal(itemHref(it), "/mypage/applications");
  assert.equal(itemHref({ programId: "p1" }), "/apply/p1");
});

test("결과를 남기면 알림이 사라진다", () => {
  assert.equal(buildResultAlerts(progs, ["p1"], ["p1"], "2026-12-11").length, 0);
});

test("결과 확인 알림은 시범 지표 ①(마감 알림 열람)에 세지 않는다", () => {
  const [it] = buildResultAlerts(progs, ["p1"], [], "2026-12-10");
  assert.equal(countsForAlertMetric(it, "2026-12-10"), false);
  assert.equal(countsForAlertMetric({ read: false, deadline: "2026-12-12" }, "2026-12-10"), true);
});

test("결과 확인 알림은 발표일이 지나도 「지난 알림」으로 밀리지 않는다", () => {
  const deadline = buildDeviceAlerts(
    [{ id: "d1", title: "x", category: "contest", apply_deadline: "2026-12-08" }],
    ["d1"],
    [],
    "2026-12-11"
  );
  const result = buildResultAlerts(progs, ["p1"], [], "2026-12-11");
  const merged = mergeInbox([...deadline, ...result], [], "2026-12-11");
  assert.equal(merged[0].kind, "result");
  assert.deepEqual(sortInbox(merged, "2026-12-11").map((i) => i.key)[0], "result:p1:2026-12-10");
});

test("알림함은 결과 확인 알림을 폰에서만 계산한다(서버로 보내지 않음)", () => {
  assert.match(INBOX_LIB, /buildResultAlerts\(programs, sentIds, resultIds\(tracker\), today, readKeys\)/);
  assert.doesNotMatch(INBOX_LIB, /from\("alert_notifications"\)\.insert/);
});

/* ── ② 비슷한 공고 ─────────────────────────────── */

const P = (id, o = {}) => ({
  id,
  title: o.title ?? `공고 ${id}`,
  org: o.org ?? "기관",
  description: o.description ?? "누구나 신청할 수 있어요",
  category: o.category ?? "education",
  tags: o.tags ?? [],
  status: o.status ?? "published",
  apply_deadline: o.apply_deadline,
  reopen_note: o.reopen_note,
  target_grades: o.target_grades ?? null,
  target_regions: o.target_regions ?? null,
  target_interests: o.target_interests ?? null,
});
const SRC = { regions: ["서울", "부산", "경기"], aliases: (r) => ({ 서울: ["서울", "서울시", "서울특별시"], 부산: ["부산", "부산시"], 경기: ["경기", "경기도"] })[r] ?? [r] };
const fitsFor = (c) => (p) => fitsGrade(p, c.grade) && fitsRegion(p, c.region, SRC);

test("같은 분야만, 자기 자신·이미 신청·마감 지남·회차 끝남·내려간 공고는 빼고, 3개까지", () => {
  const base = P("base", { tags: ["멘토링"] });
  const pool = [
    base,
    P("a", { tags: ["멘토링"] }),
    P("b", { apply_deadline: "2026-12-20" }),
    P("c", { apply_deadline: "2026-12-15" }),
    P("d"),
    P("old", { apply_deadline: "2026-12-01" }),
    P("reopen", { reopen_note: "내년 3월에 다시 열려요" }),
    P("down", { status: "rejected" }),
    P("applied"),
    P("other", { category: "culture" }),
    P("interest", { category: "career", target_interests: ["education"] }),
  ];
  const out = pickSimilar(base, pool, { today: "2026-12-10", exclude: ["applied"] });
  assert.equal(out.length, SIMILAR_LIMIT);
  // 태그 겹치는 a가 먼저 → 마감 가까운 c, b
  assert.deepEqual(out.map((p) => p.id), ["a", "c", "b"]);
  const all = pickSimilar(base, pool, { today: "2026-12-10", exclude: ["applied"], limit: 20 }).map((p) => p.id);
  for (const no of ["base", "old", "reopen", "down", "applied", "other"]) assert.ok(!all.includes(no), no);
  assert.ok(all.includes("interest"), "관심 분야 칸에 같은 분야가 있으면 넣는다");
  assert.ok(all.includes("d"));
});

test("오늘 마감은 아직 열린 것으로 본다", () => {
  assert.equal(openNow({ apply_deadline: "2026-12-10" }, "2026-12-10"), true);
  assert.equal(openNow({ apply_deadline: "2026-12-09" }, "2026-12-10"), false);
});

test("학년·지역: 학생이 고른 것 우선, 없으면 기준 공고의 대상 칸", () => {
  assert.deepEqual(similarCriteria({ target_grades: ["h1", "h2"], target_regions: ["부산 해운대구"] }, { grade: "", region: "" }), {
    grade: "high",
    region: "부산",
  });
  assert.deepEqual(similarCriteria({ target_grades: ["m3", "h1"], target_regions: ["부산", "서울"] }, { grade: "", region: "" }), {
    grade: "",
    region: "",
  });
  assert.deepEqual(similarCriteria({ target_grades: ["h1"], target_regions: ["부산"] }, { grade: "middle", region: "서울" }), {
    grade: "middle",
    region: "서울",
  });
});

test("학년·지역이 확실히 안 맞는 건 뺀다(모르면 보여준다)", () => {
  const base = P("base");
  const pool = [
    P("mid", { title: "전국 중학생 작품 공모전" }),
    P("high", { target_grades: ["h1", "h2", "h3"] }),
    P("busan", { target_regions: ["부산"] }),
    P("seoul", { title: "서울시 청소년 멘토링" }),
    P("any"),
  ];
  const c = similarCriteria(base, { grade: "high", region: "부산" });
  const out = pickSimilar(base, pool, { today: "2026-12-10", fits: fitsFor(c), limit: 10 }).map((p) => p.id);
  assert.ok(!out.includes("mid"));
  assert.ok(!out.includes("seoul"));
  assert.deepEqual(out.sort(), ["any", "busan", "high"]);
});

test("서버에서 넘기는 후보는 같은 분야·열린 것만, 필요한 칸만", () => {
  const all = [P("base"), P("x", { description: "가".repeat(1000) }), P("y", { category: "culture" }), P("z", { apply_deadline: "2026-01-01" })];
  const slim = slimCandidates(all[0], all, "2026-12-10");
  assert.deepEqual(slim.map((p) => p.id), ["x"]);
  assert.ok(slim[0].description.length <= 400);
  assert.ok(!("link" in slim[0]) && !("apply_method" in slim[0]) && !("review_note" in slim[0]));
});

test("AI를 부르지 않는다", () => {
  for (const src of [SIMILAR_LIB, SIMILAR_CLIENT, SIMILAR_UI]) {
    assert.doesNotMatch(src, /anthropic|openai|recommend-ai|fetch\(/i);
  }
  assert.equal(sameField({ category: "education" }, { category: "education" }), true);
});

test("「아쉽게 안 됐어요」 아래 비슷한 공고는 이미 챙기는 공고를 빼고, 이름은 허용 목록만", () => {
  assert.match(PAGE, /exclude=\{ids \?\? \[\]\}/);
  assert.match(PAGE, /const name = safeTitle\(q\)/);
  assert.match(PAGE, /\{MISSED_COMFORT\}/);
});

/* ── ③ 합격 숫자 ─────────────────────────────── */

test("result_passed: 같은 공고는 폰에서 한 번만(공고는 폰의 기억에만), 상한 300", () => {
  assert.ok(METRICS.includes("result_passed"));
  assert.equal(sentKey("result_passed", "2026-12-10", null, "p1"), "passed|p1");
  const a = planSend(null, "result_passed", "2026-12-10", null, "p1");
  assert.equal(a.send, true);
  assert.equal(planSend(a.nextRaw, "result_passed", "2026-12-11", null, "p1").send, false);
  assert.equal(planSend(a.nextRaw, "result_passed", "2026-12-11", null, "p2").send, true);
  assert.equal(DAILY_CAP.result_passed, 300);
  assert.match(SQL, /when 'result_passed' then 300/);
});

test("검사 #136 P1: result_passed 요청 본문에 공고가 없다", () => {
  const init = metricRequestInit("result_passed", "p1", "tok");
  const body = JSON.parse(init.body);
  assert.deepEqual(body, { p_metric: "result_passed", p_program_id: null });
  assert.ok(!init.body.includes("p1"));
  assert.deepEqual(buildPayload("result_passed", "p1"), { p_metric: "result_passed", p_program_id: null });
  // 다른 숫자는 그대로
  assert.equal(buildPayload("applied", "p1").p_program_id, "p1");
});

test("검사 #136 P1: 서버는 공고가 붙은 result_passed 요청을 거절한다", () => {
  assert.deepEqual(parseMetricRequest(JSON.stringify({ p_metric: "result_passed", p_program_id: null })), {
    p_metric: "result_passed",
    p_program_id: null,
  });
  assert.deepEqual(parseMetricRequest(JSON.stringify({ p_metric: "result_passed" })), { p_metric: "result_passed", p_program_id: null });
  assert.equal(parseMetricRequest(JSON.stringify({ p_metric: "result_passed", p_program_id: "p1" })), null);
  assert.equal(parseMetricRequest(JSON.stringify({ p_metric: "result_missed", p_program_id: null })), null);
});

test("검사 #136 P1: result_passed는 소금·가림값에 닿기 전에 합계만 올리고 끝난다", () => {
  const sql = SQL.split(/\r?\n/).filter((l) => !l.trim().startsWith("--")).join("\n");
  const m = /  if p_metric = 'result_passed' then\n([\s\S]*?)\n  end if;/.exec(sql);
  assert.ok(m, "result_passed만 따로 처리하는 곳이 있다");
  const branch = m[1];
  assert.match(branch, /insert into public\.metric_daily as m \(day, metric, program_id, count\)\s+values \(v_day, p_metric, null, 1\)/);
  assert.match(branch, /do update set count = m\.count \+ 1\s+where m\.count < v_cap;\s+return;$/, "하루 전체 합계 상한, 그리고 끝");
  assert.doesNotMatch(branch, /p_user|metric_seen|metric_day_salt|hmac|digest|v_h\b|v_salt/, "계정에서 나온 값을 쓰지 않는다");
  // 함수 본문에서 소금·가림값이 처음 나오는 곳보다 앞이다
  const body = sql.slice(sql.indexOf("begin\n"));
  const end = body.indexOf(branch) + branch.length;
  for (const w of ["metric_seen", "metric_day_salt", "extensions.hmac("]) assert.ok(body.indexOf(w) > end, w);
  // 숫자가 부풀 수 있다는 점을 SQL과 운영자 화면에 적었다
  assert.match(SQL, /숫자가 실제보다 커질 수 있다/);
  assert.match(ADMIN_PAGE, /실제보다 큰 숫자일 수 있어요/);
  assert.doesNotMatch(ROUTE, /console\.|logger/);
  assert.match(sql, /metric in \('alert_shown', 'alert_opened', 'result_passed'\) and program_id is null/);
});

test("SQL: 새 표 없음, 계정 칸 없음, 삭제 쿼리는 하루 지난 가림값 정리뿐, 서버 키로만 부름", () => {
  assert.doesNotMatch(SQL, /create table/i);
  assert.match(SQL, /add column if not exists result_date date/);
  const deletes = SQL.match(/^\s*delete from [^\n]+/gim) ?? [];
  assert.deepEqual(
    deletes.map((d) => d.trim()),
    ["delete from public.metric_seen where day < v_day;", "delete from public.metric_day_salt where day < v_day;"]
  );
  assert.match(SQL, /revoke execute on function public\.count_metric\(text, text, uuid\) from anon, authenticated;/);
});

test("떨어진 기록은 보내지 않는다 — 「붙었어요」일 때만 센다", () => {
  assert.match(PAGE, /if \(ok && stage === "passed"\) countOnceQuietly\("result_passed", null, id\)/);
  assert.equal((PAGE.match(/countOnceQuietly\(/g) || []).length, 1);
  assert.doesNotMatch(PAGE, /"missed"\)\s*countOnce/);
});

test("주별 합계에 result_passed 칸", () => {
  const w = weeklyTotals([{ day: "2026-12-10", metric: "result_passed", program_id: null, count: 7 }], "2026-12-10", 1);
  assert.equal(w[0].result_passed, 7);
});

test("처리방침에 합격 숫자를 적었다", () => {
  assert.match(POLICY, /'내 신청'에서 결과를 '붙었어요'로 고르면/);
  assert.match(POLICY, /'아쉽게 안 됐어요'는 세지 않아요/);
  assert.match(POLICY, /'붙었어요' 숫자는 공고 없이 숫자만 보내요/);
  assert.match(POLICY, /위의 가림값도 만들지 않아요/);
  assert.doesNotMatch(POLICY, /같은 사람은 하루에 한 번만 세요/);
});

test("검사 #136 P2: 기록을 지우면 폰의 합격 흔적도 지운다(그 공고만 / 모두)", () => {
  const raw = JSON.stringify({ "passed|p1": "2026-12-10", "passed|p10": "2026-12-10", "applied|p1": "2026-12-09" });
  assert.deepEqual(parseSent(forgetPassed(raw, "p1")), { "passed|p10": "2026-12-10", "applied|p1": "2026-12-09" });
  assert.deepEqual(parseSent(forgetPassed(raw, null)), { "applied|p1": "2026-12-09" });
  assert.equal(forgetPassed(null, "p1"), "{}");
  // 지운 뒤 다시 기록하면 한 번 더 셀 수 있다(받아들인 것)
  assert.equal(planSend(forgetPassed(raw, "p1"), "result_passed", "2026-12-11", null, "p1").send, true);
  assert.match(PAGE, /removeAppliedInBrowser\(id\), forgetPassedInBrowser\(id\)/);
  assert.match(PAGE, /clearAppliedInBrowser\(\), forgetPassedInBrowser\(null\)/);
  // 로그인 확인을 기다리는 사이에 지웠으면, 늦게 온 요청이 흔적을 되살리지 않는다
  const wait = METRICS_CLIENT.indexOf("auth.getSession()");
  const guard = METRICS_CLIENT.indexOf('metric === "result_passed" && forgetsBefore !== passedForgets');
  assert.ok(wait > 0 && guard > wait && guard < METRICS_CLIENT.indexOf("plan = planSend("));
});

test("검사 #136 P2: 합격 합계는 「5건 미만」으로 읽히고, 주별 표 어림·안내에 영향이 없다", () => {
  assert.deepEqual([0, 1, 4, 5, 1234].map((n) => maskCountWithUnit(n, "건")), ["0건", "5건 미만", "5건 미만", "5건", "1,234건"]);
  // 한 주에 2건이 있어도(주별로는 안 보임) 합계는 어림하지 않고, 어떤 지표도 「약」이 되지 않는다
  const passed = [
    { day: "2026-12-01", metric: "result_passed", program_id: null, count: 2 },
    { day: "2026-12-22", metric: "result_passed", program_id: null, count: 6 },
  ];
  const f = metricFormats(passed, weeklyTotals(passed, "2026-12-28"));
  assert.equal(Object.values(f).some((x) => x.rounded), false);
  // 표에 나오는 지표의 가리기는 그대로다
  const opened = [...passed, { day: "2026-12-22", metric: "alert_opened", program_id: null, count: 3 }];
  assert.equal(metricFormats(opened, weeklyTotals(opened, "2026-12-28")).alert_opened.rounded, true);
  assert.match(ADMIN_PAGE, /maskCountWithUnit\(sum\.result_passed, "건"\)/);
  assert.doesNotMatch(ADMIN_PAGE, /w\.result_passed\)\}/, "주별 표에 합격 칸을 만들면 어림 규칙도 다시 걸어야 한다");
});

/* ── ④ 문구 ─────────────────────────────────── */

const NEW_TEXT = [
  RESULT_TITLE,
  RESULT_TEXT,
  RESULT_PAST_TEXT,
  MISSED_COMFORT,
  ...RESULT_CHOICES.map((c) => c.label),
  "이것도 같이 볼까요?",
  "결과는 어땠어요?",
  "지금 열린 비슷한 공고는 없어요. 해마다 다시 열리는 공고도 많아요.",
];

test("새 문구에 금지어·사정이 드러나는 말이 없다", () => {
  for (const s of NEW_TEXT) for (const w of BANNED) assert.ok(!s.includes(w), `「${w}」: ${s}`);
});

test("화면 파일에도 금지어가 없다(주석 제외)", () => {
  const code = (src) => src.split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*|\{\/\*)/.test(l)).join("\n");
  for (const src of [PAGE, SIMILAR_UI]) for (const w of BANNED) assert.ok(!code(src).includes(w), w);
});

test("말투는 「~해요」, 반말 없음", () => {
  for (const s of [RESULT_TEXT, RESULT_PAST_TEXT, MISSED_COMFORT]) {
    assert.match(s, /요[.?!]?$/);
    assert.doesNotMatch(s, /[^요]\.$|해\?|볼래\?|했어\.|됐어\./);
  }
});

test("화면에 붙어 있다: 상세에 「이것도 같이 볼까요?」, 내 신청에 결과 고르기", () => {
  assert.match(SIMILAR_UI, /이것도 같이 볼까요\?/);
  assert.match(read("../app/apply/[programId]/page.tsx"), /<SimilarPrograms/);
  assert.match(PAGE, /aria-label="결과 고르기"/);
});
