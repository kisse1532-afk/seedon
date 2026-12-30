// 시범 지표(조각 6) 시험 — `node --test scripts/test-metrics.mjs`
//  ① 서버로 가는 내용·표에 사람을 알아볼 칸이 없는지
//  ② 같은 것은 폰이 한 번만 보내는지(하루 한 번 / 한 번)
//  ③ 5보다 작은 숫자는 「5 미만」으로, 그런 비율은 가리는지
//  ④ 주별 묶기·학교 별칭 검사
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ANON_COUNT_DEFAULT,
  DAILY_CAP,
  METRIC_BODY_MAX,
  METRIC_ENDPOINT,
  RateWindow,
  parseBearer,
  SWITCH_TEXT,
  metricFormats,
  metricRequestInit,
  parseMetricRequest,
  roundCount,
  suspiciousDays,
  METRICS,
  SMALL_TEXT,
  anonCountOn,
  buildPayload,
  isCountableStudent,
  kstDay,
  maskCount,
  parseSent,
  perProgramTotals,
  planSend,
  ratioText,
  schoolAliasProblem,
  weeklyTotals,
} from "../lib/metrics.ts";

const SQL = readFileSync(new URL("../supabase/migrations/20261209_pilot_metrics.sql", import.meta.url), "utf8");
// count_metric 함수를 마지막으로 새로 쓴 파일 (2026-12-11 result_passed 추가). 상한·잠금은 이 파일 기준으로도 본다.
const SQL_LATEST = readFileSync(new URL("../supabase/migrations/20261211_result_date_and_passed_metric.sql", import.meta.url), "utf8");
const CLIENT = readFileSync(new URL("../lib/metrics-client.ts", import.meta.url), "utf8");
const ROUTE = readFileSync(new URL("../app/api/metric/route.ts", import.meta.url), "utf8");
const BUTTON = readFileSync(new URL("../app/apply/[programId]/AppliedButton.tsx", import.meta.url), "utf8");
const APPLY_PAGE = readFileSync(new URL("../app/apply/[programId]/page.tsx", import.meta.url), "utf8");
const POLICY = readFileSync(new URL("../lib/policy.ts", import.meta.url), "utf8");
const ADMIN_PAGE = readFileSync(new URL("../app/admin/metrics/page.tsx", import.meta.url), "utf8");
const codeOnly = (src) => src.split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join("\n");
const ID_WORDS = /user_id|auth\.uid|device|ip_addr|inet|session|email|phone|user_agent|fingerprint/i;

/** create table 블록의 칸 이름만 뽑는다 */
function columnsOf(table) {
  const m = new RegExp(`create table if not exists public\\.${table} \\(([\\s\\S]*?)\\n\\);`).exec(SQL);
  assert.ok(m, `${table} 표가 SQL에 있어야 함`);
  return m[1]
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("constraint") && !l.startsWith("or ") && !l.startsWith("(") && !l.startsWith(")"))
    .map((l) => l.split(/\s+/)[0]);
}

/* ── ① 식별자를 저장하지 않는다 ─────────────────────── */

test("서버로 가는 내용은 「무엇」과 「공고」 두 칸뿐", () => {
  for (const metric of METRICS) {
    const p = buildPayload(metric, "prog-1");
    assert.deepEqual(Object.keys(p).sort(), ["p_metric", "p_program_id"]);
  }
});

test("알림 숫자: 공고는 하루 중복 막기에만 보내고, 합계 표에는 DB가 null로 남긴다", () => {
  assert.equal(buildPayload("alert_shown", "prog-1").p_program_id, "prog-1");
  assert.equal(buildPayload("applied", "prog-1").p_program_id, "prog-1");
  assert.match(SQL, /if p_metric in \('alert_shown', 'alert_opened'\) then\s+v_program := null;/);
});

test("metric_daily 표의 칸은 날짜·무엇·공고·몇 번 넷뿐 (계정·기기·주소 칸 없음)", () => {
  assert.deepEqual(columnsOf("metric_daily"), ["day", "metric", "program_id", "count"]);
});

test("pilot_schools 표에는 별칭·상태만 (학교 이름·메모 칸 없음)", () => {
  assert.deepEqual(columnsOf("pilot_schools"), ["id", "alias", "status", "created_at", "updated_at"]);
});

test("계정 id는 어느 표에도 저장하지 않는다 — 함수 안에서 그날 소금으로 가림값만 만든다", () => {
  const sqlCode = SQL.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  // 표 정의에 계정·기기·주소 칸이 없다
  for (const t of ["metric_daily", "metric_seen", "metric_day_salt", "pilot_schools"]) {
    assert.doesNotMatch(columnsOf(t).join(" "), ID_WORDS, t);
  }
  assert.deepEqual(columnsOf("metric_seen"), ["day", "h", "primary"]);
  assert.deepEqual(columnsOf("metric_day_salt"), ["day", "salt"]);
  // 계정 id는 hmac 재료로만 쓰이고, 그날 소금·가림값은 날이 바뀌면 지운다
  assert.match(sqlCode, /extensions\.hmac\(convert_to\(p_user::text/);
  assert.match(sqlCode, /delete from public\.metric_seen where day < v_day;/);
  assert.match(sqlCode, /delete from public\.metric_day_salt where day < v_day;/);
  assert.doesNotMatch(sqlCode, /insert into public\.\w+ [^;]*p_user/, "계정 id를 그대로 넣는 insert가 없다");
  // 브라우저는 계정 id를 보내지 않는다(로그인 열쇠만 씨드온 서버로)
  const clientCode = codeOnly(CLIENT);
  assert.doesNotMatch(clientCode, /user\.id|user_id/);
  assert.match(clientCode, /fetch\(METRIC_ENDPOINT, metricRequestInit\(metric, programId, token\)\)/);
});

test("새 표는 같은 파일에 권한을 적고, 화면 키(anon)는 표를 직접 못 읽는다", () => {
  assert.match(SQL, /revoke all on public\.metric_daily from anon, authenticated;/);
  assert.match(SQL, /revoke all on public\.pilot_schools from anon, authenticated;/);
  assert.match(SQL, /revoke all on public\.metric_day_salt from public, anon, authenticated, service_role;/);
  assert.match(SQL, /revoke all on public\.metric_seen from public, anon, authenticated, service_role;/);
  assert.match(SQL, /grant select, insert, update, delete on public\.metric_daily to service_role;/);
  assert.match(SQL, /grant execute on function public\.count_metric\(text, text, uuid\) to service_role;/);
  assert.doesNotMatch(SQL, /grant select[^;]*metric_daily to anon/);
  assert.doesNotMatch(SQL, /grant [^;]*metric_(seen|day_salt)/);
});

test("폰의 「이미 보냈어요」 기억에도 계정은 없다 — 열쇠는 무엇·공고·날짜(또는 알림)", () => {
  const { nextRaw } = planSend(null, "applied", "2026-12-10", "prog-1");
  assert.deepEqual(JSON.parse(nextRaw), { "applied|prog-1": "2026-12-10" });
});

/* ── ② 한 번만 센다 ─────────────────────────────── */

test("공고 열어 봄: 같은 공고는 하루 한 번, 다음 날은 다시", () => {
  const a = planSend(null, "program_view", "2026-12-10", "p");
  assert.equal(a.send, true);
  const b = planSend(a.nextRaw, "program_view", "2026-12-10", "p");
  assert.equal(b.send, false);
  const c = planSend(b.nextRaw, "program_view", "2026-12-11", "p");
  assert.equal(c.send, true);
  const d = planSend(c.nextRaw, "program_view", "2026-12-11", "q");
  assert.equal(d.send, true);
});

test("신청했어요: 같은 공고는 껐다 켜도, 다음 날 눌러도 한 번", () => {
  const a = planSend(null, "applied", "2026-12-10", "p");
  assert.equal(planSend(a.nextRaw, "applied", "2026-12-10", "p").send, false);
  assert.equal(planSend(a.nextRaw, "applied", "2026-12-20", "p").send, false);
});

test("알림: 같은 알림은 생김·열림 각각 한 번", () => {
  const a = planSend(null, "alert_shown", "2026-12-10", null, "p|2026-12-12");
  assert.equal(planSend(a.nextRaw, "alert_shown", "2026-12-11", null, "p|2026-12-12").send, false);
  const b = planSend(a.nextRaw, "alert_opened", "2026-12-11", null, "p|2026-12-12");
  assert.equal(b.send, true);
  assert.equal(planSend(b.nextRaw, "alert_shown", "2026-12-11", null, "p|2027-01-05").send, true);
});

test("오래된 기억은 지우고, 망가진 기억은 무시한다", () => {
  const old = JSON.stringify({ "view|p|2025-01-01": "2025-01-01", bad: 3 });
  const r = planSend(old, "program_view", "2026-12-10", "q");
  assert.deepEqual(Object.keys(JSON.parse(r.nextRaw)), ["view|q|2026-12-10"]);
  assert.deepEqual(parseSent("{망가짐"), {});
  assert.deepEqual(parseSent("[1,2]"), {});
});

test("학생 스위치: 끄면 off, 켜면 on, 안 골랐으면 기본값", () => {
  assert.equal(anonCountOn("off"), false);
  assert.equal(anonCountOn("on"), true);
  assert.equal(anonCountOn(null), ANON_COUNT_DEFAULT);
  assert.equal(anonCountOn(null, false), false);
  assert.equal(anonCountOn("이상한값", false), false);
});

/* ── ③ 5 미만 가리기 ─────────────────────────────── */

test("1~4는 「5 미만」, 0과 5 이상은 그대로", () => {
  assert.equal(maskCount(0), "0");
  for (const n of [1, 2, 3, 4]) assert.equal(maskCount(n), SMALL_TEXT);
  assert.equal(SMALL_TEXT, "5 미만");
  assert.equal(maskCount(5), "5");
  assert.equal(maskCount(1234), "1,234");
});

test("비율은 위·아래 둘 다 5 이상일 때만", () => {
  assert.equal(ratioText(3, 100), "아직 숫자가 적어요"); // 3%라고 쓰면 3이 드러남
  assert.equal(ratioText(4, 4), "아직 숫자가 적어요");
  assert.equal(ratioText(0, 3), "아직 숫자가 적어요");
  assert.equal(ratioText(5, 20), "25%");
  assert.equal(ratioText(10, 10), "100%");
});

/* ── ④ 주별 묶기 · 학교 별칭 ───────────────────────── */

test("최근 4주를 7일씩, 오래된 주부터", () => {
  const rows = [
    { day: "2026-12-10", metric: "applied", program_id: "p", count: 3 },
    { day: "2026-12-04", metric: "applied", program_id: "p", count: 2 },
    { day: "2026-12-03", metric: "alert_shown", program_id: null, count: 7 },
    { day: "2026-11-12", metric: "program_view", program_id: "p", count: 9 },
    { day: "2026-11-11", metric: "program_view", program_id: "p", count: 100 }, // 4주 밖
    { day: "2026-12-10", metric: "이상한것", program_id: null, count: 50 },
  ];
  const w = weeklyTotals(rows, "2026-12-10");
  assert.equal(w.length, 4);
  assert.deepEqual(
    w.map((x) => [x.start, x.end]),
    [
      ["2026-11-13", "2026-11-19"],
      ["2026-11-20", "2026-11-26"],
      ["2026-11-27", "2026-12-03"],
      ["2026-12-04", "2026-12-10"],
    ],
  );
  assert.equal(w[3].applied, 5);
  assert.equal(w[2].alert_shown, 7);
  assert.equal(w.reduce((a, x) => a + x.program_view, 0), 0);
});

test("공고별 합계는 신청 많은 순", () => {
  const t = perProgramTotals([
    { day: "2026-12-10", metric: "applied", program_id: "a", count: 1 },
    { day: "2026-12-10", metric: "applied", program_id: "b", count: 6 },
    { day: "2026-12-09", metric: "program_view", program_id: "a", count: 30 },
    { day: "2026-12-09", metric: "alert_shown", program_id: null, count: 30 },
  ]);
  assert.deepEqual(t, [
    { program_id: "b", applied: 6, program_view: 0 },
    { program_id: "a", applied: 1, program_view: 30 },
  ]);
});

test("한국 날짜", () => {
  assert.equal(kstDay(new Date("2026-12-09T15:30:00Z")), "2026-12-10");
  assert.equal(kstDay(new Date("2026-12-09T14:59:00Z")), "2026-12-09");
});

test("학교 별칭: 「학교 A」는 되고, 학교 이름처럼 보이면 안 된다", () => {
  assert.equal(schoolAliasProblem("학교 A"), null);
  assert.equal(schoolAliasProblem("B"), null);
  assert.ok(schoolAliasProblem(""));
  assert.ok(schoolAliasProblem("서울가나고등학교"));
  assert.ok(schoolAliasProblem("가나중학교"));
  assert.ok(schoolAliasProblem("가나중"));
  assert.ok(schoolAliasProblem("다라여고"));
  assert.ok(schoolAliasProblem("아주아주긴별칭입니다열세자"));
});

/* ── 검사 반영 #126 ─────────────────────────────────── */

// P1-a 재현: 로그인한 학생이 +1을 보낼 때 계정 열쇠(토큰)가 같이 가던 것.
// 전에는 로그인용 Supabase 연결(lib/supabase)의 rpc를 써서 Authorization: Bearer <학생 토큰>이 저절로 붙었다.
test("로그인한 학생만: 로그인 안 했으면 폰이 안 보내고, 서버도 열쇠 없으면 안 센다", () => {
  const code = codeOnly(CLIENT);
  assert.match(code, /supabase\.auth\.getSession\(\)/);
  assert.match(code, /if \(!token\) return false;/, "로그인 안 했으면 보내지 않는다");
  assert.doesNotMatch(code, /\.rpc\(/, "DB 함수를 브라우저가 직접 부르지 않는다");
  for (const metric of METRICS) {
    const init = metricRequestInit(metric, "prog-1", "tok.en_xxxxxxxxxxxxxxxxxxxx");
    assert.deepEqual(Object.keys(init.headers).sort(), ["authorization", "content-type"]);
    assert.equal(init.headers.authorization, "Bearer tok.en_xxxxxxxxxxxxxxxxxxxx");
    assert.equal(init.credentials, "omit", "쿠키는 안 붙인다");
    assert.equal(init.referrerPolicy, "no-referrer");
    assert.deepEqual(Object.keys(JSON.parse(init.body)).sort(), ["p_metric", "p_program_id"]);
  }
  assert.equal(METRIC_ENDPOINT, "/api/metric");
  assert.equal(parseBearer(null), null);
  assert.equal(parseBearer("Basic abc"), null);
  assert.equal(parseBearer("Bearer short"), null);
  assert.equal(parseBearer("Bearer tok.en_xxxxxxxxxxxxxxxxxxxx"), "tok.en_xxxxxxxxxxxxxxxxxxxx");
  const route = codeOnly(ROUTE);
  assert.match(route, /if \(!token\) return reply\(401\);/);
  assert.match(route, /supabaseAdmin\.auth\.getUser\(token\)/);
  assert.match(route, /if \(authError \|\| !userId\) return reply\(401\);/);
  assert.doesNotMatch(route, /cookies|x-forwarded-for/i, "쿠키·접속 주소를 읽지 않는다");
  assert.doesNotMatch(route, /console\./, "서버가 로그를 남기지 않는다");
  // 로그인 확인은 세기 직전에만(미리보기·로컬은 세지 않음)
  assert.ok(route.indexOf('process.env.VERCEL_ENV !== "production"') < route.indexOf("auth.getUser"));
});

// P1-b 재현: 공개 키로 count_metric을 직접 몇 번이고 불러 숫자를 부풀릴 수 있던 것.
test("P1-b: DB 함수는 서버 키로만 부를 수 있다 (공개 키·로그인 학생 직접 호출 닫힘)", () => {
  const sql = SQL.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.match(sql, /revoke execute on function public\.count_metric\(text, text, uuid\) from anon, authenticated;/);
  assert.doesNotMatch(sql, /grant execute on function public\.count_metric[^;]*\b(anon|authenticated)\b/);
  assert.match(sql, /set search_path = ''/);
  // 계정 없으면·운영자 계정이면 안 센다
  assert.match(sql, /if p_metric is null or p_user is null then\s+return;/);
  assert.match(sql, /user_profiles where user_id = p_user and is_internal/);
  // 같은 학생·같은 무엇·같은 공고는 하루 한 번
  assert.match(sql, /insert into public\.metric_seen \(day, h\) values \(v_day, v_h\) on conflict do nothing;\s+if not found then\s+return;/);
  // 한 번 부르면 +1, 하루 상한, 게시 공고만
  assert.match(sql, /values \(v_day, p_metric, v_program, 1\)/);
  assert.match(sql, /do update set count = m\.count \+ 1\s+where m\.count < v_cap;/);
  assert.match(sql, /status = 'published'/);
  const latest = SQL_LATEST.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  for (const [m, cap] of Object.entries(DAILY_CAP)) {
    assert.match(latest, new RegExp(`when '${m}' then ${cap}\\b`), `${m} 상한이 화면(DAILY_CAP)과 마지막 SQL에서 같아야 함`);
    if (m !== "result_passed") assert.match(sql, new RegExp(`when '${m}' then ${cap}\\b`), `${m} 상한(처음 SQL)`);
  }
  // 마지막 SQL도 같은 잠금을 지킨다
  assert.match(latest, /revoke execute on function public\.count_metric\(text, text, uuid\) from anon, authenticated;/);
  assert.doesNotMatch(latest, /grant execute on function public\.count_metric[^;]*\b(anon|authenticated)\b/);
  assert.match(latest, /set search_path = ''/);
  assert.match(latest, /user_profiles where user_id = p_user and is_internal/);
  assert.match(latest, /insert into public\.metric_seen \(day, h\) values \(v_day, v_h\) on conflict do nothing;\s+if not found then\s+return;/);
  assert.match(latest, /do update set count = m\.count \+ 1\s+where m\.count < v_cap;/);
  assert.match(ROUTE, /supabaseAdmin\.rpc\("count_metric", \{ \.\.\.payload, p_user: userId \}\)/);
});

test("P1-b: 이상한 요청은 서버가 거절한다 — 칸·이름·공고 모양·크기", () => {
  const ok = (o) => parseMetricRequest(JSON.stringify(o));
  assert.deepEqual(ok({ p_metric: "applied", p_program_id: "contest-tk-enttech-01" }), {
    p_metric: "applied",
    p_program_id: "contest-tk-enttech-01",
  });
  assert.deepEqual(ok({ p_metric: "alert_shown", p_program_id: null }), { p_metric: "alert_shown", p_program_id: null });
  assert.deepEqual(ok({ p_metric: "alert_opened" }), { p_metric: "alert_opened", p_program_id: null });

  assert.equal(ok({ p_metric: "applied", p_program_id: "p", count: 1000 }), null, "몇을 더할지 보낼 수 없다");
  assert.equal(ok({ p_metric: "applied", p_program_id: "p", day: "2026-01-01" }), null, "날짜를 보낼 수 없다");
  assert.equal(ok({ p_metric: "applied", p_program_id: "p", user_id: "u" }), null);
  assert.equal(ok({ p_metric: "signup", p_program_id: "p" }), null, "허용 안 된 이름");
  assert.equal(ok({ p_metric: "applied" }), null, "공고 없는 신청");
  assert.equal(ok({ p_metric: "applied", p_program_id: "<script>" }), null);
  assert.equal(ok({ p_metric: "applied", p_program_id: "a".repeat(121) }), null);
  assert.equal(ok({ p_metric: "applied", p_program_id: 7 }), null);
  assert.deepEqual(ok({ p_metric: "alert_shown", p_program_id: "p" }), { p_metric: "alert_shown", p_program_id: "p" }, "알림 공고는 중복 막기용으로 받는다");
  assert.equal(ok({ p_metric: "alert_shown", p_program_id: "<x>" }), null);
  assert.equal(parseMetricRequest("[]"), null);
  assert.equal(parseMetricRequest("망가짐"), null);
  assert.equal(parseMetricRequest(""), null);
  assert.equal(parseMetricRequest(" ".repeat(METRIC_BODY_MAX + 1)), null);
});

test("P1-b: 같은 곳에서 1분에 너무 많이 오면 멈추고, 1분 뒤 다시 받는다", () => {
  const r = new RateWindow(3, 5, 60_000);
  assert.deepEqual([1, 2, 3, 4].map(() => r.allow("a", 1000)), [true, true, true, false]);
  assert.equal(r.allow("b", 1000), true);
  assert.equal(r.allow("c", 1000), true);
  assert.equal(r.allow("d", 1000), false, "서버 전체 상한");
  assert.equal(r.allow("a", 61_000), true, "1분 지나면 다시");
  assert.match(ROUTE, /limiter\.allow\(key, Date\.now\(\)\)/);
  assert.match(ROUTE, /createHash\("sha256"\)\.update\(SALT \+ userId\)/, "계정은 무작위 글자와 섞어서만 센다");
  assert.match(ROUTE, /VERCEL_ENV/, "미리보기 배포는 세지 않는다");
});

test("P1-b: 하루 상한에 닿은 날은 「부풀리기 의심」으로 골라낸다", () => {
  const rows = [
    { day: "2026-12-08", metric: "applied", program_id: "p", count: DAILY_CAP.applied },
    { day: "2026-12-09", metric: "applied", program_id: "p", count: 12 },
    { day: "2026-12-07", metric: "alert_shown", program_id: null, count: DAILY_CAP.alert_shown },
  ];
  assert.deepEqual(suspiciousDays(rows), ["2026-12-07", "2026-12-08"]);
  // 주별 표 안내에는 합격 기록을 섞지 않고, 합격 기록은 자기 칸에서 따로 알린다(검사 #136 P2)
  assert.match(ADMIN_PAGE, /const flagged = suspiciousDays\(rows\.filter\(\(r\) => r\.metric !== "result_passed"\)\)/);
  assert.match(ADMIN_PAGE, /const passedFlagged = suspiciousDays\(rows\.filter\(\(r\) => r\.metric === "result_passed"\)\)/);
});

// P1-c 재현: 스위치를 끄면 「아무 숫자도 안 가요」라고 했지만, 같은 화면의 TrackPageView가
// 계정 붙은 열람 기록을 계속 보냈다. 이번 PR은 그 기록(기존 기능)을 바꾸지 않고, 문구를 사실대로 고쳤다.
test("P1-c: 같은 화면에 기존 열람 기록이 있으면, 끈 문구는 그 기록이 따로 남는다고 말한다", () => {
  assert.match(APPLY_PAGE, /<TrackPageView/, "공고 화면에 기존 열람 기록이 있다(이번 PR 범위 밖)");
  assert.doesNotMatch(SWITCH_TEXT.off, /아무 숫자도|아무것도|모두|전부/);
  assert.match(SWITCH_TEXT.off, /따로 남아요/);
  assert.match(SWITCH_TEXT.off, /계정에 붙어요/);
  assert.doesNotMatch(SWITCH_TEXT.on, /씨드온도 몰라요/, "같은 화면 기존 기록에는 계정이 붙을 수 있다");
  assert.doesNotMatch(BUTTON, /아무 숫자도 안 가요/);
  assert.match(BUTTON, /SWITCH_TEXT\.on : SWITCH_TEXT\.off/);
  // 처리방침도 이 스위치가 이 숫자만 끈다고 말한다
  assert.match(POLICY, /이 스위치는 이 숫자만 꺼요/);
});

test("P1-c: 스위치 문구도 「~해요」체, 반말·「~합니다」 없음", () => {
  for (const t of Object.values(SWITCH_TEXT)) {
    assert.doesNotMatch(t, /합니다|됩니다|[가-힣](다|어|야|지)\.$/);
    assert.match(t, /요\)?\.$/);
  }
});

// P2 재현: 주별 칸 하나만 「5 미만」으로 가려도 위 합계에서 빼면 되살아났다(56 − 10 − 18 − 26 = 2).
test("P2: 가린 칸이 있는 지표는 합계·주별·공고별을 모두 어림해서 빼기로 못 되살린다", () => {
  const today = "2026-12-28";
  const rows = [
    { day: "2026-12-01", metric: "alert_opened", program_id: null, count: 2 },
    { day: "2026-12-08", metric: "alert_opened", program_id: null, count: 10 },
    { day: "2026-12-15", metric: "alert_opened", program_id: null, count: 18 },
    { day: "2026-12-22", metric: "alert_opened", program_id: null, count: 26 },
    { day: "2026-12-22", metric: "alert_shown", program_id: null, count: 120 },
    { day: "2026-12-22", metric: "program_view", program_id: "a", count: 40 },
    { day: "2026-12-22", metric: "program_view", program_id: "b", count: 12 },
  ];
  const weeks = weeklyTotals(rows, today);
  assert.deepEqual(weeks.map((w) => w.alert_opened), [2, 10, 18, 26]);
  const f = metricFormats(rows, weeks);
  const total = weeks.reduce((a, w) => a + w.alert_opened, 0);
  assert.equal(f.alert_opened.rounded, true);
  const shown = [f.alert_opened.count(total), ...weeks.map((w) => f.alert_opened.count(w.alert_opened))];
  assert.deepEqual(shown, ["약 60", SMALL_TEXT, "약 10", "약 20", "약 30"]);
  for (const exact of ["56", "10", "18", "26"]) assert.ok(!shown.includes(exact), `${exact}가 그대로 보이면 안 됨`);
  // 가린 칸이 없는 지표는 그대로 정확히
  assert.equal(f.alert_shown.rounded, false);
  assert.equal(f.alert_shown.count(120), "120");
  assert.equal(f.program_view.rounded, false);
});

test("P2: 주별엔 가린 칸이 없어도 공고별에 있으면 어림 (공고별 합과 주별 합을 맞대 보기 막기)", () => {
  const rows = [
    { day: "2026-12-22", metric: "applied", program_id: "a", count: 30 },
    { day: "2026-12-22", metric: "applied", program_id: "b", count: 3 },
  ];
  const weeks = weeklyTotals(rows, "2026-12-28");
  const f = metricFormats(rows, weeks);
  assert.equal(f.applied.rounded, true);
  assert.equal(f.applied.count(33), "약 30");
  assert.equal(f.applied.count(3), SMALL_TEXT);
  assert.equal(ratioText(33, 120, true), "약 30%");
  assert.equal(ratioText(33, 120), "28%");
});

test("어림: 0은 0, 1~4는 「5 미만」, 5 이상은 10 단위", () => {
  assert.equal(roundCount(0), "0");
  assert.equal(roundCount(4), SMALL_TEXT);
  assert.equal(roundCount(5), "약 10");
  assert.equal(roundCount(14), "약 10");
  assert.equal(roundCount(15), "약 20");
  assert.equal(roundCount(1234), "약 1,230");
});

test("P2: 처리방침 — 알림이 생길 때도 센다고 적고, 「5명」이 아니라 「5」", () => {
  assert.match(POLICY, /알림함에 마감 알림이 생기거나/);
  assert.doesNotMatch(POLICY, /5명보다 적으면/);
  assert.doesNotMatch(POLICY, /계정·폰 정보\)는 같이 보내지 않고 저장하지도 않아서/);
});

// 검사 #126 P1-1 재현: 로그인만 확인하고 학생인지는 안 봐서 어른·회원 정보 없는 계정도 셌던 것.
test("P1(#126): 로그인한 「학생」만 센다 — 어른·프로필 없음·운영자·나이 미확인은 안 센다", () => {
  const youth = { role: "youth", birth_year: 2010, is_internal: false };
  assert.equal(isCountableStudent(youth, true), true);
  assert.equal(isCountableStudent(null, true), false, "회원 정보 없는 계정");
  assert.equal(isCountableStudent({ ...youth, role: "adult" }, true), false, "선생님·보호자 계정");
  assert.equal(isCountableStudent({ ...youth, role: null }, true), false, "역할 안 고른 계정");
  assert.equal(isCountableStudent({ ...youth, birth_year: null }, true), false, "몇 년생인지 없음");
  assert.equal(isCountableStudent({ ...youth, is_internal: true }, true), false, "운영자 계정");
  assert.equal(isCountableStudent(youth, false), false, "만 14세 확인 안 됨");

  const route = codeOnly(ROUTE);
  // 서버가 그 계정의 회원 정보를 직접 읽고, 학생이 아니면 count_metric 전에 돌려보낸다
  assert.match(route, /\.from\("user_profiles"\)/);
  assert.match(route, /\.eq\("user_id", userId\)/);
  assert.match(route, /if \(profileError\) return reply\(503\);/);
  assert.match(route, /if \(!isCountableStudent\(profile \?\? null, ageOk\)\) return reply\(204\);/);
  assert.match(route, /checkAge\(profile\?\.birth_year, profile\?\.birthday_passed\)/);
  const gate = route.indexOf("isCountableStudent(");
  assert.ok(route.indexOf("auth.getUser") < gate, "로그인 확인 뒤에 학생 확인");
  assert.ok(gate < route.indexOf('rpc("count_metric"'), "학생 확인 뒤에만 센다");
});
