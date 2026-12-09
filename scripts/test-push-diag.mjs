// 휴대폰 알림 켜기 진단 시험 — `node --test scripts/test-push-diag.mjs`
//  폰이 보낸 진단에서 허용한 칸만 남는지(계정 id·구독 주소·키가 로그에 새지 않는지),
//  2KB 제한·분당 제한, UA에서 iOS 버전 읽기, 화면·클라이언트가 실제로 진단을 보내는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PUSH_DIAG_FIELDS,
  PUSH_DIAG_MAX_BYTES,
  PUSH_DIAG_UNTIL,
  cleanErrMsg,
  iosFromUa,
  isSameOriginDiag,
  makeMinuteLimiter,
  pushDiagOpen,
  readCapped,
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

test("시험 기간: 2026-12-24 한국 시간 하루 끝까지만 연다", () => {
  assert.equal(PUSH_DIAG_UNTIL, Date.parse("2026-12-24T15:00:00Z"));
  assert.equal(pushDiagOpen(Date.parse("2026-12-24T23:59:00+09:00")), true);
  assert.equal(pushDiagOpen(Date.parse("2026-12-25T00:00:00+09:00")), false);
  assert.equal(pushDiagOpen(Date.parse("2027-01-01T00:00:00+09:00")), false);
});

test("같은 출처만 받는다", () => {
  const h = (o) => new Headers(o);
  assert.equal(isSameOriginDiag(h({ origin: "https://seedon.kr", host: "seedon.kr", "sec-fetch-site": "same-origin" })), true);
  assert.equal(isSameOriginDiag(h({ origin: "https://seedon.kr", host: "seedon.kr" })), true);
  assert.equal(isSameOriginDiag(h({ origin: "https://seedon.kr", host: "x", "x-forwarded-host": "seedon.kr" })), true);
  assert.equal(isSameOriginDiag(h({ origin: "https://evil.example", host: "seedon.kr" })), false);
  assert.equal(isSameOriginDiag(h({ origin: "https://seedon.kr", host: "seedon.kr", "sec-fetch-site": "cross-site" })), false);
  assert.equal(isSameOriginDiag(h({ host: "seedon.kr" })), false, "Origin 없으면 버림");
  assert.equal(isSameOriginDiag(h({ origin: "null", host: "seedon.kr" })), false);
});

test("본문은 2KB까지만 읽는다", async () => {
  const stream = (parts) =>
    new ReadableStream({
      start(c) {
        for (const p of parts) c.enqueue(new TextEncoder().encode(p));
        c.close();
      },
    });
  assert.equal(await readCapped(stream(['{"a":', "1}"]), 2048), '{"a":1}');
  assert.equal(await readCapped(stream(["x".repeat(1500), "x".repeat(1500)]), 2048), null);
  assert.equal(await readCapped(null, 2048), null);
  // 넘는 순간 멈춘다(뒤 조각은 읽지 않음)
  let pulled = 0;
  const endless = new ReadableStream({
    pull(c) {
      pulled += 1;
      c.enqueue(new Uint8Array(1024));
    },
  });
  assert.equal(await readCapped(endless, 2048), null);
  assert.ok(pulled <= 4, `pulled ${pulled}`);
});

test("오류 메시지: UUID·IP·전화번호·긴 토큰도 가린다", () => {
  assert.equal(cleanErrMsg("user 8f1c2b9e-1234-4abc-8def-000000000000 failed"), "user [uuid] failed");
  assert.equal(cleanErrMsg("from 203.0.113.7 blocked"), "from [ip] blocked");
  assert.equal(cleanErrMsg("from 2001:db8::1 blocked"), "from [ip] blocked");
  assert.equal(cleanErrMsg("call 010-1234-5678 now"), "call [phone] now");
  assert.equal(cleanErrMsg("call 01012345678"), "call [phone]");
  assert.equal(cleanErrMsg("key BPxxxxxxxxxxxxxxxxxxxxxxxxxxxx_yy-zz end"), "key [token] end");
  assert.equal(cleanErrMsg("Registration failed - push service error"), "Registration failed - push service error");
  assert.equal(cleanErrMsg("service worker timeout"), "service worker timeout");
  assert.equal(cleanErrMsg("The operation is insecure."), "The operation is insecure.");
});

test("오류 메시지: 200자, 주소·이메일은 가린다", () => {
  assert.equal(cleanErrMsg("ab ".repeat(300)).length, 200);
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

test("서버 경로: 기간·출처·2KB 확인 뒤에만 로그, 로그인 불필요, DB 저장 없음, 늘 204", () => {
  assert.equal(PUSH_DIAG_MAX_BYTES, 2048);
  for (const need of ["pushDiagOpen()", "isSameOriginDiag(", "readCapped(", "sanitizePushDiag(", "content-length"]) {
    assert.ok(ROUTE.includes(need), need);
  }
  // 검사들이 로그보다 먼저
  const logAt = ROUTE.indexOf("console.log");
  for (const need of ["pushDiagOpen()", "isSameOriginDiag(", "readCapped("]) assert.ok(ROUTE.indexOf(need) < logAt, need);
  assert.equal(ROUTE.split("console.log").length - 1, 1, "로그는 한 줄만");
  assert.doesNotMatch(ROUTE, /status: (4|5)\d\d/);
  assert.doesNotMatch(ROUTE, /request\.(text|json|arrayBuffer)\(/);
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
