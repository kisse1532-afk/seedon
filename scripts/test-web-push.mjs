// 휴대폰 알림(웹 푸시) 시험 — `node --test scripts/test-web-push.mjs`
//  잠금화면 문구가 늘 「새 기회가 있어요」로 고정인지, 공고 이름·분야·교육급여 같은 내용이
//  알림(제목·본문·태그·요청)에 새지 않는지, 엉뚱한 주소로 보내지 않는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import {
  PUSH_BODY,
  PUSH_OPEN_URL,
  PUSH_TAG,
  PUSH_TITLE,
  PUSH_MARK_CACHE,
  PUSH_MARK_CURRENT,
  PUSH_MARK_OWNER,
  allowedPushTargets,
  enableFailMessage,
  freshSubscribe,
  isAllowedPushEndpoint,
  parseAllowedUserIds,
  parseSubscription,
  pushNotification,
  pushShowAllowed,
  pushUiState,
  readPushStatus,
  revokePhoneFirst,
  revokePush,
  sentTodayKst,
  subscribeOwnerCheck,
  urlBase64ToUint8Array,
} from "../lib/web-push.ts";
import { PUSH_TTL_SECONDS, buildEmptyPushRequest, isGoneStatus, vapidJwt } from "../lib/web-push-request.ts";
import { SAFE_TITLES } from "../lib/deadline-alerts.ts";

const SW = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const SERVER = readFileSync(new URL("../lib/web-push-server.ts", import.meta.url), "utf8");
const CRON = readFileSync(new URL("../lib/deadline-alerts-server.ts", import.meta.url), "utf8");
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const SQL = read("../supabase/migrations/20261208_push_subscriptions.sql");
const CLIENT = read("../lib/push-client.ts");
const ROUTE_STATUS = read("../app/api/push/status/route.ts");
const ROUTE_UNSUB = read("../app/api/push/unsubscribe/route.ts");
const ROUTE_SUB = read("../app/api/push/subscribe/route.ts");
const ROUTE_LIB = read("../lib/push-route-server.ts");
const MYPAGE = read("../app/mypage/page.tsx");
/** SQL 주석(-- …)을 빼고 문장만 */
const SQL_CODE = SQL.split("\n")
  .map((l) => l.replace(/--.*$/, ""))
  .join("\n");

function makeKeys() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString(
    "base64url",
  );
  return { publicKey, privateKey: jwk.d, subject: "mailto:test@example.org", jwk };
}

const FCM = "https://fcm.googleapis.com/fcm/send/abc123:APA91bExample";
const APPLE = "https://web.push.apple.com/QGuQyavXutnMH3Xr";

// 사정이 드러날 수 있는 말들 — 알림 어디에도 나오면 안 된다
const SENSITIVE = ["교육급여", "청소년쉼터", "가족돌봄", "자립", "주거", "심리상담", "경제·생활비", "마감", "D-", "공고", "장학"];

test("잠금화면 문구는 「새 기회가 있어요」 하나로 고정이다", () => {
  assert.equal(PUSH_TITLE, "새 기회가 있어요");
  assert.equal(PUSH_BODY, "");
  const n = pushNotification();
  assert.equal(n.title, "새 기회가 있어요");
  assert.equal(n.options.body, "");
  assert.equal(n.options.tag, "seedon");
  assert.deepEqual(n.options.data, { url: "/alerts/inbox" });
  // 알림 모습에 고정값 말고 다른 글자가 없다
  const text = JSON.stringify(n);
  for (const w of SENSITIVE) assert.ok(!text.includes(w), `알림에 「${w}」가 들어 있어요`);
});

test("pushNotification은 아무것도 받지 않는다 — 내용을 끼워 넣을 자리가 없다", () => {
  assert.equal(pushNotification.length, 0);
  // 일부러 무언가를 넘겨도 결과는 같다
  assert.deepEqual(pushNotification({ title: "교육급여", category: "living" }), pushNotification());
});

test("서비스워커(public/sw.js)도 같은 고정 문구·태그·주소를 쓴다", () => {
  assert.match(SW, new RegExp(`const PUSH_TITLE = "${PUSH_TITLE}";`));
  assert.match(SW, new RegExp(`const PUSH_TAG = "${PUSH_TAG}";`));
  assert.match(SW, new RegExp(`const PUSH_OPEN_URL = "${PUSH_OPEN_URL.replace(/\//g, "\\/")}";`));
  assert.match(SW, /showNotification\(PUSH_TITLE,/);
  assert.match(SW, /body: "",/);
  assert.match(SW, /tag: PUSH_TAG,/);
});

test("알림 아이콘은 새 앱 아이콘, 배지는 흰 실루엣(스위치 동그라미는 구멍)이다", async () => {
  const { icon, badge } = pushNotification().options;
  assert.equal(icon, "/icons/icon-192.png");
  assert.equal(badge, "/icons/badge-96.png");
  assert.ok(SW.includes(`icon: "${icon}",`), "sw.js의 icon이 lib/web-push.ts와 달라요");
  assert.ok(SW.includes(`badge: "${badge}",`), "sw.js의 badge가 lib/web-push.ts와 달라요");
  const { default: sharp } = await import("sharp");
  const file = (p) => readFileSync(new URL(`../public${p}`, import.meta.url));
  // 앱 아이콘: 새 로고의 숲 초록(#1F3A24) 바탕
  const ic = await sharp(file(icon)).raw().toBuffer({ resolveWithObject: true });
  const at = (img, x, y) => [...img.data.subarray((y * img.info.width + x) * img.info.channels, (y * img.info.width + x) * img.info.channels + 3)];
  assert.deepEqual(at(ic, 96, 12), [0x1f, 0x3a, 0x24], "알림 아이콘이 새 로고(숲 초록 바탕)가 아니에요");
  // 배지: 보이는 곳은 전부 흰색, 스위치 동그라미 가운데는 투명
  const bd = await sharp(file(badge)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(bd.info.width, 96);
  const alpha = (x, y) => bd.data[(y * 96 + x) * 4 + 3];
  for (let i = 0; i < bd.data.length; i += 4) {
    if (bd.data[i + 3] > 0) assert.deepEqual([...bd.data.subarray(i, i + 3)], [255, 255, 255], "배지에 흰색 아닌 곳이 있어요");
  }
  // 동그라미 가운데(로고 좌표 58,44 → 배지 픽셀) 투명, 스위치 왼쪽 몸통은 칠해짐
  const px = (v, o) => Math.round(((v - o) / 100) * 96);
  assert.equal(alpha(px(58, -9), px(44, -15)), 0, "스위치 동그라미가 구멍이 아니에요");
  assert.equal(alpha(px(20, -9), px(44, -15)), 255, "스위치 몸통이 비어 있어요");
});

test("서비스워커는 알림에 실려 온 내용을 읽지 않는다", () => {
  const push = SW.slice(SW.indexOf('addEventListener("push"'), SW.indexOf('addEventListener("notificationclick"'));
  assert.ok(push.length > 0);
  assert.ok(!/event\.data|\.json\(\)|\.text\(\)/.test(push), "push 처리에서 event.data를 읽고 있어요");
  // 알림을 누르면 고정 주소(알림함)만 연다 — 알림에 실린 주소를 따라가지 않는다
  const click = SW.slice(SW.indexOf('addEventListener("notificationclick"'));
  assert.ok(!/notification\.data/.test(click));
  assert.match(click, /new URL\(PUSH_OPEN_URL, self\.location\.origin\)/);
});

test("서버가 보내는 요청에는 내용(본문)이 없다", () => {
  const keys = makeKeys();
  const req = buildEmptyPushRequest(FCM, keys, new Date("2026-12-10T00:00:00Z"));
  assert.equal(req.body, null);
  assert.equal(req.method, "POST");
  assert.equal(req.headers["Content-Length"], "0");
  assert.ok(!("Content-Encoding" in req.headers));
  assert.ok(!("Content-Type" in req.headers));
  assert.equal(req.headers.TTL, String(PUSH_TTL_SECONDS));
  // 받는 자리가 주소·열쇠·시각뿐이다
  assert.equal(buildEmptyPushRequest.length, 2);
  // 요청 전체(서명 안까지 풀어서)에 공고 이름·분야 같은 말이 없다
  const jwt = req.headers.Authorization.match(/t=([^,]+)/)[1];
  const decoded = jwt
    .split(".")
    .slice(0, 2)
    .map((p) => Buffer.from(p, "base64url").toString("utf8"))
    .join(" ");
  const all = JSON.stringify(req) + decoded;
  for (const w of [...SENSITIVE, ...Object.values(SAFE_TITLES)]) assert.ok(!all.includes(w), `요청에 「${w}」가 들어 있어요`);
});

test("VAPID 서명은 공개 키로 맞는지 확인되고, 받는 곳·유효 시간이 맞다", () => {
  const keys = makeKeys();
  const now = new Date("2026-12-10T00:00:00Z");
  const jwt = vapidJwt(APPLE, keys, now);
  const [h, p, s] = jwt.split(".");
  const header = JSON.parse(Buffer.from(h, "base64url").toString());
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  assert.deepEqual(header, { typ: "JWT", alg: "ES256" });
  assert.equal(claims.aud, "https://web.push.apple.com");
  assert.equal(claims.sub, "mailto:test@example.org");
  assert.ok(claims.exp - now.getTime() / 1000 <= 24 * 3600);
  assert.deepEqual(Object.keys(claims).sort(), ["aud", "exp", "sub"]);
  const pub = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: keys.jwk.x, y: keys.jwk.y } });
  assert.ok(verify("sha256", Buffer.from(`${h}.${p}`), { key: pub, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
  assert.match(buildEmptyPushRequest(APPLE, keys, now).headers.Authorization, new RegExp(`, k=${keys.publicKey}$`));
});

test("열쇠 모양이 이상하거나 연락처가 없으면 보내지 않는다", () => {
  const keys = makeKeys();
  assert.throws(() => vapidJwt(FCM, { ...keys, publicKey: "abc" }));
  assert.throws(() => vapidJwt(FCM, { ...keys, privateKey: "abc" }));
  assert.throws(() => vapidJwt(FCM, { ...keys, subject: "seedon" }));
});

test("브라우저 회사의 알림 중계 서버로만 보낸다", () => {
  for (const ok of [
    FCM,
    APPLE,
    "https://api.push.apple.com/x",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])
    assert.equal(isAllowedPushEndpoint(ok), true, ok);
  for (const bad of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com.evil.example/x",
    "https://evil.example/fcm.googleapis.com",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest/meta-data",
    "https://user:pw@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
    "https://ssxxqiwlywcgmgkdgmtz.supabase.co/rest/v1/",
    "javascript:alert(1)",
    "",
    null,
    123,
    "https://fcm.googleapis.com/" + "a".repeat(1000),
  ])
    assert.equal(isAllowedPushEndpoint(bad), false, String(bad));
});

test("구독 정보 확인: 알림 주소 하나만 받고, 열쇠·다른 칸은 버린다", () => {
  const good = { endpoint: FCM, expirationTime: null, keys: { p256dh: "BPa1-_x", auth: "k9_-Z" } };
  // 빈 알림만 보내서 열쇠는 쓸 일이 없다 — 받지도 저장하지도 않는다(최소 수집)
  assert.deepEqual(parseSubscription(good), { endpoint: FCM });
  const extra = parseSubscription({ ...good, title: "교육급여", user: "민지" });
  assert.deepEqual(Object.keys(extra), ["endpoint"]);
  assert.deepEqual(parseSubscription({ endpoint: FCM }), { endpoint: FCM });
  assert.equal(parseSubscription({ ...good, endpoint: "https://evil.example/x" }), null);
  assert.equal(parseSubscription(null), null);
  assert.equal(parseSubscription("x"), null);
});

test("공개 키 바꾸기(base64url → 바이트)", () => {
  const keys = makeKeys();
  const bytes = urlBase64ToUint8Array(keys.publicKey);
  assert.equal(bytes.length, 65);
  assert.equal(bytes[0], 4);
  assert.deepEqual(Buffer.from(bytes).toString("base64url"), keys.publicKey);
});

test("없어진 구독(404·410)만 지운다", () => {
  assert.equal(isGoneStatus(404), true);
  assert.equal(isGoneStatus(410), true);
  for (const s of [200, 201, 400, 401, 403, 413, 429, 500]) assert.equal(isGoneStatus(s), false);
});

const base = {
  env: "android",
  ios: false,
  supported: true,
  ready: true,
  loggedIn: true,
  permission: "default",
  subscribed: false,
};

test("알림 설정 화면: 기본은 꺼짐, 직접 켜야 켜짐", () => {
  assert.equal(pushUiState(base), "off");
  assert.equal(pushUiState({ ...base, permission: "granted", subscribed: true }), "on");
  // 허용만 하고 구독이 없으면 아직 꺼짐
  assert.equal(pushUiState({ ...base, permission: "granted" }), "off");
  assert.equal(pushUiState({ ...base, permission: "denied" }), "denied");
});

test("알림 설정 화면: 준비 전·로그인 전·아이폰·앱 안 브라우저", () => {
  // 운영자가 공개 키를 넣기 전에는 무엇보다 먼저 「준비 중」
  assert.equal(pushUiState({ ...base, ready: false, permission: "granted", subscribed: true }), "not-ready");
  assert.equal(pushUiState({ ...base, loggedIn: false }), "guest");
  assert.equal(pushUiState({ ...base, loggedIn: null }), "checking");
  assert.equal(pushUiState({ ...base, env: "kakao" }), "inapp");
  assert.equal(pushUiState({ ...base, env: "inapp" }), "inapp");
  // 아이폰은 홈 화면에 추가해서 열기 전엔 안내만
  assert.equal(pushUiState({ ...base, env: "ios-safari", ios: true }), "ios-install");
  assert.equal(pushUiState({ ...base, env: "ios-other", ios: true }), "ios-install");
  assert.equal(pushUiState({ ...base, env: "ios-safari", ios: true, supported: false }), "ios-install");
  assert.equal(pushUiState({ ...base, env: "installed", ios: true }), "off");
  // 홈 화면에서 열었는데도 못 받는 옛 아이폰(16.4 미만)
  assert.equal(pushUiState({ ...base, env: "installed", ios: true, supported: false }), "unsupported");
  assert.equal(pushUiState({ ...base, supported: false }), "unsupported");
});

test("발송 코드는 학생 id만 넘기고, 공고 내용을 알림에 싣지 않는다", () => {
  assert.match(SERVER, /export async function sendNewChancePushes\(userIds: readonly string\[\]\)/);
  assert.ok(!/body:/.test(SERVER.slice(SERVER.indexOf("await fetch("))), "fetch에 body를 넘기고 있어요");
  assert.match(SERVER, /process\.env\.WEB_PUSH_ENABLED !== "1"/);
  assert.match(CRON, /sendNewChancePushes\(\[\.\.\.newFor\]\)/);
  // 비밀 키에 NEXT_PUBLIC_이 붙으면 브라우저로 나간다
  assert.ok(!/NEXT_PUBLIC_VAPID_PRIVATE/.test(SERVER + SW));
});

// ── PR #125 검사 P1-1: 구독 주소를 브라우저 쪽 DB API로 꺼내 볼 수 있던 문제 ──────────────

test("[P1-1 재현] 화면(anon·authenticated)에는 구독 표 권한이 하나도 없다", () => {
  // 고치기 전: `grant select, delete ... to authenticated` → 로그인한 학생이 브라우저에서
  // /rest/v1/push_subscriptions?select=* 로 자기 다른 폰들의 주소까지 꺼내 볼 수 있었다.
  const grants = [...SQL_CODE.matchAll(/grant\s+([^;]+?)\s+on\s+public\.push_subscriptions\s+to\s+([^;]+);/gi)];
  assert.ok(grants.length > 0);
  for (const [, , to] of grants) {
    assert.ok(!/\b(authenticated|anon|public)\b/i.test(to), `화면 쪽에 권한을 주고 있어요: ${to}`);
  }
  assert.match(SQL_CODE, /revoke all on public\.push_subscriptions from anon, authenticated/);
  assert.match(SQL_CODE, /enable row level security/);
  // 화면용 정책도 남기지 않는다
  assert.ok(!/create policy/i.test(SQL_CODE));
});

test("[P1-1 재현] 구독 표에 쓰지 않는 열쇠(p256dh·auth) 칸이 없다", () => {
  const table = SQL_CODE.slice(SQL_CODE.indexOf("create table"), SQL_CODE.indexOf(");", SQL_CODE.indexOf("create table")));
  assert.ok(!/\bp256dh\b/.test(table) && !/\bauth\s+text\b/.test(table), "열쇠 칸이 남아 있어요");
  assert.match(SQL_CODE, /drop column if exists p256dh/);
  assert.match(SQL_CODE, /drop column if exists auth/);
  assert.ok(!/p256dh|keys\.auth/.test(ROUTE_SUB));
});

test("[P1-1 재현] 화면 코드는 구독 표를 직접 부르지 않고 서버 API만 쓴다(주소가 주소창에 안 남게 POST 본문)", () => {
  assert.ok(!/from\(\s*["']push_subscriptions["']\s*\)/.test(CLIENT), "화면이 표를 직접 읽거나 지우고 있어요");
  assert.match(CLIENT, /"\/api\/push\/status"/);
  assert.match(CLIENT, /"\/api\/push\/unsubscribe"/);
  assert.match(CLIENT, /method: "POST"/);
});

test("[P1-1 재현] 상태 API는 켜짐·꺼짐만 돌려주고 저장된 주소를 내보내지 않는다", () => {
  const replies = [...ROUTE_STATUS.matchAll(/NextResponse\.json\((\{[^)]*\})/g)].map((m) => m[1]);
  assert.ok(replies.length >= 3);
  for (const r of replies) assert.ok(!/endpoint|user_id|data/.test(r), `상태 응답에 주소·계정이 들어 있어요: ${r}`);
  // 로그인한 본인인지 확인한다
  assert.match(ROUTE_LIB, /auth\.getUser\(token\)/);
  for (const r of [ROUTE_STATUS, ROUTE_UNSUB, ROUTE_SUB]) assert.match(r, /await pushRequest\(request\)/);
  // 끄기는 본인 줄만 지운다
  assert.match(ROUTE_UNSUB, /\.eq\("endpoint", endpoint\)\.eq\("user_id", r\.userId\)/);
});

// ── PR #125 검사 P1-2: 끄기·로그아웃이 실패해도 「꺼짐」으로 보이던 문제 ─────────────────

function fakeSub({ unsubscribe = async () => true } = {}) {
  const calls = { unsubscribe: 0 };
  return {
    calls,
    sub: {
      async unsubscribe() {
        calls.unsubscribe++;
        return unsubscribe();
      },
    },
  };
}

const of = (sub) => async () => sub; // 조회 성공
const lookupFails = async () => Promise.reject(new Error("getSubscription failed")); // 조회 실패

test("[P1-2 재현] 서버에서 못 지웠으면 「꺼짐」이 아니라 failed, 폰 구독도 그대로 둔다(다시 누를 수 있게)", async () => {
  // 고치기 전: DB 삭제 오류를 안 보고 폰 구독을 풀고 끝 → 화면은 꺼짐, 서버 줄은 남음
  for (const removeOnServer of [async () => false, async () => Promise.reject(new Error("offline"))]) {
    const f = fakeSub();
    assert.equal(await revokePush(of(f.sub), removeOnServer), "failed");
    assert.equal(f.calls.unsubscribe, 0, "서버 줄이 남았는데 폰 구독을 풀었어요");
  }
});

// ── PR #125 재검사 P1: 브라우저 구독 조회·해지 실패를 무시해 「꺼짐」으로 보이던 문제 ──────

test("[재검사 P1 재현] 「꺼짐」은 조회·서버 삭제·폰 해지가 모두 성공했을 때만 — 모든 조합", async () => {
  const lookups = { ok: "ok", fails: "fails" };
  const servers = { ok: async () => true, false: async () => false, throws: async () => Promise.reject(new Error("offline")) };
  const phones = { true: async () => true, false: async () => false, throws: async () => Promise.reject(new Error("x")) };
  let cases = 0;
  for (const lk of Object.keys(lookups))
    for (const [sk, server] of Object.entries(servers))
      for (const [pk, phone] of Object.entries(phones)) {
        const f = fakeSub({ unsubscribe: phone });
        let serverCalls = 0;
        const r = await revokePush(lk === "ok" ? of(f.sub) : lookupFails, async (sub) => {
          serverCalls++;
          assert.equal(sub, f.sub, "서버에 이 폰의 구독을 넘겨야 해요");
          return server();
        });
        const want = lk === "ok" && sk === "ok" && pk === "true" ? "off" : "failed";
        assert.equal(r, want, `조회 ${lk} · 서버 ${sk} · 폰 ${pk}`);
        if (lk === "fails") assert.equal(serverCalls + f.calls.unsubscribe, 0, "조회 실패인데 뭔가 했어요");
        if (lk === "ok" && sk !== "ok") assert.equal(f.calls.unsubscribe, 0, "서버 줄이 남았는데 폰 구독을 풀었어요");
        cases++;
      }
  assert.equal(cases, 18);
  // 조회가 성공했고 구독이 정말 없으면 끌 게 없다 — 조회 실패와 구분한다
  let asked = false;
  assert.equal(await revokePush(of(null), async () => ((asked = true), true)), "off");
  assert.equal(asked, false);
  assert.equal(await revokePush(lookupFails, async () => true), "failed");
});

test("[재검사 P1 재현] 폰 해지만 실패하면 다시 눌렀을 때 처음부터 다시 해서 성공할 수 있다", async () => {
  let phoneOk = false;
  const f = fakeSub({ unsubscribe: async () => phoneOk });
  let serverCalls = 0;
  const server = async () => (serverCalls++, true); // 이미 없는 줄을 지워도 성공(unsubscribe route)
  assert.equal(await revokePush(of(f.sub), server), "failed");
  phoneOk = true;
  assert.equal(await revokePush(of(f.sub), server), "off");
  assert.equal(serverCalls, 2);
  assert.match(ROUTE_UNSUB, /이미 없는 줄이면[^]*그것도 성공/);
});

test("[재검사 P1 재현] 「그래도 로그아웃」은 폰 구독 해지를 확인해야만 로그아웃 — 모든 조합", async () => {
  const servers = { ok: async () => true, false: async () => false, throws: async () => Promise.reject(new Error("offline")) };
  const phones = { true: async () => true, false: async () => false, throws: async () => Promise.reject(new Error("x")) };
  for (const lk of ["ok", "fails"])
    for (const [sk, server] of Object.entries(servers))
      for (const [pk, phone] of Object.entries(phones)) {
        const f = fakeSub({ unsubscribe: phone });
        const r = await revokePhoneFirst(lk === "ok" ? of(f.sub) : lookupFails, server);
        const want = lk === "fails" || pk !== "true" ? "failed" : sk === "ok" ? "off" : "phone-only";
        assert.equal(r, want, `조회 ${lk} · 서버 ${sk} · 폰 ${pk}`);
      }
  assert.equal(await revokePhoneFirst(of(null), async () => true), "off");
});

test("[재검사 P1 재현] 화면 코드가 조회·해지 실패를 「구독 없음」으로 바꾸지 않는다", () => {
  // 고치기 전: currentSubscription().catch(() => null), sub?.unsubscribe().catch(() => false)
  const fnBody = (src, name) => src.slice(src.indexOf(name), src.indexOf("\n}\n", src.indexOf(name)));
  for (const name of ["export async function disablePush", "export async function unsubscribeThisPhoneOnly"]) {
    const body = fnBody(CLIENT, name);
    assert.ok(body.length > 0, name);
    assert.ok(!/\.catch\(/.test(body), `${name}가 실패를 삼키고 있어요`);
  }
  assert.match(CLIENT, /const r = await revokePush\(currentSubscription, removeOnServer\);[\s\S]*?return r;/);
  assert.match(CLIENT, /const r = await revokePhoneFirst\(currentSubscription, removeOnServer\);[\s\S]*?return r;/);
  // 상태 화면: 조회 실패는 「확인 못 함」(on = null)
  const settings = read("../app/mypage/notifications/PushSettings.tsx");
  assert.ok(!/currentSubscription\(\)\.catch\(\(\) => null\)/.test(settings), "상태 화면이 조회 실패를 꺼짐으로 바꿔요");
  assert.match(settings, /if \(sub === undefined\) \{\s*on = null;/);
  // 끄기 실패 뒤에는 「꺼짐」 카드 대신 「끄지 못했어요」 + 다시 끄기
  assert.match(settings, /setOffFailed\(r === "failed"\)/);
  assert.match(settings, /state === "off-failed"[^]*끄지 못했어요[^]*다시 끄기/);
});

test("[재검사 P1 재현] 로그아웃 두 경로 모두 실패면 signOut 전에 멈춘다", () => {
  const logout = MYPAGE.slice(MYPAGE.indexOf("async function handleLogout"), MYPAGE.indexOf("const loggedIn"));
  const signOutAt = logout.indexOf("signOut()");
  const force = logout.slice(logout.indexOf("if (force)"), logout.indexOf("} else {"));
  assert.match(force, /const r = await unsubscribeThisPhoneOnly\(\)/);
  assert.match(force, /if \(r === "failed"\) \{[^}]*return;/);
  assert.ok(logout.indexOf("if (force)") < signOutAt);
  assert.match(MYPAGE, /pushOffFailed === "phone"[^]*다시 시도하기/);
});

test("[P1-2 재현] 상태 확인에 실패하면 「꺼짐」이 아니라 「확인 못 함」", async () => {
  const res = (ok, body) => ({ ok, json: async () => body });
  assert.deepEqual(await readPushStatus(null), { state: "unknown" });
  assert.deepEqual(await readPushStatus(res(false, { error: "failed" })), { state: "unknown" });
  assert.deepEqual(await readPushStatus(res(true, {})), { state: "unknown" });
  assert.deepEqual(await readPushStatus({ ok: true, json: async () => Promise.reject(new Error("bad json")) }), { state: "unknown" });
  assert.deepEqual(await readPushStatus(res(true, { on: false })), { state: "off" });
  assert.deepEqual(await readPushStatus(res(true, { on: true, sending: true })), { state: "on", sending: true });
  assert.deepEqual(await readPushStatus(res(true, { on: true })), { state: "on", sending: false });
  // 화면도 「확인 못 함」을 따로 보여준다
  assert.equal(pushUiState({ ...base, permission: "granted", subscribed: null }), "unknown");
});

test("[P1-2 재현] 로그아웃은 알림 끄기가 실패하면 멈춘다(조용히 로그아웃하지 않는다)", () => {
  const logout = MYPAGE.slice(MYPAGE.indexOf("async function handleLogout"), MYPAGE.indexOf("const loggedIn"));
  assert.ok(!/disablePush\(\)\.catch\(\(\) => \{\}\)/.test(logout), "실패를 버리고 있어요");
  const failAt = logout.indexOf('if (r === "failed")');
  assert.ok(failAt > 0);
  assert.ok(failAt < logout.indexOf("signOut()"), "실패 확인보다 로그아웃이 먼저예요");
  assert.match(logout.slice(failAt, logout.indexOf("signOut()")), /return;/);
});

// ── PR #125 검사 P2 ───────────────────────────────────────────────────────────

test("하루에 한 번까지만: 한국 날짜로 오늘 보낸 폰은 건너뛴다", () => {
  const now = new Date("2026-12-10T00:30:00Z"); // 한국 12월 10일 09:30
  assert.equal(sentTodayKst("2026-12-09T15:00:00Z", now), true); // 한국 12월 10일 00:00
  assert.equal(sentTodayKst("2026-12-09T14:59:59Z", now), false); // 한국 12월 9일 23:59
  assert.equal(sentTodayKst(null, now), false);
  assert.equal(sentTodayKst("엉뚱한 값", now), false);
  // 발송 코드가 이 검사를 실제로 쓰고, 보낸 폰에만 시각을 적는다
  assert.match(SERVER, /filter\(\(s\) => !sentTodayKst\(s\.last_sent_at, now\)\)/);
  assert.match(SERVER, /update\(\{ last_sent_at: now\.toISOString\(\) \}\)\.in\("id", sentIds\)/);
});

test("DB 오류는 코드만 로그에 남긴다(오류 문장에 주소가 섞이지 않게)", () => {
  for (const src of [SERVER, ROUTE_LIB])
    assert.ok(!/error\.message/.test(src), "DB 오류 문장을 그대로 찍고 있어요");
});

test("알림을 누를 때 기존 창으로 못 넘어가면 새 창으로 알림함을 연다", () => {
  const click = SW.slice(SW.indexOf('addEventListener("notificationclick"'));
  assert.match(click, /\.catch\(\(\) => self\.clients\.openWindow\(target\)\)/);
});

// ── 시범 기간 허용 목록 (로드 결정 2026-12-08: 테스트 계정에만) ─────────────────────────────

test("[시범] 허용 목록이 비어 있거나 없으면 아무에게도 안 보낸다", () => {
  for (const raw of [undefined, null, "", "  ", ",", " , ,"]) {
    const allowed = parseAllowedUserIds(raw);
    assert.equal(allowed.size, 0, `${JSON.stringify(raw)} 가 빈 목록이 아니에요`);
    const r = allowedPushTargets(["a", "b"], allowed);
    assert.deepEqual(r.targets, []);
    assert.equal(r.noAllowlist, true);
    assert.equal(r.notAllowed, 2);
  }
});

test("[시범] 목록에 있는 학생만 남고, 공백·중복은 정리된다", () => {
  const allowed = parseAllowedUserIds(" u-test-1 , u-test-2,,");
  assert.deepEqual([...allowed], ["u-test-1", "u-test-2"]);
  const r = allowedPushTargets(["u-real", "u-test-1", "u-test-1", "u-other"], allowed);
  assert.deepEqual(r.targets, ["u-test-1"]);
  assert.equal(r.notAllowed, 2);
  assert.equal(r.noAllowlist, false);
  // 일부만 같은 글자(앞부분)로는 통과하지 않는다
  assert.deepEqual(allowedPushTargets(["u-test"], allowed).targets, []);
});

test("[시범] 예약 작업 발송은 허용 목록을 거치고, 목록이 비면 보내기 전에 멈춘다", () => {
  const body = SERVER.slice(SERVER.indexOf("export async function sendNewChancePushes"));
  const gate = body.indexOf("allowedPushTargets(all, pushAllowedUserIds())");
  assert.ok(gate > 0, "sendNewChancePushes가 허용 목록을 안 거쳐요");
  assert.ok(gate < body.indexOf("push_subscriptions"), "구독 표를 읽기 전에 걸러야 해요");
  assert.ok(gate < body.indexOf("fetch("), "보내기 전에 걸러야 해요");
  assert.match(body, /if \(noAllowlist\) return \{[^}]*skipped: "no-allowlist" \}/);
  assert.match(SERVER, /parseAllowedUserIds\(process\.env\.PUSH_ALLOWED_USER_IDS\)/);
  // 화면의 「보내는 중」도 그 학생이 목록에 있을 때만
  assert.match(SERVER, /export function pushSendingEnabled\(userId: string\)[\s\S]*?pushAllowedUserIds\(\)\.has\(userId\.toLowerCase\(\)\)/);
  assert.match(ROUTE_STATUS, /pushSendingEnabled\(r\.userId\)/);
});

test("[시범] 시험 발송도 같은 길(허용 목록)을 거치고, CRON_SECRET 없이는 못 부른다", () => {
  const ROUTE_TEST = read("../app/api/push/test/route.ts");
  assert.match(SERVER, /export async function sendTestPushesToAllowed\(\)[\s\S]*?sendNewChancePushes\(\[\.\.\.pushAllowedUserIds\(\)\]\)/);
  assert.match(ROUTE_TEST, /export async function POST/);
  assert.ok(!/export async function GET/.test(ROUTE_TEST), "주소만 열어도 보내지면 안 돼요");
  assert.match(ROUTE_TEST, /if \(!secret \|\| request\.headers\.get\("authorization"\) !== `Bearer \$\{secret\}`\)/);
});

// ── 보내기 바로 앞 「이 주소의 지금 주인」 확인 (PR #129 검토 P1) ─────────────────────────────

/** push_subscriptions 흉내: 질의 조건을 실제로 적용해 줄을 돌려준다. calls 에 질의를 남긴다 */
function fakeDb(rows, { fail = false, throws = false } = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      return {
        select(cols) {
          const q = { table, cols, eq: {}, in: {} };
          calls.push(q);
          const b = {
            eq(c, v) { q.eq[c] = v; return b; },
            in(c, v) { q.in[c] = [...v]; return b; },
            async limit(n) {
              if (throws) throw new Error("network");
              if (fail) return { data: null, error: { code: "XX000" } };
              const data = rows
                .filter((r) => Object.entries(q.eq).every(([k, v]) => r[k] === v))
                .filter((r) => Object.entries(q.in).every(([k, v]) => v.includes(r[k])))
                .slice(0, n)
                .map((r) => ({ user_id: r.user_id }));
              return { data, error: null };
            },
          };
          return b;
        },
      };
    },
  };
}

test("[시범·주인 확인] 주소의 지금 주인이 목록에 있을 때만 보낸다", async () => {
  const { sendIfOwnerAllowed } = await import("../lib/web-push-guard.ts");
  const allowed = parseAllowedUserIds("u-test");
  let sends = 0;
  const send = async () => (++sends, "ok");
  const db = fakeDb([{ endpoint: FCM, user_id: "u-test" }]);
  assert.deepEqual(await sendIfOwnerAllowed(db, FCM, allowed, send), { sent: true, result: "ok" });
  assert.equal(sends, 1);
  // 주소와 주인 조건이 같은 한 질의에 들어간다
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].table, "push_subscriptions");
  assert.equal(db.calls[0].eq.endpoint, FCM);
  assert.deepEqual(db.calls[0].in.user_id, ["u-test"]);
});

test("[시범·주인 확인] 같은 폰이 목록 밖 계정으로 넘어갔으면 안 보낸다(모아 둔 주소라도)", async () => {
  const { sendIfOwnerAllowed } = await import("../lib/web-push-guard.ts");
  const allowed = parseAllowedUserIds("u-test");
  let sends = 0;
  const send = async () => ++sends;
  // 예약 작업이 u-test 로 주소를 모은 뒤, 같은 주소가 u-real 로 다시 등록된 상태
  const r = await sendIfOwnerAllowed(fakeDb([{ endpoint: FCM, user_id: "u-real" }]), FCM, allowed, send);
  assert.deepEqual(r, { sent: false, reason: "not-allowed" });
  // DB에 없는 주소(로컬 시험에 남의 주소 파일을 넣은 경우 포함)
  assert.equal((await sendIfOwnerAllowed(fakeDb([]), APPLE, allowed, send)).sent, false);
  assert.equal(sends, 0);
});

test("[시범·주인 확인] 목록이 비었거나 확인이 실패하면 안 보낸다(안전 쪽)", async () => {
  const { sendIfOwnerAllowed } = await import("../lib/web-push-guard.ts");
  let sends = 0;
  const send = async () => ++sends;
  const rows = [{ endpoint: FCM, user_id: "u-test" }];
  const empty = fakeDb(rows);
  assert.deepEqual(await sendIfOwnerAllowed(empty, FCM, parseAllowedUserIds(""), send), { sent: false, reason: "not-allowed" });
  assert.equal(empty.calls.length, 0, "목록이 비면 DB도 안 봐요");
  const allowed = parseAllowedUserIds("u-test");
  assert.deepEqual(await sendIfOwnerAllowed(fakeDb(rows, { fail: true }), FCM, allowed, send), { sent: false, reason: "check-failed" });
  assert.deepEqual(await sendIfOwnerAllowed(fakeDb(rows, { throws: true }), FCM, allowed, send), { sent: false, reason: "check-failed" });
  assert.equal(sends, 0);
});

test("[시범] 허용 목록의 UUID 대소문자 차이로 판단이 갈리지 않는다", () => {
  const allowed = parseAllowedUserIds(" 0F8FAD5B-D9CB-469F-A165-70867728950E ");
  assert.equal(allowed.has("0f8fad5b-d9cb-469f-a165-70867728950e"), true);
  assert.deepEqual(allowedPushTargets(["0f8fad5b-d9cb-469f-a165-70867728950e"], allowed).targets, [
    "0f8fad5b-d9cb-469f-a165-70867728950e",
  ]);
});

test("[시범·주인 확인] 세 길(예약 작업·/api/push/test·push-try) 모두 같은 함수로만 보낸다", () => {
  // 서버: fetch 는 sendIfOwnerAllowed 의 send 안에서만
  const body = SERVER.slice(SERVER.indexOf("export async function sendNewChancePushes"));
  assert.match(SERVER, /import \{ sendIfOwnerAllowed, type PushGuardDb \} from "@\/lib\/web-push-guard"/);
  const guard = body.indexOf("sendIfOwnerAllowed(guardDb, s.endpoint, allowed");
  assert.ok(guard > 0, "예약 작업이 보내기 직전 주인 확인을 안 거쳐요");
  assert.equal(body.split("fetch(").length - 1, 1, "fetch 가 하나여야 해요");
  assert.ok(guard < body.indexOf("fetch("), "fetch 는 확인 함수 안에서만");
  // 시험 API 는 예약 작업과 같은 함수로
  assert.match(SERVER, /sendTestPushesToAllowed\(\)[\s\S]*?sendNewChancePushes\(/);
  // 로컬 시험: 입력한 학생 id로 받는 사람을 정하지 않고, 같은 함수로 주인을 확인한 뒤에만 보낸다
  const TRY = read("./push-try.mjs");
  assert.match(TRY, /import \{ sendIfOwnerAllowed \} from "\.\.\/lib\/web-push-guard\.ts"/);
  assert.ok(!/process\.argv\[3\]/.test(TRY), "학생 id를 따로 받으면 주소와 어긋날 수 있어요");
  assert.equal(TRY.split("fetch(").length - 1, 1);
  assert.ok(TRY.indexOf("sendIfOwnerAllowed(db, endpoint, allowed") < TRY.indexOf("fetch("));
  assert.match(TRY, /process\.env\.WEB_PUSH_ENABLED !== "1"/);
});

test("[시범] 화면이 「안 보내요」라고 단정하지 않는다(테스트 계정은 받으니까)", () => {
  const INBOX = read("../app/alerts/inbox/Inbox.tsx");
  const SETTINGS = read("../app/mypage/notifications/PushSettings.tsx");
  assert.ok(!/휴대폰 알림이나 문자로는 아직 안 보내요/.test(INBOX));
  assert.ok(!/곧 보내기 시작해요/.test(SETTINGS), "언제 시작할지 정해지지 않았어요");
});

// ── PR #129 재검사 P1: 같은 주소의 주인이 바뀌는 길 없애기 · 계정 전환 뒤 늦게 온 알림 ─────────

test("[#129 재검사 P1] 켜기 API는 이미 있는 주소를 덮어쓰지 않는다(주인을 바꾸지 않는다)", () => {
  const code = ROUTE_SUB.split("\n").filter((l) => !/^\s*(\*|\/\/)/.test(l)).join("\n");
  assert.match(code, /ignoreDuplicates: true/);
  assert.ok(!/\.update\(/.test(code), "켜기 API가 기존 줄을 고치고 있어요");
  assert.ok(!/\.delete\(/.test(code), "켜기 API가 기존 줄을 지우고 다시 넣고 있어요");
  assert.ok(!/last_sent_at/.test(code));
  assert.match(code, /status: 409/);
  // 주인 판정
  assert.equal(subscribeOwnerCheck({ user_id: "me" }, "me"), "ok");
  assert.equal(subscribeOwnerCheck({ user_id: "other" }, "me"), "other-account");
  assert.equal(subscribeOwnerCheck(null, "me"), "failed");
  assert.equal(subscribeOwnerCheck({}, "me"), "failed");
});

function fakeDevice({ replies = ["ok"], unsubOk = true, existing = null } = {}) {
  const log = [];
  let n = 0;
  const mk = (name) => ({
    name,
    async unsubscribe() {
      log.push(`unsub:${name}`);
      return unsubOk;
    },
  });
  const old = existing ? mk(existing) : null;
  return {
    log,
    deps: {
      existing: async () => old,
      removeOnServer: async (s) => {
        log.push(`remove:${s.name}`);
        return true;
      },
      subscribe: async () => {
        const s = mk(`new${++n}`);
        log.push(`sub:${s.name}`);
        return s;
      },
      register: async (s) => {
        const r = replies.shift() ?? "failed";
        log.push(`reg:${s.name}:${r}`);
        return r;
      },
    },
  };
}

test("[#129 재검사 P1] 켤 때는 예전 구독을 끊고 늘 새 주소로 구독한다", async () => {
  const d = fakeDevice({ existing: "old" });
  const r = await freshSubscribe(d.deps);
  assert.equal(r.result, "on");
  assert.equal(r.sub.name, "new1");
  assert.deepEqual(d.log, ["remove:old", "unsub:old", "sub:new1", "reg:new1:ok"]);
});

test("[#129 재검사 P1] 예전 구독을 끊지 못하면 그 주소로 다시 등록하지 않고 실패", async () => {
  const d = fakeDevice({ existing: "old", unsubOk: false });
  const r = await freshSubscribe(d.deps);
  assert.equal(r.result, "failed");
  assert.ok(!d.log.some((l) => l.startsWith("reg:")), "끊지 못한 예전 주소로 등록했어요");
});

test("[#129 재검사 P1] 다른 계정 주소라는 답(409)이면 그 구독을 끊고 새 주소로 한 번 더, 두 번째도 안 되면 실패", async () => {
  const once = fakeDevice({ replies: ["other-account", "ok"] });
  const r1 = await freshSubscribe(once.deps);
  assert.equal(r1.result, "on");
  assert.deepEqual(once.log, ["sub:new1", "reg:new1:other-account", "unsub:new1", "sub:new2", "reg:new2:ok"]);
  const twice = fakeDevice({ replies: ["other-account", "other-account"] });
  const r2 = await freshSubscribe(twice.deps);
  assert.equal(r2.result, "failed");
  assert.equal(twice.log.filter((l) => l.startsWith("sub:")).length, 2);
});

test("[#129 재검사 P1] 등록이 실패하면 새로 만든 구독도 끊는다(서버에 안 붙은 주소가 폰에 남지 않게)", async () => {
  for (const reply of ["failed", "login", "not-ready"]) {
    const d = fakeDevice({ replies: [reply] });
    const r = await freshSubscribe(d.deps);
    assert.equal(r.result, reply);
    assert.ok(d.log.includes("unsub:new1"), `${reply}일 때 새 구독을 안 끊었어요`);
  }
});

test("[#129 재검사 P1] 화면의 켜기는 freshSubscribe를 쓰고, 예전 구독을 그대로 다시 쓰지 않는다", () => {
  const enable = CLIENT.slice(CLIENT.indexOf("export async function enablePush"), CLIENT.indexOf("async function removeOnServer"));
  assert.match(enable, /freshSubscribe</);
  assert.ok(!/getSubscription\(\)\) \?\?/.test(enable), "있는 구독을 그대로 다시 쓰고 있어요");
  assert.match(enable, /res\.status === 409\) return "other-account"/);
});

test("[#129 재검사 P1] 중계 서버 보관 시간은 5분 이하(늦게 온 알림이 계정 전환 뒤에 뜨지 않게)", () => {
  assert.ok(PUSH_TTL_SECONDS > 0 && PUSH_TTL_SECONDS <= 300, `TTL ${PUSH_TTL_SECONDS}초`);
  const req = buildEmptyPushRequest(FCM, makeKeys());
  assert.ok(Number(req.headers.TTL) <= 300);
});

test("[#129 재검사 P1] 알림은 「구독할 때 계정」과 「지금 계정」이 같을 때만 띄운다", () => {
  assert.equal(pushShowAllowed("a", "a"), true);
  assert.equal(pushShowAllowed("a", "b"), false, "계정이 바뀌었는데 띄워요");
  assert.equal(pushShowAllowed("a", ""), false, "로그아웃했는데 띄워요");
  assert.equal(pushShowAllowed("a", null), false);
  assert.equal(pushShowAllowed("", ""), false, "표시가 없는데 띄워요");
  assert.equal(pushShowAllowed(null, null), false);
});

test("[#129 재검사 P1] 서비스워커도 같은 판단으로만 띄우고, 아니면 이 폰 구독을 끊는다", () => {
  assert.ok(SW.includes(`const PUSH_MARK_CACHE = "${PUSH_MARK_CACHE}";`));
  assert.ok(SW.includes(`const PUSH_MARK_OWNER = "${PUSH_MARK_OWNER}";`));
  assert.ok(SW.includes(`const PUSH_MARK_CURRENT = "${PUSH_MARK_CURRENT}";`));
  assert.match(SW, /owner\.length > 0 && owner === current/);
  const push = SW.slice(SW.indexOf('addEventListener("push"'), SW.indexOf('addEventListener("notificationclick"'));
  const check = push.indexOf("pushShowAllowedHere()");
  assert.ok(check >= 0 && check < push.indexOf("showNotification("), "띄우기 전에 계정을 확인하지 않아요");
  assert.match(push, /if \(!ok\)[\s\S]*?unsubscribe\(\)/);
  // 확인 실패는 안 띄움
  assert.match(SW, /catch \{\s*return false;/);
  // 서비스워커 업데이트 때 계정 표시를 지우지 않는다
  assert.match(SW, /k !== VERSION && k !== PUSH_MARK_CACHE/);
  // 계정 id 자체가 아니라 해시만 폰에 적는다
  assert.match(CLIENT, /crypto\.subtle\.digest\("SHA-256"/);
});

test("[#129 재검사 P1] 로그인 상태가 바뀔 때마다 지금 계정을 표시하고, 다른 계정 로그인이면 폰 구독을 끊는다", () => {
  const RSW = read("../app/_components/RegisterServiceWorker.tsx");
  assert.match(RSW, /SIGNED_IN" && userId\) void syncPushOnSignIn\(userId\)/);
  assert.match(RSW, /else void markCurrentAccount\(userId\)/);
  const sync = CLIENT.slice(CLIENT.indexOf("export async function syncPushOnSignIn"), CLIENT.indexOf("export type EnableResult"));
  assert.match(sync, /st\.state === "off"\) \{\s*await unsubscribeConfirmed\(sub\)/);
  // 끄기·로그아웃이 성공하면 「구독할 때 계정」 표시도 지운다
  assert.match(CLIENT, /if \(r === "off"\) await writeMark\(PUSH_MARK_OWNER, null\)/);
  assert.match(CLIENT, /if \(r !== "failed"\) await writeMark\(PUSH_MARK_OWNER, null\)/);
});

test("[#129 재검사 P2] 설정 화면은 「시작하면 온다」고 단정하지 않고 이 계정 기준으로 말한다", () => {
  const SETTINGS = read("../app/mypage/notifications/PushSettings.tsx");
  assert.ok(!/시작하면 다시 켜지 않아도/.test(SETTINGS));
  assert.match(SETTINGS, /이 계정이 받게 되면/);
});

// ── 2026-12-09: 로드 폰에서 허용까지 눌렀는데 DB에 줄이 0개 — 실패 이유를 화면에, 「켜졌어요」는 저장 확인 뒤에만 ──

test("[12-09] 켜기 실패는 어디서 멈췄는지(폰/저장) 구분해서 돌려준다", async () => {
  const noOld = fakeDevice({ existing: "old", unsubOk: false });
  assert.deepEqual(await freshSubscribe(noOld.deps), { result: "failed", failedAt: "phone" });
  const save = fakeDevice({ replies: ["failed"] });
  assert.deepEqual(await freshSubscribe(save.deps), { result: "failed", failedAt: "save" });
  const twice = fakeDevice({ replies: ["other-account", "other-account"] });
  assert.equal((await freshSubscribe(twice.deps)).result, "failed");
  const subFail = fakeDevice({});
  subFail.deps.subscribe = async () => {
    throw new Error("AbortError");
  };
  assert.deepEqual(await freshSubscribe(subFail.deps), { result: "failed", failedAt: "phone" });
});

test("[12-09] 실패 이유마다 쉬운 말 문구가 있고, 해요체이며, 낙인·행정 용어가 없다", () => {
  const all = ["dismissed", "denied", "login", "not-ready", "no-worker", "phone-failed", "save-failed", "not-confirmed"];
  for (const f of all) {
    for (const ios of [false, true]) {
      const m = enableFailMessage(f, { ios });
      assert.ok(m && m.length > 5, `${f} 문구가 비었어요`);
      assert.match(m, /요\.$/, `${f}: 해요체로 끝나야 해요`);
      assert.ok(!/저소득|수급자|지원대상|취약계층|차상위|합니다|됩니다/.test(m), `${f}: 금지어`);
    }
  }
  assert.match(enableFailMessage("phone-failed", { ios: true }), /아이폰은 홈 화면에 추가한 씨드온에서만 켤 수 있어요/);
  assert.match(enableFailMessage("save-failed"), /저장하지 못했어요.*다시 눌러 주세요/);
});

test("[12-09] 화면은 서버 저장을 다시 확인했을 때만 「켜졌어요」를 보여 준다", () => {
  const ui = readFileSync(new URL("../app/mypage/notifications/PushSettings.tsx", import.meta.url), "utf8");
  assert.match(ui, /r === "on" \? \(on === true \? "on" : "not-confirmed"\)/);
  assert.match(ui, /enableFailMessage\(enableResult/);
});

test("[12-09] 켜기는 허용 질문을 로그인 확인보다 먼저 하고(아이폰), 준비 끝난 서비스워커(ready)로 구독한다", () => {
  const enable = CLIENT.slice(CLIENT.indexOf("export async function enablePush"), CLIENT.indexOf("async function removeOnServer"));
  assert.ok(enable.indexOf("requestPermission") < enable.indexOf("getSession"), "허용 질문 전에 기다리는 일을 하고 있어요");
  assert.ok(!/return "failed"/.test(enable), "이유 없는 failed를 돌려주고 있어요");
  const reg = CLIENT.slice(CLIENT.indexOf("async function registration"), CLIENT.indexOf("export async function currentSubscription"));
  assert.ok(!/if \(existing\) return existing/.test(reg), "준비 안 된 서비스워커를 그대로 쓰고 있어요");
  assert.match(reg, /navigator\.serviceWorker\.ready/);
});
