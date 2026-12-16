/**
 * 시연판(/demo) 시험 — 화면 없이 상태·내용·격리를 본다.
 *   node --import ./scripts/lib/ts-alias.mjs --test scripts/test-demo.mjs
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { hasCrisisSignal } from "@/lib/crisis";
import { findPii, hasStigma } from "@/lib/demo/guard";
import { DEMO_BRANCH, demoRoute, isDemoOnly } from "@/lib/demo/mode";
import * as program from "@/lib/demo/program";
import * as st from "@/lib/demo/state";
import { ecertView } from "@/lib/ecert-sources";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TODAY = "2026-12-16";
const fresh = () => st.freshState("abcd1234", TODAY);
const run = (s, ...actions) => actions.reduce(st.reduce, s);
const scene = (id) => st.sceneState(id, "abcd1234", TODAY);
const read = (p) => readFileSync(join(ROOT, p), "utf8");
function files(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
}
const DEMO_FILES = [...files("app/demo"), ...files("lib/demo")];

/* ── 상태 ── */

test("처음부터 선정까지: 서류 수와 선생님 목록이 순서대로 바뀐다", () => {
  let s = fresh();
  assert.equal(st.teacherInbox(s).length, 0);
  s = run(s, { type: "openAlert" }, { type: "startApplication" }, { type: "toggleStudentDoc", key: "applyForm" });
  assert.equal(st.readyDocs(s).length, 1);
  s = run(s, { type: "setPlan", plan: program.PLAN_EXAMPLE }, { type: "toggleStudentDoc", key: "careerPlan" });
  assert.equal(st.readyDocs(s).length, 2);
  assert.equal(st.teacherInbox(s).length, 0, "요청 전에는 0건");
  s = run(s, { type: "askTeacher" }, { type: "askParent" });
  assert.equal(st.teacherInbox(s).length, 1);
  s = run(s, { type: "draftLetter" }, { type: "setLetter", text: `${s.letter}고친 추천서` }, { type: "setSchoolCheck", on: true });
  assert.equal(st.readyDocs(s).length, 2, "완료를 누르기 전에는 안 센다");
  s = run(s, { type: "teacherDone" });
  assert.equal(st.readyDocs(s).length, 4);
  assert.equal(st.teacherInbox(s)[0].letter, "고친 추천서");
  s = run(s, { type: "toggleParentDoc", key: "family" }, { type: "toggleParentDoc", key: "health" }, { type: "parentDone" });
  assert.equal(st.readyDocs(s).length, 6);
  s = run(s, { type: "submit" }, { type: "setResult", result: "selected" });
  assert.equal(s.result, "selected");
});

test("부모님이 먼저 끝내도 된다", () => {
  const s = run(scene("requested"), ...st.PARENT_KEYS.map((key) => ({ type: "toggleParentDoc", key })), { type: "parentDone" });
  assert.equal(st.readyDocs(s).length, 4);
  assert.equal(st.nextStep(s).role, "teacher");
});

test("조건이 안 맞는 행동은 아무것도 바꾸지 않는다", () => {
  const start = run(fresh(), { type: "startApplication" });
  const asked = scene("requested");
  const blocked = [
    [fresh(), { type: "askTeacher" }, "신청 전 선생님 요청"],
    [fresh(), { type: "askParent" }, "신청 전 부모님 요청"],
    [fresh(), { type: "toggleStudentDoc", key: "applyForm" }, "신청 전 서류 표시"],
    [start, { type: "askTeacher" }, "계획서 없이 선생님 요청"],
    [start, { type: "toggleStudentDoc", key: "careerPlan" }, "빈 계획서 완료"],
    [start, { type: "toggleStudentDoc", key: "family" }, "학생이 부모님 서류 표시"],
    [start, { type: "draftLetter" }, "요청 전 초안"],
    [start, { type: "toggleParentDoc", key: "family" }, "요청 전 부모님 체크"],
    [start, { type: "parentDone", confirmedByLink: true }, "요청 전 부모님 링크"],
    [asked, { type: "toggleParentDoc", key: "recommendation" }, "부모님이 선생님 서류 표시"],
    [asked, { type: "toggleStudentDoc", key: "careerPlan" }, "선생님께 간 계획서 되돌리기"],
    [asked, { type: "teacherDone" }, "초안 없이 선생님 완료"],
    [asked, { type: "parentDone" }, "체크 없이 부모님 완료"],
    [asked, { type: "setResult", result: "selected" }, "신청 전 결과"],
  ];
  for (const [s, a, name] of blocked) assert.equal(st.reduce(s, a), s, name);
  const noCheck = run(asked, { type: "draftLetter" });
  assert.equal(st.reduce(noCheck, { type: "teacherDone" }), noCheck, "확인서 없이 선생님 완료");
});

test("5/6에서는 신청 완료가 안 되고 6/6에서만 된다", () => {
  const ready = scene("ready");
  assert.equal(st.readyDocs(ready).length, 6);
  const five = run(ready, { type: "toggleStudentDoc", key: "applyForm" });
  assert.equal(st.readyDocs(five).length, 5);
  assert.equal(run(five, { type: "submit" }).submitted, false);
  assert.equal(run(ready, { type: "submit" }).submitted, true);
});

test("신청을 마친 뒤에는 서류와 요청이 바뀌지 않는다", () => {
  const s = scene("submitted");
  for (const a of [{ type: "toggleStudentDoc", key: "applyForm" }, { type: "setLetter", text: "x" }, { type: "toggleParentDoc", key: "family" }, { type: "submit" }]) assert.equal(st.reduce(s, a), s);
});

test("개인정보가 든 추천서·계획서는 완료할 수 없다", () => {
  const letter = run(scene("requested"), { type: "setLetter", text: "문의 010-1234-5678" }, { type: "setSchoolCheck", on: true });
  assert.equal(run(letter, { type: "teacherDone" }).teacher, "requested");
  assert.match(st.planProblem(["가", "나", "900101-1234567"]), /주민등록번호/);
  assert.equal(st.planProblem(program.PLAN_EXAMPLE), null);
});

test("교육급여 선택: 기본은 꺼짐, 선생님 목록·할 일·보고서에 흔적이 없다", () => {
  assert.equal(fresh().eduBenefit, false);
  const off = scene("requested");
  const on = run(off, { type: "setEduBenefit", on: true });
  assert.equal(on.eduBenefit, true);
  for (const f of [st.teacherInbox, st.nextStep, st.stageLabel, st.reportNumbers, st.demoDelta]) assert.deepEqual(f(on), f(off));
  const users = DEMO_FILES.filter((p) => /eduBenefit/i.test(read(p)));
  assert.deepEqual(users.sort(), ["app/demo/student/StudentHome.tsx", "lib/demo/state.ts"]);
  const home = read("app/demo/student/StudentHome.tsx");
  const lock = home.slice(home.indexOf('data-testid="lockscreen"'), home.indexOf("</div>", home.indexOf('data-testid="lockscreen"')));
  assert.doesNotMatch(lock, /교육급여|eduBenefit|PROGRAM/);
});

test("발표 장면 바로 가기가 이름 그대로의 상태를 만든다", () => {
  const got = Object.fromEntries(st.SCENES.map((x) => [x.id, st.stageLabel(scene(x.id))]));
  assert.deepEqual(got, {
    start: "새 안내 도착",
    requested: "서류 2/6 · 선생님·부모님 기다림",
    ready: "서류 6/6 · 신청할 차례",
    submitted: "신청 완료 · 결과 기다림",
    selected: "선정됐어요",
    missed: "이번엔 안 됐어요",
  });
  for (const x of st.SCENES) assert.deepEqual(st.parseState(JSON.stringify(scene(x.id)), TODAY), scene(x.id), x.id);
});

test("깨졌거나 말이 안 되는 저장값은 버린다", () => {
  const bad = [null, "", "{", "null", "[]", '"글자"', JSON.stringify({ ...fresh(), v: 2 }), JSON.stringify({ ...fresh(), session: "<script>" }), JSON.stringify({ ...fresh(), plan: [1, 2, 3] }), JSON.stringify({ ...fresh(), submitted: true }), JSON.stringify({ ...fresh(), result: "selected" }), JSON.stringify({ ...fresh(), teacher: "done" })];
  for (const raw of bad) assert.equal(st.parseState(raw, TODAY), null, String(raw));
  const extra = st.parseState(JSON.stringify({ ...scene("requested"), studentDocs: ["applyForm", "applyForm", "careerPlan", "없는것"] }), TODAY);
  assert.deepEqual(extra.studentDocs, ["applyForm", "careerPlan"]);
  assert.equal(st.parseState(JSON.stringify(fresh()), "2027-01-02").today, "2027-01-02", "며칠 뒤에 열면 오늘로 맞춘다");
});

test("앞 단계를 건너뛴 저장값은 버린다 — 장면 하나하나에서 값 하나만 어긋나게 해 본다", () => {
  const broken = [
    ["requested", { alertOpened: false }, "안내를 안 열었는데 신청 시작"],
    ["requested", { studentDocs: ["applyForm"] }, "계획서 없이 선생님 요청"],
    ["requested", { plan: ["", "", ""] }, "빈 계획서가 완료"],
    ["requested", { teacher: "done" }, "추천서 없이 선생님 완료"],
    ["requested", { teacher: "none", letter: "추천서" }, "요청 전 추천서"],
    ["requested", { parent: "done" }, "체크 없이 부모님 완료"],
    ["requested", { parent: "none", parentDocs: ["family"] }, "요청 전 부모님 체크"],
    ["ready", { schoolCheck: false }, "확인서 없이 선생님 완료"],
    ["ready", { letter: " " }, "빈 추천서로 선생님 완료"],
    ["ready", { letter: "문의 010-1234-5678" }, "개인정보가 든 추천서로 완료"],
    ["ready", { parentDocs: ["family"] }, "서류 하나로 부모님 완료"],
    ["ready", { result: "selected" }, "신청 전 결과"],
    ["submitted", { studentDocs: ["careerPlan"] }, "5/6으로 신청 완료"],
    ["selected", { submitted: false }, "신청이 풀렸는데 결과"],
  ];
  for (const [id, change, name] of broken) assert.equal(st.parseState(JSON.stringify({ ...scene(id), ...change }), TODAY), null, name);
});

test("실제 행동으로 만들 수 있는 상태는 모두 다시 읽힌다", () => {
  const keys = program.DOCS.map((d) => d.key);
  const actions = [
    { type: "openAlert" }, { type: "startApplication" }, { type: "setPlan", plan: program.PLAN_EXAMPLE }, { type: "setPlan", plan: ["가", "", ""] },
    { type: "askTeacher" }, { type: "askParent" }, { type: "draftLetter" }, { type: "setLetter", text: "" }, { type: "setSchoolCheck", on: true }, { type: "setSchoolCheck", on: false },
    { type: "teacherDone" }, { type: "parentDone" }, { type: "parentDone", confirmedByLink: true }, { type: "submit" }, { type: "setResult", result: "missed" }, { type: "setEduBenefit", on: true },
    ...keys.flatMap((key) => [{ type: "toggleStudentDoc", key }, { type: "toggleParentDoc", key }]),
  ];
  const seen = new Set();
  const queue = [fresh()];
  while (queue.length) {
    const s = queue.pop();
    const raw = JSON.stringify({ ...s, studentDocs: [...s.studentDocs].sort(), parentDocs: [...s.parentDocs].sort() });
    if (seen.has(raw)) continue;
    seen.add(raw);
    const back = st.parseState(JSON.stringify(s), TODAY);
    assert.ok(back, `버려진 정상 상태: ${raw}`);
    assert.equal(st.stageLabel(back), st.stageLabel(s));
    for (const a of actions) queue.push(st.reduce(s, a));
  }
  assert.ok(seen.size > 100);
});

/* ── 보고서 ── */

test("보고서 숫자: 한 번씩만 오르고 합이 맞으며 초기화하면 처음 값이다", () => {
  const base = st.reportNumbers(fresh());
  assert.deepEqual(base, { shown: 240, opened: 149, started: 63, asked: 48, ready: 44, submitted: 41, selected: 12, missed: 8, waiting: 21 });
  const twice = run(fresh(), { type: "openAlert" }, { type: "openAlert" }, { type: "startApplication" }, { type: "startApplication" });
  assert.equal(st.reportNumbers(twice).opened, 150);
  assert.equal(st.reportNumbers(twice).started, 64);
  assert.equal(st.reportNumbers(scene("requested")).asked, 49, "두 사람에게 요청해도 한 번");
  assert.equal(st.reportNumbers(scene("submitted")).waiting, 22);
  const sel = st.reportNumbers(scene("selected"));
  assert.deepEqual([sel.submitted, sel.selected, sel.missed, sel.waiting], [42, 13, 8, 21]);
  const changed = st.reportNumbers(run(scene("selected"), { type: "setResult", result: "missed" }));
  assert.deepEqual([changed.selected, changed.missed, changed.waiting], [12, 9, 21]);
  for (const x of st.SCENES) {
    const r = st.reportNumbers(scene(x.id));
    assert.equal(r.selected + r.missed + r.waiting, r.submitted);
    assert.ok(r.shown >= r.opened && r.opened >= r.started && r.started >= r.asked && r.asked >= r.ready && r.ready >= r.submitted);
  }
});

test("5건 미만은 가리고, 하나만 가려지면 다음 칸도 가린다", () => {
  assert.deepEqual(st.maskGroup([9, 6, 5, 2]), [9, 6, null, null]);
  assert.deepEqual(st.maskGroup([9, 3, 2]), [9, null, null]);
  assert.deepEqual(st.maskGroup([12, 8, 21, 0]), [12, 8, 21, 0]);
});

/* ── 내용 ── */

const strings = (x) => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);
const CONTENT = [...strings({ ...program }), ...program.originalNotice(TODAY), program.letterDraft(program.PLAN_EXAMPLE)];

test("시연판 글에 절대규칙 1의 말과 개인정보가 없다", () => {
  assert.ok(CONTENT.length > 100);
  for (const line of CONTENT) {
    assert.equal(hasStigma(line), false, line);
    assert.equal(findPii(line), null, line);
  }
  // 화면 파일에 직접 적힌 글까지. guard.ts는 막을 말의 목록이라 뺀다
  for (const p of DEMO_FILES.filter((f) => f !== "lib/demo/guard.ts")) {
    const body = read(p);
    assert.equal(hasStigma(body), false, p);
    assert.equal(findPii(body), null, p);
    assert.doesNotMatch(body, /\p{Extended_Pictographic}/u, `${p}: 그림 글자`);
    assert.doesNotMatch(body, /gradient|backdrop-|blur-|drop-shadow/, `${p}: 금지한 꾸밈`);
  }
  assert.ok(hasStigma("기준 중위소득 50%") && hasStigma("차상위계층") && findPii("900101-1234567"), "검사 자체가 살아 있다");
});

test("서류는 6개, 앱 버튼은 확인된 것만", () => {
  assert.deepEqual([st.STUDENT_KEYS.length, st.TEACHER_KEYS.length, st.PARENT_KEYS.length], [2, 2, 2]);
  const apps = Object.fromEntries(program.DOCS.filter((d) => d.cert).map((d) => [d.key, [...ecertView(d.cert).apps].sort()]));
  assert.deepEqual(apps, { family: ["kakao", "naver"], health: ["kakao", "naver", "toss"] });
  assert.doesNotMatch(JSON.stringify(program.DOCS), /토스|카카오|네이버/, "앱 이름을 내용 파일에 직접 적지 않는다");
});

test("날짜는 시연하는 날 기준으로 계산한다", () => {
  const d = program.programDates(TODAY);
  assert.deepEqual([d.open, d.deadline, d.announce], ["2026-12-09", "2026-12-23", "2027-01-08"]);
  assert.equal(program.koDate(d.deadline), "12월 23일(수)");
});

test("도우미: 준비된 질문 8개, 모르는 것은 지어내지 않고, 위기 말은 따로 잡는다", () => {
  assert.equal(program.QAS.length, 8);
  for (const x of program.QAS) assert.equal(program.findAnswer(x.q), x);
  const ask = (q) => program.findAnswer(q)?.q ?? null;
  assert.equal(ask("학원비로 써도 돼요?"), "50만원은 어디에 써요?");
  assert.equal(ask("선생님한테 추천서 어떻게 부탁하지"), "선생님께 뭐라고 부탁해요?");
  assert.equal(ask("등본 사진 올려야 하나요"), "서류 사진을 올려야 해요?");
  assert.equal(ask("친구가 알게 될까 봐 걱정돼요"), "친구들이 알게 되나요?");
  assert.equal(ask("내일 날씨 어때?"), null);
  assert.ok(hasCrisisSignal("너무 힘들어서 사라지고 싶어요"));
  const chat = read("app/demo/student/program/DemoChat.tsx");
  assert.ok(chat.indexOf("hasCrisisSignal(q)") < chat.indexOf("findAnswer(q)"), "위기 검사가 먼저");
});

/* ── 격리 ── */

test("시연판은 DB·서버 기능을 불러오지 않는다 (건너서 불러오는 것까지)", () => {
  const seen = new Set();
  const visit = (p) => {
    if (seen.has(p)) return;
    seen.add(p);
    assert.doesNotMatch(p, /supabase|queries|^app\/api\/|^app\/admin|^lib\/pilot/, p);
    const src = read(p);
    assert.doesNotMatch(src, /\bfetch\(|XMLHttpRequest|sendBeacon|document\.cookie|WebSocket|"use server"/, `${p}: 밖으로 보내는 코드`);
    for (const [, spec] of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)) {
      if (!spec.startsWith("@/") && !spec.startsWith(".")) {
        assert.match(spec, /^(react|next)(\/|$)/, `${p} → ${spec}`);
        continue;
      }
      const base = spec.startsWith("@/") ? spec.slice(2) : relative(ROOT, join(ROOT, dirname(p), spec)).replaceAll("\\", "/");
      const hit = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((x) => /\.\w+$/.test(x) && existsSync(join(ROOT, x)));
      assert.ok(hit, `${p} → ${spec} 파일을 못 찾음`);
      visit(hit);
    }
  };
  DEMO_FILES.forEach(visit);
  assert.ok(seen.has("lib/ecert-sources.ts"));
});

test("부모님 화면에 글 입력 칸과 파일 칸이 없다", () => {
  assert.doesNotMatch(read("app/demo/parent/ParentView.tsx"), /<input|<textarea|<form/);
  for (const p of DEMO_FILES) assert.doesNotMatch(read(p), /type="(file|password|tel|email)"/, p);
});

test("시연 전용 스위치: 이 브랜치 미리보기와 설정값에서만 켜진다", () => {
  assert.equal(isDemoOnly({ VERCEL_GIT_COMMIT_REF: DEMO_BRANCH }), true);
  assert.equal(isDemoOnly({ SEEDON_DEMO_ONLY: "1" }), true);
  for (const env of [{}, { VERCEL_GIT_COMMIT_REF: "main" }, { SEEDON_DEMO_ONLY: "0" }]) assert.equal(isDemoOnly(env), false);
});

test("시연 전용일 때: /demo만 열리고 나머지는 이동하거나 막힌다", () => {
  for (const p of ["/demo", "/demo/parent", "/_next/static/a.js", "/brand/favicon.png", "/icons/a.png", "/sw.js", "/manifest.webmanifest", "/offline", "/favicon.ico"]) assert.equal(demoRoute(p), "pass", p);
  for (const p of ["/api", "/api/recommend", "/sitemap.xml"]) assert.equal(demoRoute(p), "block", p);
  for (const p of ["/", "/programs", "/programs/career-01", "/search", "/login", "/me", "/admin", "/admin/login", "/demonstration", "/새화면"]) assert.equal(demoRoute(p), "redirect", p);
});

test("미들웨어: 실제 응답이 307·404·통과이고, 평소에는 관리자 검사만 한다", async () => {
  // Next 밖에서는 확장자가 있어야 찾는다
  registerHooks({ resolve: (spec, ctx, next) => next(spec === "next/server" ? "next/server.js" : spec, ctx) });
  const { NextRequest } = await import("next/server.js");
  const { middleware } = await import("../middleware.ts");
  const hit = (path) => middleware(new NextRequest(`https://demo.test${path}`));
  const saved = { a: process.env.SEEDON_DEMO_ONLY, b: process.env.VERCEL_GIT_COMMIT_REF };
  try {
    delete process.env.VERCEL_GIT_COMMIT_REF;
    process.env.SEEDON_DEMO_ONLY = "1";
    for (const p of ["/", "/programs?x=1", "/login", "/admin"]) {
      const r = await hit(p);
      assert.equal(r.status, 307, p);
      assert.equal(r.headers.get("location"), "https://demo.test/demo", p);
    }
    assert.equal((await hit("/api/recommend")).status, 404);
    assert.equal((await hit("/demo/report")).headers.get("x-middleware-next"), "1");

    delete process.env.SEEDON_DEMO_ONLY;
    for (const p of ["/", "/programs", "/api/recommend", "/demo", "/admin/login", "/administrator"]) assert.equal((await hit(p)).headers.get("x-middleware-next"), "1", p);
    for (const p of ["/admin", "/admin/programs"]) assert.equal((await hit(p)).headers.get("location"), "https://demo.test/admin/login", p);
  } finally {
    for (const [k, v] of [["SEEDON_DEMO_ONLY", saved.a], ["VERCEL_GIT_COMMIT_REF", saved.b]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

/* ── DB 정리 키트 (실행하지 않고 글만 본다) ── */

test("DB 키트는 자동 실행 폴더 밖에 있고, 조건 없는 삭제·수정이 없다", () => {
  const dir = "supabase/manual/20261216_demo_reset";
  const names = readdirSync(join(ROOT, dir)).sort();
  assert.deepEqual(names, ["00_check.sql", "10_backup.sql", "20_hide.sql", "30_delete.sql", "40_seed_demo.sql", "90_rollback.sql", "README.md"]);
  assert.ok(!readdirSync(join(ROOT, "supabase/migrations")).some((n) => n.includes("demo_reset")));
  const sql = (n) => read(`${dir}/${n}`).replace(/--.*$/gm, "");
  assert.doesNotMatch(sql("00_check.sql"), /\b(insert|update|delete|create|drop|alter|truncate)\b/i);
  assert.match(sql("20_hide.sql"), /where p\.id = b\.id and p\.status = 'published'/);
  assert.match(sql("30_delete.sql"), /where p\.id = b\.id and p\.status = 'rejected'/);
  assert.match(sql("40_seed_demo.sql"), /'pending'/);
  assert.match(sql("00_check.sql"), /array_length\(conkey, 1\) > 1 as is_composite/);
  for (const n of ["10_backup.sql", "30_delete.sql", "90_rollback.sql"]) {
    const body = sql(n);
    const guard = body.search(/array_length\(c\.conkey, 1\) > 1[\s\S]{0,40}raise exception/);
    assert.ok(guard > 0 && guard < body.search(/conkey\[1\]/), `${n}: 복합 외래키면 먼저 멈춘다`);
  }
  for (const n of names.filter((x) => x.endsWith(".sql"))) assert.doesNotMatch(sql(n), /\b(truncate|drop)\b/i, n);
});
