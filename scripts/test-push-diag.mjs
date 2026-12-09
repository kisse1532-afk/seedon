// 휴대폰 알림 켜기 진단 시험 — `node --test scripts/test-push-diag.mjs`
//  폰이 보낸 진단에서 허용한 칸만 남는지(계정 id·구독 주소·키가 로그에 새지 않는지),
//  2KB 제한·분당 제한, UA에서 iOS 버전 읽기, 화면·클라이언트가 실제로 진단을 보내는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PUSH_DIAG_FIELDS,
  PUSH_DIAG_MAX_BYTES,
  cleanErrMsg,
  iosFromUa,
  makeMinuteLimiter,
  pushDiagLogLine,
  sanitizePushDiag,
} from "../lib/push-diag.ts";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const ROUTE = read("../app/api/push/diag/route.ts");
const CLIENT = read("../lib/push-client.ts");
const UI = read("../app/mypage/notifications/PushSettings.tsx");

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

const good = {
  reason: "no-worker",
  step: "worker",
  ios: true,
  iosVersion: "17.4.1",
  standalone: true,
  permission: "granted",
  pushManager: true,
  sw: "waiting",
  httpStatus: null,
  errName: "Error",
  errMsg: "service worker timeout",
  at: "2026-12-09T10:00:00.000Z",
};

test("iOS 버전은 UA에서 읽는다", () => {
  assert.deepEqual(iosFromUa(IPHONE), { ios: true, iosVersion: "17.4.1" });
  assert.deepEqual(iosFromUa(IPAD_DESKTOP, 5), { ios: true, iosVersion: "18.1" });
  assert.deepEqual(iosFromUa(IPAD_DESKTOP, 0), { ios: false, iosVersion: null });
  assert.deepEqual(iosFromUa(ANDROID), { ios: false, iosVersion: null });
});

test("정상 진단은 그대로 남는다", () => {
  assert.deepEqual(sanitizePushDiag(good), good);
  assert.equal(sanitizePushDiag({ ...good, reason: "ok", step: "confirm" })?.reason, "ok");
});

test("모르는 칸(계정 id·이메일·구독 주소·키)은 버린다", () => {
  const leaky = {
    ...good,
    userId: "8f1c2b9e-0000-4000-8000-000000000000",
    email: "kid@example.com",
    endpoint: "https://web.push.apple.com/QAbc",
    keys: { p256dh: "BPxx", auth: "yy" },
    subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/abc" },
  };
  const d = sanitizePushDiag(leaky);
  assert.deepEqual(Object.keys(d).sort(), [...PUSH_DIAG_FIELDS].sort());
  const line = pushDiagLogLine(d);
  for (const bad of ["8f1c2b9e", "kid@example.com", "web.push.apple.com", "BPxx", "fcm.googleapis.com"]) {
    assert.ok(!line.includes(bad), `로그에 ${bad}가 새면 안 됨`);
  }
});

test("오류 메시지: 200자, 주소·이메일은 가린다", () => {
  assert.equal(cleanErrMsg("x".repeat(500)).length, 200);
  assert.equal(cleanErrMsg("failed at https://web.push.apple.com/QAbc now"), "failed at [url] now");
  assert.equal(cleanErrMsg("user kid@example.com"), "user [email]");
  assert.equal(cleanErrMsg(42), null);
  const d = sanitizePushDiag({ ...good, errMsg: "push https://web.push.apple.com/secret" });
  assert.ok(!pushDiagLogLine(d).includes("secret"));
});

test("형식이 틀리면 거절하고, 칸 값도 정해진 것만", () => {
  assert.equal(sanitizePushDiag(null), null);
  assert.equal(sanitizePushDiag([]), null);
  assert.equal(sanitizePushDiag({ ...good, reason: "whatever" }), null);
  const d = sanitizePushDiag({
    ...good,
    step: "<script>",
    iosVersion: "abc",
    permission: "maybe",
    sw: "x",
    httpStatus: 9999,
    errName: "a b c",
    at: "not a date",
    ios: "yes",
  });
  assert.equal(d.step, null);
  assert.equal(d.iosVersion, null);
  assert.equal(d.permission, "unsupported");
  assert.equal(d.sw, "none");
  assert.equal(d.httpStatus, null);
  assert.equal(d.errName, null);
  assert.equal(d.ios, false);
  assert.ok(!Number.isNaN(Date.parse(d.at)));
});

test("로그 한 줄은 [push-diag] JSON", () => {
  const line = pushDiagLogLine(sanitizePushDiag(good));
  assert.ok(line.startsWith("[push-diag] {"));
  assert.ok(!line.includes("\n"));
  assert.deepEqual(JSON.parse(line.slice("[push-diag] ".length)), good);
});

test("분당 제한은 전체 개수만 센다", () => {
  let t = 0;
  const allow = makeMinuteLimiter(3, () => t);
  assert.deepEqual([allow(), allow(), allow(), allow()], [true, true, true, false]);
  t = 60_000;
  assert.equal(allow(), true);
});

test("서버 경로: 2KB 제한, 로그인 불필요, DB 저장 없음, 204", () => {
  assert.equal(PUSH_DIAG_MAX_BYTES, 2048);
  assert.match(ROUTE, /PUSH_DIAG_MAX_BYTES/);
  assert.match(ROUTE, /status: 413/);
  assert.match(ROUTE, /status: 204/);
  assert.match(ROUTE, /sanitizePushDiag/);
  assert.doesNotMatch(ROUTE, /supabase|\.from\(|pushRequest|authorization/i);
  assert.doesNotMatch(ROUTE, /x-forwarded-for|request\.ip/i);
});

test("클라이언트: 진단에 계정·구독 주소를 담지 않는다", () => {
  const fn = CLIENT.slice(CLIENT.indexOf("export async function sendPushDiag"), CLIENT.indexOf("export async function enablePush"));
  assert.ok(fn.includes('"/api/push/diag"'));
  assert.doesNotMatch(fn, /userId|user\.id|endpoint|toJSON|access_token|authorization|email/);
});

test("화면: 켜기 결과마다(성공 ok 포함) 진단을 보낸다", () => {
  const turnOn = UI.slice(UI.indexOf("async function turnOn"), UI.indexOf("async function turnOff"));
  assert.match(turnOn, /sendPushDiag\(/);
  assert.match(turnOn, /"ok"/);
  assert.match(turnOn, /"exception"/);
});
