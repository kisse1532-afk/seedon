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
  isAllowedPushEndpoint,
  parseSubscription,
  pushNotification,
  pushUiState,
  urlBase64ToUint8Array,
} from "../lib/web-push.ts";
import { PUSH_TTL_SECONDS, buildEmptyPushRequest, isGoneStatus, vapidJwt } from "../lib/web-push-request.ts";
import { SAFE_TITLES } from "../lib/deadline-alerts.ts";

const SW = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const SERVER = readFileSync(new URL("../lib/web-push-server.ts", import.meta.url), "utf8");
const CRON = readFileSync(new URL("../lib/deadline-alerts-server.ts", import.meta.url), "utf8");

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

test("구독 정보 확인: 알림 주소·열쇠만 받고 이상한 건 거절", () => {
  const good = { endpoint: FCM, expirationTime: null, keys: { p256dh: "BPa1-_x", auth: "k9_-Z" } };
  assert.deepEqual(parseSubscription(good), { endpoint: FCM, p256dh: "BPa1-_x", auth: "k9_-Z" });
  // 다른 칸(이름 등)이 같이 와도 저장할 것에는 안 들어간다
  const extra = parseSubscription({ ...good, title: "교육급여", user: "민지" });
  assert.deepEqual(Object.keys(extra).sort(), ["auth", "endpoint", "p256dh"]);
  assert.equal(parseSubscription({ ...good, endpoint: "https://evil.example/x" }), null);
  assert.equal(parseSubscription({ endpoint: FCM }), null);
  assert.equal(parseSubscription({ endpoint: FCM, keys: { p256dh: "a b", auth: "x" } }), null);
  assert.equal(parseSubscription({ endpoint: FCM, keys: { p256dh: "a".repeat(201), auth: "x" } }), null);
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
