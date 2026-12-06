// 알림함 「마감 3일 전」 시험 — `node --test scripts/test-deadline-alerts.mjs`
//  언제 알림이 생기는지, 「신청했어요」·저장 공고만인지, 폰·서버 알림이 하나로 합쳐지는지,
//  공고 이름에 사정이 드러나면 이름을 빼는지 본다. (lib/deadline-alerts.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ALERT_TITLE,
  NEUTRAL_BODY,
  PASSED_TEXT,
  reasonLine,
  REASON_TEXT,
  addReadKey,
  alertBody,
  alertKey,
  buildDeviceAlerts,
  ddayLabel,
  fromServerRows,
  kstToday,
  mergeInbox,
  parseReadKeys,
  planDeadlineRows,
  reminderDue,
  stillShown,
} from "../lib/deadline-alerts.ts";

const TODAY = "2026-12-10";
const p = (id, deadline, over = {}) => ({ id, title: `공고 ${id}`, apply_deadline: deadline, status: "published", reopen_note: null, ...over });

test("한국 날짜로 오늘을 센다", () => {
  assert.equal(kstToday(new Date("2026-12-09T15:30:00Z")), "2026-12-10");
  assert.equal(kstToday(new Date("2026-12-09T14:59:00Z")), "2026-12-09");
});

test("마감 3일 전부터 마감 당일까지 알림을 만든다", () => {
  assert.equal(reminderDue("2026-12-14", TODAY), false); // D-4
  assert.equal(reminderDue("2026-12-13", TODAY), true); // D-3
  assert.equal(reminderDue("2026-12-10", TODAY), true); // 오늘
  assert.equal(reminderDue("2026-12-09", TODAY), false); // 지남
  assert.equal(reminderDue(null, TODAY), false);
});

test("한 번 생긴 알림은 마감 뒤 7일까지 남는다", () => {
  assert.equal(stillShown("2026-12-03", TODAY), true);
  assert.equal(stillShown("2026-12-02", TODAY), false);
});

test("「신청했어요」·저장한 공고만, 마감 3일 안인 것만 폰 알림이 된다", () => {
  const programs = [p("a", "2026-12-12"), p("b", "2026-12-12"), p("c", "2026-12-20"), p("d", "2026-12-11"), p("e", null)];
  const items = buildDeviceAlerts(programs, ["a", "c"], ["b", "a", "e"], TODAY);
  assert.deepEqual(
    items.map((i) => [i.programId, i.reason]),
    [
      ["a", "applied"],
      ["b", "saved"],
    ]
  );
});

test("내려갔거나 이번 회차가 끝난 공고는 알리지 않는다", () => {
  const programs = [p("a", "2026-12-12", { status: "draft" }), p("b", "2026-12-12", { reopen_note: "내년 3월에 다시 열려요" })];
  assert.equal(buildDeviceAlerts(programs, ["a", "b"], [], TODAY).length, 0);
});

test("읽음 표시는 공고+마감일로 기억하고, 안 읽은 것이 먼저 온다", () => {
  const programs = [p("a", "2026-12-11"), p("b", "2026-12-13")];
  const raw = addReadKey(null, alertKey("a", "2026-12-11"));
  const items = buildDeviceAlerts(programs, [], ["a", "b"], TODAY, parseReadKeys(raw));
  assert.deepEqual(
    items.map((i) => [i.programId, i.read]),
    [
      ["b", false],
      ["a", true],
    ]
  );
  // 마감일이 바뀌면(다음 모집) 새 알림
  const next = buildDeviceAlerts([p("a", "2026-12-12")], [], ["a"], TODAY, parseReadKeys(raw));
  assert.equal(next[0].read, false);
});

test("읽음 기록 글이 깨져 있어도 화면이 안 깨진다", () => {
  assert.equal(parseReadKeys("{oops").size, 0);
  assert.equal(parseReadKeys('[1, "x"]').size, 1);
});

test("폰 알림과 서버 알림이 같은 공고면 하나로 합친다", () => {
  const device = buildDeviceAlerts([p("a", "2026-12-12")], ["a"], [], TODAY);
  const server = fromServerRows(
    [
      { id: "s1", program_id: "a", deadline: "2026-12-12", read_at: "2026-12-10T01:00:00Z", programs: p("a", "2026-12-12") },
      { id: "s2", program_id: "z", deadline: "2026-12-13", read_at: null, programs: p("z", "2026-12-13") },
      { id: "s3", program_id: "y", deadline: "2026-12-13", read_at: null, programs: null },
    ],
    TODAY
  );
  const merged = mergeInbox(device, server, TODAY);
  assert.equal(merged.length, 2);
  const a = merged.find((i) => i.programId === "a");
  assert.equal(a.reason, "applied");
  assert.equal(a.read, true);
  assert.equal(a.serverId, "s1");
});

test("공고 이름에 집안 사정·교육급여가 드러나면 이름 대신 중립 문구", () => {
  assert.equal(alertBody("2027 교육급여 신청 안내"), NEUTRAL_BODY);
  assert.equal(alertBody("한부모가정 자녀 장학금"), NEUTRAL_BODY);
  assert.equal(alertBody("청소년 쉼터 입소 안내"), NEUTRAL_BODY);
  assert.equal(alertBody("  "), NEUTRAL_BODY);
  assert.equal(alertBody("청소년 코딩 캠프"), "청소년 코딩 캠프");
});

test("알림 문구에 금지어·판정형 말이 없다", () => {
  const all = [ALERT_TITLE, NEUTRAL_BODY, PASSED_TEXT, ...Object.values(REASON_TEXT)].join(" ");
  for (const w of ["저소득", "지원대상", "취약계층", "결손", "차상위", "수급", "교육급여", "대상으로 확인"]) {
    assert.ok(!all.includes(w), w);
  }
});

test("마감 지난 알림은 뒤로 가고, 아래 줄이 바뀐다", () => {
  const items = buildDeviceAlerts([p("old", "2026-12-05"), p("soon", "2026-12-12")], [], ["old", "soon"], TODAY);
  assert.deepEqual(items.map((i) => i.programId), ["soon", "old"]);
  assert.equal(reasonLine(items[1], TODAY), PASSED_TEXT);
  assert.equal(reasonLine(items[0], TODAY), REASON_TEXT.saved);
});

test("D-day 글자", () => {
  assert.equal(ddayLabel("2026-12-13", TODAY), "D-3");
  assert.equal(ddayLabel("2026-12-10", TODAY), "오늘 마감");
  assert.equal(ddayLabel("2026-12-08", TODAY), "마감됨");
});

test("하루 작업: 마감 3일 안 공고를 저장한 학생 한 명당 한 줄, 겹치지 않게", () => {
  const programs = [p("a", "2026-12-13"), p("b", "2026-12-20"), p("c", "2026-12-12", { reopen_note: "다음 모집" })];
  const bookmarks = [
    { user_id: "u1", program_id: "a" },
    { user_id: "u1", program_id: "a" },
    { user_id: "u2", program_id: "a" },
    { user_id: "u1", program_id: "b" },
    { user_id: "u3", program_id: "c" },
  ];
  assert.deepEqual(planDeadlineRows(programs, bookmarks, TODAY), [
    { user_id: "u1", program_id: "a", deadline: "2026-12-13", kind: "deadline" },
    { user_id: "u2", program_id: "a", deadline: "2026-12-13", kind: "deadline" },
  ]);
});
