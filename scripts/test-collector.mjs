// 공고 자동 수집 — 목록 읽기·거르기·robots.txt 시험
//   node --test scripts/test-collector.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import "./lib/ts-alias.mjs";
const { parseShsf, parseGwysc, isRelevant, isStillOpen, robotsAllows, toIsoDate, normalizeItem, isAllowedUrl, productToken, LIMITS, SOURCES } = await import("@/lib/collector/sources");
const { collectFrom, collectAll } = await import("@/lib/collector/collect");
const { autoProgramId, PLACEHOLDER_DESC, isPlaceholderCard, guessCategory, publishProblems, BLOCKED_WORDS_MESSAGE, EDIT_PUBLISH_FROM, runDraftFlow } = await import("@/lib/collector/draft");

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
  // 날짜가 하나도 없으면 넣지 않는다(아래 시험)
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
  // 200인데 HTML이면 규칙을 모르는 것 → 막힌 것으로 본다(404는 부르는 쪽이 null로 넘긴다)
  assert.equal(robotsAllows("<!doctype html><html>404</html>", "/x"), false);
  assert.equal(robotsAllows("\n<HTML><body>점검 중</body></HTML>", "/x"), false);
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

test("날짜가 하나도 없는 공고는 넣지 않는다", () => {
  assert.equal(isStillOpen({ periodEnd: null, postedOn: null }, "2026-12-10"), false);
  assert.equal(isStillOpen({ periodEnd: null }, "2026-12-10"), false);
});

test("robots.txt: 우리 이름은 버전까지 적혀 있어도 맞는다(제품 이름만 비교)", () => {
  assert.equal(productToken("SeedOnCollector/1.0 (+https://seedon.vercel.app)"), "seedoncollector");
  const versioned = "User-agent: SeedOnCollector/1.0\nDisallow: /\n\nUser-agent: *\nAllow: /\n";
  assert.equal(robotsAllows(versioned, "/business/list"), false);
  assert.equal(robotsAllows("User-agent: seedoncollector\nDisallow: /\n", "/x"), false);
  // 이름 일부만 같은 다른 수집기 칸은 우리 칸이 아니다
  const other = "User-agent: Seed\nDisallow: /\n\nUser-agent: SeedOnCollectorPro\nDisallow: /\n\nUser-agent: *\nAllow: /\n";
  assert.equal(robotsAllows(other, "/x"), true);
});

test("제목 300자 넘으면 잘라 넣고, 출처 밖·http 링크는 버린다", () => {
  const base = { source: "shsf", externalId: "65", title: "가".repeat(400), org: "신한장학재단", url: "https://www.shsf.or.kr/business/view/65", postedOn: null, periodStart: null, periodEnd: "2027-01-07" };
  const n = normalizeItem(base, "www.shsf.or.kr");
  assert.equal(n.title.length, LIMITS.title);
  assert.ok(n.title.endsWith("…"));
  assert.equal(normalizeItem({ ...base, url: "http://www.shsf.or.kr/business/view/65" }, "www.shsf.or.kr"), null);
  assert.equal(normalizeItem({ ...base, url: "https://evil.example/business/view/65" }, "www.shsf.or.kr"), null);
  assert.equal(normalizeItem({ ...base, title: "   " }, "www.shsf.or.kr"), null);
  assert.equal(isAllowedUrl("https://user:pw@www.shsf.or.kr/", "www.shsf.or.kr"), false);
});

/* ── 네트워크 흉내: 실제로 밖에 나가지 않는다 ─────────────────────── */
const shsf = SOURCES.find((s) => s.key === "shsf");
const LIST_HTML = SHSF;
function fakeNet(routes, { budgetMs = 25000, fetchCostMs = 0 } = {}) {
  const calls = [];
  const sleeps = [];
  let clock = 0;
  return {
    calls,
    sleeps,
    deps: {
      minGapMs: 2000,
      timeoutMs: 1000,
      budgetMs,
      now: () => clock,
      sleep: async (ms) => { sleeps.push(ms); clock += ms; },
      fetch: async (url, init) => {
        calls.push({ url, redirect: init.redirect, ua: init.headers["user-agent"] });
        clock += fetchCostMs;
        const r = routes[url];
        if (!r) return new Response("not found", { status: 404 });
        if (r.throw) throw new Error("network");
        return new Response(r.body ?? "", { status: r.status ?? 200, headers: r.headers ?? {} });
      },
    },
  };
}
const ROBOTS = "https://www.shsf.or.kr/robots.txt";
const LIST = "https://www.shsf.or.kr/business/list";

test("수집: robots 먼저, 요청 사이 2초 쉬고, 리다이렉트는 직접 따라간다", async () => {
  const net = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { body: LIST_HTML } });
  const { items } = await collectFrom(shsf, "2026-12-10", net.deps);
  assert.deepEqual(net.calls.map((c) => c.url), [ROBOTS, LIST]);
  assert.ok(net.calls.every((c) => c.redirect === "manual" && c.ua.startsWith("SeedOnCollector/")));
  assert.deepEqual(net.sleeps, [2000]);
  assert.equal(items.length, 1); // 소방관-대학생 줄은 걸러진다
});

test("수집: 다른 도메인·http로 보내는 리다이렉트는 따라가지 않는다", async () => {
  for (const loc of ["https://evil.example/list", "http://www.shsf.or.kr/business/list2"]) {
    const net = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { status: 302, headers: { location: loc } } });
    const r = await collectFrom(shsf, "2026-12-10", net.deps);
    assert.equal(r.items.length, 0, loc);
    assert.match(r.note, /출처 밖|https/);
    assert.equal(net.calls.length, 2, "리다이렉트 대상에는 요청을 보내지 않는다");
  }
});

test("수집: 같은 도메인 리다이렉트도 robots.txt가 막으면 멈춘다", async () => {
  const net = fakeNet({
    [ROBOTS]: { body: "User-agent: *\nDisallow: /private/\n" },
    [LIST]: { status: 301, headers: { location: "/private/list" } },
  });
  const r = await collectFrom(shsf, "2026-12-10", net.deps);
  assert.equal(r.items.length, 0);
  assert.match(r.note, /robots/);
  assert.equal(net.calls.length, 2);
});

test("수집: 같은 도메인·허용된 리다이렉트는 따라가고, 너무 많으면 멈춘다", async () => {
  const ok = fakeNet({
    [ROBOTS]: { status: 404 },
    [LIST]: { status: 302, headers: { location: "/business/list?page=1" } },
    ["https://www.shsf.or.kr/business/list?page=1"]: { body: LIST_HTML },
  });
  assert.equal((await collectFrom(shsf, "2026-12-10", ok.deps)).items.length, 1);
  assert.deepEqual(ok.sleeps, [2000, 2000]);

  const loop = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { status: 302, headers: { location: "/business/list" } } });
  const r = await collectFrom(shsf, "2026-12-10", loop.deps);
  assert.match(r.note, /리다이렉트가 너무 많아/);
});

test("수집: robots.txt가 HTML·오류·연결 실패면 목록을 받지 않는다", async () => {
  for (const robots of [{ body: "<!DOCTYPE html><html>점검</html>" }, { status: 500 }, { throw: true }]) {
    const net = fakeNet({ [ROBOTS]: robots, [LIST]: { body: LIST_HTML } });
    const r = await collectFrom(shsf, "2026-12-10", net.deps);
    assert.equal(r.items.length, 0);
    assert.ok(!net.calls.some((c) => c.url === LIST), JSON.stringify(robots));
  }
});

test("수집: 출처 사이에도 쉬고, 한 출처가 터져도 다음 출처는 읽는다", async () => {
  const broken = { ...shsf, key: "broken", parse: () => { throw new Error("parse"); } };
  const net = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { body: LIST_HTML } });
  const out = await collectAll([broken, shsf], "2026-12-10", net.deps);
  assert.equal(out[0].items.length, 0);
  assert.equal(out[1].items.length, 1);
  assert.ok(net.sleeps.length >= 3);
});

test("게시 검사: 공백·기본 문구·금지어를 막는다", () => {
  const good = { title: "겨울 캠프", org: "OO센터", description: "방학에 2박 3일 캠프에 가요.", who_text: "중·고등학생이면 돼요.", apply_method: "링크에서 신청해요." };
  assert.deepEqual(publishProblems(good), []);
  assert.ok(publishProblems({ ...good, description: "   \n " }).length);
  assert.ok(publishProblems({ ...good, description: PLACEHOLDER_DESC }).length);
  assert.ok(publishProblems({ ...good, title: " " }).length);
  // 금지어가 있으면 막되, 찾은 단어를 오류 문구에 되돌려 적지 않는다(관리자 화면도 화면)
  for (const bad of [{ title: "저소득층 청소년 장학금" }, { who_text: "기준 중위소득 50% 이하" }, { apply_method: "차상위 확인서를 내요" }, { org: "수급자 지원센터" }]) {
    const msg = publishProblems({ ...good, ...bad }).join(" ");
    assert.ok(msg.includes(BLOCKED_WORDS_MESSAGE), JSON.stringify(bad));
    assert.doesNotMatch(msg, /저소득|중위\s*소득|차상위|수급자|취약|결손|지원\s*대상자|소득\s*인정액/, JSON.stringify(bad));
  }
  assert.doesNotMatch(BLOCKED_WORDS_MESSAGE, /저소득|중위\s*소득|차상위|수급자|취약|결손|지원\s*대상자|소득\s*인정액/);
});

/* ── 관리자 탭 여러 개 ─────────────────────────────────────────────
   runDraftFlow(실제 순서)를 외래키·조건부 update를 흉내 낸 가짜 DB로 돌린다.
   가짜 DB는 collected.program_id에 없는 카드를 넣으려 하면 Postgres처럼 오류를 낸다. */
function makeDb() {
  const programs = new Map();
  const collected = { status: "new", program_id: null };
  const log = [];
  const cas = (id, from, to) => {
    const p = programs.get(id);
    if (!p || !from.includes(p.status)) return 0;
    p.status = to;
    return 1;
  };
  const setCollected = (patch) => {
    if (patch.program_id && !programs.has(patch.program_id)) {
      throw new Error('insert or update on table "collected_notices" violates foreign key constraint "collected_notices_program_id_fkey"');
    }
    Object.assign(collected, patch);
  };
  const ID = "auto-shsf-65";
  const store = (hooks = {}) => ({
    async claim() {
      log.push("claim");
      if (collected.status !== "new" || collected.program_id) return false;
      setCollected({ status: "drafted" });
      return true;
    },
    async insertCard() {
      log.push("insertCard");
      if (hooks.failInsert) throw new Error("insert failed");
      if (!programs.has(ID)) programs.set(ID, { status: "pending" });
      await hooks.afterInsert?.();
    },
    async unclaim() {
      log.push("unclaim");
      if (collected.status === "drafted" && !collected.program_id) setCollected({ status: "new" });
    },
    async link() {
      log.push("link");
      if (collected.status !== "drafted") return false;
      setCollected({ program_id: ID });
      return true;
    },
    async rejectCard() {
      log.push("rejectCard");
      cas(ID, ["pending"], "rejected");
    },
  });
  // discardCollected와 같은 규칙
  const discard = () => {
    if (collected.program_id && !cas(collected.program_id, ["pending"], "rejected")) {
      if (programs.get(collected.program_id)?.status === "published") return "refused";
    }
    if (["new", "drafted"].includes(collected.status)) collected.status = "discarded";
    return "ok";
  };
  // updateProgram(고치기 화면에서 게시)과 같은 규칙
  const editPublish = () => (cas(ID, [...EDIT_PUBLISH_FROM], "published") ? "ok" : "refused");
  return { programs, collected, log, store, discard, editPublish, ID };
}

test("카드 만들기: 외래키 순서 — 카드를 먼저 만들고 그다음 program_id를 연결한다", async () => {
  const db = makeDb();
  assert.equal(await runDraftFlow(db.store()), "ok");
  assert.deepEqual(db.log, ["claim", "insertCard", "link"]);
  assert.equal(db.collected.program_id, db.ID);
  assert.equal(db.collected.status, "drafted");
  assert.equal(db.programs.get(db.ID).status, "pending");
});

test("카드 만들기: 예전 순서(카드보다 연결이 먼저)는 외래키 오류가 난다", async () => {
  // PR #138 첫 판은 잡을 때 program_id를 같이 넣었다 — 카드가 아직 없어 운영 DB에서 매번 실패했다
  const db = makeDb();
  assert.ok(await db.store().claim());
  await assert.rejects(db.store().link(), /foreign key/);
  assert.equal(db.collected.program_id, null);
});

test("카드 만들기: 카드 넣기가 실패하면 잡은 줄을 new로 돌린다", async () => {
  const db = makeDb();
  await assert.rejects(runDraftFlow(db.store({ failInsert: true })), /insert failed/);
  assert.deepEqual(db.log, ["claim", "insertCard", "unclaim"]);
  assert.equal(db.collected.status, "new");
  assert.equal(db.programs.size, 0);
});

test("동시 처리: 카드를 만드는 사이에 버리면 만든 초안을 반려로 되돌린다(지우지 않음)", async () => {
  const db = makeDb();
  const r = await runDraftFlow(db.store({ afterInsert: async () => assert.equal(db.discard(), "ok") }));
  assert.equal(r, "discarded-meanwhile");
  assert.deepEqual(db.log, ["claim", "insertCard", "link", "rejectCard"]);
  assert.equal(db.programs.get(db.ID).status, "rejected");
  assert.equal(db.programs.size, 1, "지우지 않는다");
  assert.equal(db.collected.status, "discarded");
  assert.equal(db.collected.program_id, null);
});

test("동시 처리: 버린 카드는 고치기 화면에서 「게시」로 저장해도 다시 공개되지 않는다", async () => {
  assert.deepEqual([...EDIT_PUBLISH_FROM].sort(), ["pending", "published"]);
  const db = makeDb();
  assert.equal(await runDraftFlow(db.store()), "ok");
  assert.equal(db.discard(), "ok");
  assert.equal(db.editPublish(), "refused");
  assert.equal(db.programs.get(db.ID).status, "rejected");
});

test("동시 처리: 먼저 게시되면 버리기가 거절된다", async () => {
  const db = makeDb();
  await runDraftFlow(db.store());
  assert.equal(db.editPublish(), "ok");
  assert.equal(db.discard(), "refused");
  assert.equal(db.programs.get(db.ID).status, "published");
});

test("동시 처리: 다른 탭이 먼저 잡았으면 두 번째는 카드를 만들지 않는다", async () => {
  const db = makeDb();
  assert.equal(await runDraftFlow(db.store()), "ok");
  const before = db.log.length;
  assert.equal(await runDraftFlow(db.store()), "taken");
  assert.deepEqual(db.log.slice(before), ["claim"]);
});

test("수집: 다른 포트·이상한 Location으로 보내는 리다이렉트는 따라가지 않는다", async () => {
  assert.equal(isAllowedUrl("https://www.shsf.or.kr:8443/business/list", "www.shsf.or.kr"), false);
  assert.equal(isAllowedUrl("https://www.shsf.or.kr:443/business/list", "www.shsf.or.kr"), true); // 443은 URL이 지운다
  for (const loc of ["https://www.shsf.or.kr:8443/business/list", "http://[::1"]) {
    const net = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { status: 302, headers: { location: loc } } });
    const r = await collectFrom(shsf, "2026-12-10", net.deps);
    assert.equal(r.items.length, 0, loc);
    assert.equal(net.calls.length, 2, loc);
  }
});

test("수집: 시간 예산을 넘으면 남은 요청·출처는 다음 날로 미룬다", async () => {
  // 요청 하나에 12초씩 걸리는 느린 사이트, 예산 25초
  const net = fakeNet({ [ROBOTS]: { status: 404 }, [LIST]: { body: LIST_HTML } }, { budgetMs: 25000, fetchCostMs: 12000 });
  const out = await collectAll([shsf, shsf], "2026-12-10", net.deps);
  assert.equal(out[0].items.length, 1); // 0초·14초에 보냄
  assert.match(out[1].note, /시간 예산/);
  assert.equal(net.calls.length, 2, "예산을 넘긴 뒤로는 요청을 보내지 않는다");
});
