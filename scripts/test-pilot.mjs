// 시범 흐름 시험 — `node --test scripts/test-pilot.mjs`
//  선생님 요청·부모님 링크·AI 도우미 규칙·보고서 가리기·공공데이터 (lib/pilot, scripts/lib/public-programs.mjs)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import "./lib/ts-alias.mjs";
import { dedupe, fromBokjiro, fromGov24, httpsUrl, isForYouth, plainDraft, toDate, xmlRows } from "./lib/public-programs.mjs";

const rules = await import("@/lib/pilot/rules");
const parent = await import("@/lib/pilot/parent-link");
const report = await import("@/lib/pilot/report");
const demo = await import("@/lib/pilot/demo");
const ask = await import("@/lib/pilot/ask-rules");
const notice = await import("@/lib/pilot/notice-rules");
const letter = await import("@/lib/pilot/letter");
const tracker = await import("@/lib/tracker-local");
const { checkDraft } = await import("@/lib/alerts/notice");

const TODAY = "2026-12-16";
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const programs = demo.demoPrograms(TODAY);

// ── 화면 문구 ──
test("새 화면에 낙인 말·행정 말이 없고, 주민등록번호·파일 칸이 없다", () => {
  const dirs = ["app/notifications", "app/teacher", "app/help/parent/[token]", "app/report", "app/_components"];
  for (const dir of dirs)
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((x) => x.endsWith(".tsx"))) {
      const src = read(`${dir}/${f}`).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      assert.ok(!rules.hasStigma(src), `${dir}/${f}`);
      assert.ok(!/type=["']file["']/.test(src), `${dir}/${f} 파일 칸`);
      assert.ok(!/name=["'](rrn|jumin|resident)/i.test(src), `${dir}/${f} 주민등록번호 칸`);
    }
});

test("예시 공고는 [예시]로 시작하고 링크·전화가 없다", () => {
  for (const p of programs) {
    assert.match(p.title, /^\[예시\]/);
    assert.ok(demo.isDemoId(p.id) && !p.link && !p.phone);
    assert.ok(!rules.hasStigma(JSON.stringify(p)));
  }
});

// ── 부모님 링크 ──
test("부모님 링크에는 공고와 기한만 들어 있다", () => {
  const t = parent.makeParentToken("edu-01", TODAY);
  assert.deepEqual(parent.readParentToken(t, TODAY), { state: "ok", programId: "edu-01", until: "2026-12-30" });
  assert.equal(parent.readParentToken(t, "2026-12-30").state, "ok");
  assert.equal(parent.readParentToken(t, "2026-12-31").state, "ended");
  assert.equal(Buffer.from(t, "base64url").toString(), "2026-12-30|edu-01");
});
test("망가진 링크에도 깨지지 않는다", () => {
  for (const t of ["", "%%%", "abc", "x".repeat(500), Buffer.from("2026-12-30|../admin").toString("base64url"), Buffer.from("2026-99-99|a").toString("base64url")])
    assert.equal(parent.readParentToken(t, TODAY).state, "bad", t.slice(0, 20));
  assert.equal(parent.makeParentToken("한글 id", TODAY), null);
});

// ── 보고서 ──
test("5 미만은 가리고, 한 칸만 가려지면 옆 칸도 가린다", () => {
  assert.deepEqual(report.maskGroup([10, 3, 20]), [null, null, 20]);
  assert.deepEqual(report.maskGroup([2, 3, 20]), [null, null, 20]);
  assert.deepEqual(report.maskGroup([0, 7, 8]), [0, 7, 8]);
  assert.deepEqual(report.maskGroup([5, 5]), [5, 5]);
});
test("보고서 어디에도 1~4가 그대로 나오지 않는다", () => {
  const v = report.buildReport({
    programs: 12, alertShown: 20, alertOpened: 18, applied: 4,
    notYet: { docs: 3, parent: 0, time: 1, unsure: 9, other: 0 }, passed: 1, missed: 2,
  });
  assert.equal(v.openRate, "숫자가 적어 비공개"); // 안 연 사람이 2명
  assert.equal(v.applied, report.HIDDEN);
  for (const c of [...v.reasons, ...v.results]) assert.ok(c.value === null || c.value === 0 || c.value >= 5, c.label);
});
test("예시 수치는 예시 배지와 같이만 쓴다", () => {
  const src = read("app/report/page.tsx");
  assert.match(src, /demo && <DemoBadge>시연용 예시 수치<\/DemoBadge>/);
});

// ── 규칙·기록 ──
test("DB 함수가 세는 종류가 화면과 같다", () => {
  const sql = read("supabase/migrations/20261216_pilot_flow.sql");
  for (const k of rules.OUTCOME_KINDS) assert.equal(sql.split(`'${k}'`).length - 1, 2, k);
  for (const k of rules.TEACHER_ROLES) assert.ok(sql.includes(`'${k}'`), k);
  for (const k of rules.HELP_KINDS) assert.ok(sql.includes(`'${k}'`), k);
});
test("새 표는 모두 RLS를 켜고 서버만 쓴다", () => {
  const sql = read("supabase/migrations/20261216_pilot_flow.sql").replace(/--.*$/gm, "");
  const made = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  const listed = /foreach t in array array\[([^\]]+)\]/.exec(sql)[1];
  assert.ok(made.length > 0);
  for (const t of made) assert.ok(listed.includes(`'${t}'`), t);
  assert.ok(!/grant[^;]+to (anon|authenticated)/.test(sql));
});
test("진행판: 이유·도움 기록이 저장했다 읽어도 그대로다", () => {
  const now = "2026-12-16T00:00:00.000Z";
  for (const r of rules.NOT_YET_REASONS) {
    const t = tracker.setNotYet({}, "p", r, now);
    assert.equal(tracker.parseTracker(JSON.stringify(t)).p.notYet, r);
  }
  let t = tracker.markHelp({}, "p", "parent", now);
  assert.equal(tracker.flowStep("prep", t.p), 1);
  t = tracker.addDocs(tracker.setNotYet(t, "p", null, now), "p", ["a", "a"], now);
  assert.deepEqual(t.p.docs, ["a"]);
  assert.equal(tracker.flowStep("sent", t.p), 2);
  assert.equal(tracker.flowStep("missed", t.p), 3);
  assert.deepEqual(tracker.parseTracker('{"p":{"docs":[],"help":{"parent":"이상한 값"},"notYet":"x"}}').p.help, undefined);
});
test("이름표에 전화번호를 넣을 수 없다", () => {
  assert.equal(rules.cleanNameTag("3반 초록이"), "3반 초록이");
  assert.equal(rules.cleanNameTag("01012345678"), null);
  assert.equal(rules.cleanNameTag(" "), null);
});
test("선생님 자리마다 시연 요청이 다르다", () => {
  const ids = rules.TEACHER_ROLES.flatMap((r) => demo.demoRequests(r, TODAY).map((x) => x.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(Object.values(demo.DEMO_TEACHER_NO)).size, rules.TEACHER_ROLES.length);
});

// ── AI 도우미 규칙판 ──
test("답에 붙는 공고는 항상 등록된 공고다", () => {
  for (const q of ["고등학생이 신청할 수 있는 거 있어요?", "마감이 제일 가까운 게 뭐예요?", "서류는 뭐가 필요해요?", "진로가 고민이에요", "아무 말"]) {
    const a = ask.ruleAnswer(q, programs, TODAY);
    assert.ok(a.text.length > 5, q);
    for (const id of a.programIds) assert.ok(programs.some((p) => p.id === id), q);
    assert.ok(!rules.isUnsafeAnswer(a.text), `${q} → ${a.text}`);
  }
});
test("없는 공고는 없다고 한다", () => {
  const a = ask.ruleAnswer("지낼 곳이 필요해요 쉼터 있어요?", programs, TODAY);
  assert.deepEqual(a.programIds, []);
  assert.match(a.text, /없어요/);
});
test("위기 말에는 1388이 먼저다", () => {
  const a = ask.ruleAnswer("요즘 죽고 싶어요", programs, TODAY);
  assert.equal(a.crisis, true);
  assert.match(a.text, /1388/);
});
test("한 공고를 물으면 그 공고 글로만 답한다", () => {
  const a = ask.ruleAnswer("교재비 지원 서류 뭐 필요해요?", programs, TODAY);
  assert.deepEqual(a.programIds, ["demo-textbook"]);
  assert.match(a.text, /재학증명서/);
});
test("AI가 지어낸 숫자·링크는 걸러진다", () => {
  assert.equal(ask.groundedIn("50만원을 줘요", "금액은 공고에서 확인", "돈 줘요?"), false);
  assert.equal(ask.groundedIn("500,000원을 줘요", "500000원", ""), true);
  assert.equal(ask.groundedIn("https://a.com 에서 봐요", "", ""), false);
  assert.equal(rules.isUnsafeAnswer("신청 대상이에요"), true);
});

// ── 안내문·추천서 ──
test("예시 안내문 → 초안이 게시 검사를 통과할 만큼 채워진다", () => {
  const { draft } = notice.ruleDraft(demo.demoNoticeText(TODAY));
  assert.equal(draft.deadline, "2026-12-30");
  assert.equal(draft.org, "예시 진로체험센터");
  assert.ok(draft.grades.includes("m3") && draft.grades.includes("h1") && !draft.grades.includes("m1"));
  assert.ok(!/합니다|바랍니다/.test(draft.description + draft.applyMethod), draft.applyMethod);
  assert.deepEqual(checkDraft(draft, TODAY), []);
});
test("내부 공문·명단·주민등록번호는 막고, 공개 안내문은 통과한다", () => {
  assert.equal(notice.notAllowedSource(demo.demoNoticeText(TODAY)), null);
  assert.equal(notice.notAllowedSource("문의 010-1234-5678"), null);
  assert.ok(notice.notAllowedSource("홍길동 080101-3123456"));
  assert.ok(notice.notAllowedSource("대외비\n모집 안내"));
  assert.ok(notice.notAllowedSource("수신 각급학교장\n(경유)\n제목 협조 요청"));
  assert.ok(notice.notAllowedSource("가 010-1111-1111\n나 010-2222-2222\n다 010-3333-3333"));
});
test("추천서 초안: 이름은 빈칸, 개인정보·형편 말은 거절", () => {
  const ok = letter.cleanLetterInput({ strengths: ["성실해요"], scene: "발표를 맡았습니다.", programTitle: "예시" });
  const text = letter.letterTemplate(ok.ok);
  assert.ok(text.includes("[학생 이름]") && text.includes("발표를 맡았습니다."));
  assert.ok(letter.cleanLetterInput({ strengths: ["성실해요"], scene: "010-1234-5678" }).error);
  assert.ok(letter.cleanLetterInput({ strengths: ["성실해요"], scene: "저소득 가정 학생" }).error);
  assert.ok(letter.cleanLetterInput({ strengths: ["없는 장점"] }).error);
});

// ── 공공데이터 ──
test("공공데이터 세 곳을 같은 모양으로 맞추고 겹친 것을 뺀다", () => {
  const a = fromGov24({ 서비스ID: "A1", 서비스명: "2026년 청소년 교통비 지원", 소관기관명: "예시시", 상세조회URL: "http://www.gov.kr/x", 신청기한: "2026.01.02 ~ 2026.12.31", 지원대상: "차상위 청소년", 신청방법: "방문하여 신청하시기 바랍니다" });
  assert.equal(a.url, "https://www.gov.kr/x");
  assert.equal(a.period_end, "2026-12-31");
  const [x] = xmlRows("<wantedList><servList><servId>W1</servId><servNm><![CDATA[청소년 교통비 지원]]></servNm><jurMnofNm>예시부</jurMnofNm></servList></wantedList>", "servList");
  const b = fromBokjiro(x);
  assert.equal(b.org, "예시부");
  assert.equal(dedupe([a, b]).length, 1);
  assert.equal(dedupe([a], ["청소년 교통비 지원"]).length, 0);
  assert.ok(isForYouth(a) && !isForYouth(fromGov24({ 서비스ID: "B", 서비스명: "농업인 자녀 청소년 지원" })));
  const d = plainDraft(a, notice.toPlain);
  assert.deepEqual(d.must_rewrite, ["차상위"]);
  assert.match(d.apply_method, /신청하면 돼요/);
});
test("날짜·주소는 짐작하지 않는다", () => {
  assert.equal(toDate("상시신청"), null);
  assert.equal(toDate("2026-13-40"), null);
  assert.equal(toDate("20261231"), "2026-12-31");
  assert.equal(httpsUrl("javascript:alert(1)", "https://www.gov.kr/"), "https://www.gov.kr/");
});
