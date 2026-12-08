// 알림함 「마감 3일 전」 시험 — `node --test scripts/test-deadline-alerts.mjs`
//  언제 알림이 생기는지, 「신청했어요」·저장 공고만인지, 폰·서버 알림이 하나로 합쳐지는지,
//  공고 이름에 사정이 드러나면 이름을 빼는지 본다. (lib/deadline-alerts.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ALERT_TITLE,
  PASSED_TITLE,
  SAFE_TITLES,
  alertTitle,
  displayBody,
  neutralBody,
  safeTitle,
  PASSED_TEXT,
  reasonLine,
  REASON_TEXT,
  addReadKey,
  alertKey,
  buildDeviceAlerts,
  countsForAlertMetric,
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

// 운영 DB 게시 공고 47개 (2026-12-06 읽기만 해서 옮김). true = 이름을 보여도 됨
const REAL = [
  ["career-01", "꿈길 진로체험", "career", true],
  ["careernet-counsel-01", "커리어넷 진로상담", "career", true],
  ["careernet-test-01", "커리어넷 진로심리검사", "career", true],
  ["dream-01", "자립 청소년 꿈지원", "career", false],
  ["worknet-jobtest-01", "워크넷 직업심리검사", "career", true],
  ["contest-gangwon-volunteer-01", "2026년 강원 청소년자원봉사 및 우수활동대회", "contest", true],
  ["contest-gyeonggi-volunteer-01", "2026년 제29회 경기도 청소년자원봉사대회", "contest", true],
  ["contest-icm-comic-01", "2026 청소년 무예 만화 공모전", "contest", true],
  ["contest-kosa-aisw-01", "대한민국 고등학생 AI·SW 개발 공모전", "contest", true],
  ["contest-nammok-milal-01", "대한민국청소년밀알영상제", "contest", true],
  ["contest-tk-enttech-01", "청소년 AI 영화·영상 공모전", "contest", true],
  ["contest-ulsan-volunteer-01", "2026년 울산광역시 청소년자원봉사대회", "contest", true],
  ["contest-youngsang-svm-01", "전국 중학생 작품 공모전", "contest", true],
  ["chorogusan-mindup-01", "학교로 찾아가는 심리지원사업 마인드업(Mind-Up)", "counseling", false],
  ["counsel-01", "청소년동반자 프로그램 (1388)", "counseling", false],
  ["mindcare-voucher-01", "정신건강 심리상담 바우처사업", "counseling", false],
  ["arte-humancamp-01", "2026 청소년 인문캠프 <문문문>", "culture", true],
  ["beautifulfund-swimmap-01", "청소년 커뮤니티활동 지원사업 쉼표", "culture", false],
  ["culture-01", "문화누리카드", "culture", false],
  ["daegu-leathercraft-01", "꿈꿈가죽공예사 — 나만의 가죽지갑 만들기", "culture", true],
  ["mcst-culture-trip-01", "2026 청소년 문화관광 체험여행", "culture", false],
  ["mmca-free-01", "국립현대미술관 만 24세 이하 무료 관람", "culture", true],
  ["seoul-groupactivity-01", "서울시 청소년 그룹활동 지원사업", "culture", true],
  ["edu-01", "교육급여", "education", false],
  ["edu-mentor-01", "대학생청소년교육지원사업", "education", false],
  ["eundtorak-mentor-01", "은뜨락멘토단 진로멘토링", "education", true],
  ["gg-youth-scholar-01", "경기도 청소년 생활장학금", "education", false],
  ["gn-01", "희망나눔꿈지원사업", "education", false],
  ["hana-outschool-scholar-01", "학교 밖 청소년 장학지원사업", "education", false],
  ["jump-mentor-01", "점프 청소년학습지원", "education", false],
  ["ktng-sangsang-01", "상상장학사업", "education", false],
  ["samsung-dreamclass-01", "삼성드림클래스", "education", false],
  ["seoul-miraekkumteo-01", "서울미래꿈터장학금", "education", false],
  ["shinhan-jarip-01", "자립준비청년 장학사업", "education", false],
  ["beautifulfund-housing-01", "2026 주거위기청년 지원사업", "housing", false],
  ["housing-01", "청소년쉼터", "housing", false],
  ["lh-youth-housing-01", "자립준비청년·가정 밖 청소년 임대주택", "housing", false],
  ["youth-jarip-center-01", "청소년자립지원관", "housing", false],
  ["cf-living-01", "가족돌봄 아동지원사업", "living", false],
  ["crisis-youth-01", "위기청소년 특별지원사업", "living", false],
  ["housing-02", "자립준비청년 자립수당·자립정착금", "living", false],
  ["living-01", "청소년 방과후아카데미", "living", false],
  ["naviyam-01", "나비얌 급식카드 앱", "living", false],
  ["puum-01", "품 (puum)", "living", false],
  ["seoul-selfcare-01", "가족돌봄청소년·청년 자기돌봄비 지원", "living", false],
  ["worldvision-crisischild-01", "위기아동지원사업", "living", false],
  ["youth-savings-01", "청년내일저축계좌", "living", false],
];

test("실제 공고 47개: 허용 목록에 있는 이름만 보이고 나머지는 숨긴다", () => {
  assert.equal(REAL.length, 47);
  for (const [id, title, , shown] of REAL) {
    assert.equal(safeTitle({ id, title }), shown ? title : null, title);
  }
  // 허용 목록에는 위 표에서 보여도 된다고 한 것만 있다
  assert.deepEqual(Object.keys(SAFE_TITLES).sort(), REAL.filter((r) => r[3]).map((r) => r[0]).sort());
});

test("목록에 없는 이름은 무엇이든 숨긴다 (검사 P1 재현 입력)", () => {
  for (const title of ["가족돌봄청년 지원사업", "미혼모 가정 생활비 지원", "교육·급여 신청 안내", "청소년 코딩 캠프"]) {
    assert.equal(safeTitle({ id: "new-01", title }), null, title);
  }
  // 목록에 있는 공고라도 이름이 바뀌면 다시 볼 때까지 숨긴다
  assert.equal(safeTitle({ id: "career-01", title: "꿈길 진로체험 (위기청소년 우선)" }), null);
  assert.equal(safeTitle({ id: "career-01", title: "꿈길 진로체험 2027" }), null);
});

test("숨길 때 문구: 저장/신청 + 짐작이 안 되는 분류만", () => {
  assert.equal(neutralBody("saved", "contest"), "저장한 공모전·대회 공고");
  assert.equal(neutralBody("applied", "education"), "신청한 교육 공고");
  assert.equal(neutralBody("saved", "housing"), "저장한 공고");
  assert.equal(neutralBody("saved", "living"), "저장한 공고");
  assert.equal(neutralBody("applied", "counseling"), "신청한 공고");
  assert.equal(neutralBody("saved", null), "저장한 공고");
  const [item] = buildDeviceAlerts([{ ...p("edu-01", "2026-12-12"), title: "교육급여", category: "education" }], ["edu-01"], [], TODAY);
  assert.equal(displayBody(item), "신청한 교육 공고");
  const [ok] = buildDeviceAlerts([{ ...p("career-01", "2026-12-12"), title: "꿈길 진로체험", category: "career" }], [], ["career-01"], TODAY);
  assert.equal(displayBody(ok), "꿈길 진로체험");
});

test("알림 문구에 금지어·판정형 말이 없다", () => {
  const cats = ["education", "career", "culture", "contest", "housing", "living", "counseling", null];
  const neutral = cats.flatMap((c) => [neutralBody("saved", c), neutralBody("applied", c)]);
  const all = [ALERT_TITLE, PASSED_TITLE, PASSED_TEXT, ...Object.values(REASON_TEXT), ...neutral].join(" ");
  for (const w of ["저소득", "지원대상", "취약계층", "결손", "차상위", "수급", "교육급여", "대상으로 확인", "합니다", "됩니다"]) {
    assert.ok(!all.includes(w), w);
  }
});

test("마감이 지난 공고를 오늘 저장해도 안 읽은 「마감이 다가와요」가 새로 뜨지 않는다", () => {
  const [item] = buildDeviceAlerts([p("late", "2026-12-08")], [], ["late"], TODAY);
  assert.equal(item.read, true);
  assert.equal(alertTitle(item, TODAY), PASSED_TITLE);
  const [soon] = buildDeviceAlerts([p("soon", "2026-12-11")], [], ["soon"], TODAY);
  assert.equal(soon.read, false);
  assert.equal(alertTitle(soon, TODAY), ALERT_TITLE);
});

test("서버 기록도 지금 공고를 다시 본다: 마감일이 바뀌었거나 회차가 끝났으면 뺀다", () => {
  const rows = [
    { id: "s1", program_id: "a", deadline: "2026-12-12", read_at: null, programs: p("a", "2026-12-20") },
    { id: "s2", program_id: "b", deadline: "2026-12-12", read_at: null, programs: p("b", "2026-12-12", { reopen_note: "내년에 다시" }) },
    { id: "s3", program_id: "c", deadline: "2026-12-12", read_at: null, programs: p("c", "2026-12-12") },
  ];
  assert.deepEqual(fromServerRows(rows, TODAY).map((i) => i.programId), ["c"]);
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

test("대상이 보호·가정 밖·형편인 사업은 이름이 중립이어도 폰·서버·합친 알림 모두 숨긴다 (재검사 P1)", () => {
  const cases = [
    ["beautifulfund-swimmap-01", "청소년 커뮤니티활동 지원사업 쉼표", "culture", "문화체험"],
    ["seoul-miraekkumteo-01", "서울미래꿈터장학금", "education", "교육"],
    ["ktng-sangsang-01", "상상장학사업", "education", "교육"],
    ["mcst-culture-trip-01", "2026 청소년 문화관광 체험여행", "culture", "문화체험"],
    ["jump-mentor-01", "점프 청소년학습지원", "education", "교육"],
  ];
  for (const [id, title, category, label] of cases) {
    const prog = p(id, "2026-12-12", { title, category });
    // 폰 계산: 「신청했어요」
    const [device] = buildDeviceAlerts([prog], [id], [], TODAY);
    assert.equal(displayBody(device), `신청한 ${label} 공고`, title);
    // 서버 기록: 저장
    const [server] = fromServerRows([{ id: `s-${id}`, program_id: id, deadline: "2026-12-12", read_at: null, programs: prog }], TODAY);
    assert.equal(displayBody(server), `저장한 ${label} 공고`, title);
    // 둘이 합쳐진 알림
    const merged = mergeInbox([device], [server], TODAY);
    assert.equal(merged.length, 1);
    assert.equal(displayBody(merged[0]), `신청한 ${label} 공고`, title);
    for (const it of [device, server, merged[0]]) assert.ok(!displayBody(it).includes(title), title);
  }
});

test("보관 기간: 서버 기록은 마감 30일 뒤까지, 알림함 표시(7일)보다 길다", async () => {
  const m = await import("../lib/deadline-alerts.ts");
  assert.equal(m.RETAIN_AFTER_DEADLINE_DAYS, 30);
  assert.equal(m.retentionCutoff("2026-12-31"), "2026-12-01");
  assert.equal(m.retentionCutoff("2027-01-10"), "2026-12-11");
  assert.ok(m.RETAIN_AFTER_DEADLINE_DAYS > m.KEEP_AFTER_DEADLINE_DAYS);
});

// 검사 #126 P1-2 재현: 「생겼어요」는 안 읽고 마감 전인 것만 셌는데 「열었어요」는 조건 없이 세서
// 마감 뒤 처음 본 알림이 분자에만 들어가 열람률이 부풀던 것.
test("P1(#126): 알림 열람률 — 생겼어요·열었어요가 같은 조건(안 읽음 + 마감 전)", () => {
  assert.equal(countsForAlertMetric({ read: false, deadline: "2026-12-12" }, TODAY), true);
  assert.equal(countsForAlertMetric({ read: false, deadline: TODAY }, TODAY), true, "마감 당일은 센다");
  assert.equal(countsForAlertMetric({ read: false, deadline: "2026-12-09" }, TODAY), false, "마감 지난 알림");
  assert.equal(countsForAlertMetric({ read: true, deadline: "2026-12-12" }, TODAY), false, "이미 읽은 알림");

  // 실제 알림함 목록에서: 마감 지난 알림은 생겼어요에 없으므로 열었어요에도 없어야 한다
  const items = [
    { read: false, deadline: "2026-12-11" },
    { read: false, deadline: "2026-12-05" },
    { read: true, deadline: "2026-12-12" },
  ];
  const shown = items.filter((i) => countsForAlertMetric(i, TODAY));
  const opened = items.filter((i) => countsForAlertMetric(i, TODAY)); // 전부 눌렀다고 해도
  assert.ok(opened.length <= shown.length, "열람이 생성보다 많을 수 없다");

  const inbox = readFileSync(new URL("../lib/alert-inbox.ts", import.meta.url), "utf8");
  assert.match(inbox, /if \(countsForAlertMetric\(item, today\)\) countOnceQuietly\("alert_shown"/);
  assert.match(inbox, /if \(countsForAlertMetric\(item, kstToday\(now\)\)\) countOnceQuietly\("alert_opened"/);
  assert.equal((inbox.match(/countOnceQuietly\("alert_opened"/g) || []).length, 1, "조건 없이 세는 길이 따로 없다");
});
