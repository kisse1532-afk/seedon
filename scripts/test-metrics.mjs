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
  METRICS,
  SMALL_TEXT,
  anonCountOn,
  buildPayload,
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
const CLIENT = readFileSync(new URL("../lib/metrics-client.ts", import.meta.url), "utf8");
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

test("알림 숫자에는 공고도 안 붙인다", () => {
  assert.equal(buildPayload("alert_shown", "prog-1").p_program_id, null);
  assert.equal(buildPayload("alert_opened", "prog-1").p_program_id, null);
  assert.equal(buildPayload("applied", "prog-1").p_program_id, "prog-1");
});

test("metric_daily 표의 칸은 날짜·무엇·공고·몇 번 넷뿐 (계정·기기·주소 칸 없음)", () => {
  assert.deepEqual(columnsOf("metric_daily"), ["day", "metric", "program_id", "count"]);
});

test("pilot_schools 표에는 별칭·상태만 (학교 이름·메모 칸 없음)", () => {
  assert.deepEqual(columnsOf("pilot_schools"), ["id", "alias", "status", "created_at", "updated_at"]);
});

test("SQL·브라우저 코드 어디에도 계정·기기를 읽거나 보내는 말이 없다", () => {
  const sqlCode = SQL.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");
  assert.doesNotMatch(sqlCode, ID_WORDS);
  const clientCode = CLIENT.split("\n").filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join("\n");
  assert.doesNotMatch(clientCode, /getUser|getSession|user\.id|user_id/);
  assert.match(clientCode, /rpc\("count_metric", buildPayload\(/);
});

test("새 표는 같은 파일에 권한을 적고, 화면 키(anon)는 표를 직접 못 읽는다", () => {
  assert.match(SQL, /revoke all on public\.metric_daily from anon, authenticated;/);
  assert.match(SQL, /revoke all on public\.pilot_schools from anon, authenticated;/);
  assert.match(SQL, /grant select, insert, update, delete on public\.metric_daily to service_role;/);
  assert.match(SQL, /grant execute on function public\.count_metric\(text, text\) to anon, authenticated, service_role;/);
  assert.doesNotMatch(SQL, /grant select[^;]*metric_daily to anon/);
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
