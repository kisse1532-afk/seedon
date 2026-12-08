#!/usr/bin/env node
/**
 * 로컬 시험: 내 브라우저 한 곳에 빈 알림을 한 번 보내 본다 (조각 5).
 *
 *   node --env-file=.env.local scripts/push-try.mjs <구독정보.json>
 *
 * 시범 기간 규칙(2026-12-08): 받는 쪽을 **사람이 입력한 학생 id로 정하지 않는다.**
 * 구독정보.json 의 주소가 DB(push_subscriptions)에서 지금 누구 것인지를 보고, 그 주인이
 * PUSH_ALLOWED_USER_IDS 에 있을 때만 보낸다. 예약 작업·/api/push/test 와 같은 함수
 * (lib/web-push-guard.ts)로 확인한다. 목록이 비어 있으면 아무에게도 안 보낸다.
 * 그래서 먼저 그 브라우저에서 테스트 계정으로 로그인해 알림을 켜 둬야 한다(주소가 DB에 있어야 함).
 * DB는 읽기만 한다(주인 확인). 쓰거나 지우지 않는다.
 *
 * 필요한 값: WEB_PUSH_ENABLED=1, VAPID 열쇠, PUSH_ALLOWED_USER_IDS,
 *           NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *
 * 구독정보.json = 브라우저에서 (await navigator.serviceWorker.ready).pushManager.getSubscription()의
 * toJSON() 결과. 실제 운영 발송은 하루 작업(lib/web-push-server.ts)만 한다.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { buildEmptyPushRequest } from "../lib/web-push-request.ts";
import { isAllowedPushEndpoint, parseAllowedUserIds } from "../lib/web-push.ts";
import { sendIfOwnerAllowed } from "../lib/web-push-guard.ts";

function stop(msg) {
  console.log(msg);
  process.exit(1);
}

const file = process.argv[2];
if (!file) stop("구독 정보 파일을 주세요. 예: node --env-file=.env.local scripts/push-try.mjs sub.json");
if (process.env.WEB_PUSH_ENABLED !== "1") stop("WEB_PUSH_ENABLED=1 이 아니라서 안 보내요(서버 발송과 같은 스위치).");
const allowed = parseAllowedUserIds(process.env.PUSH_ALLOWED_USER_IDS);
if (!allowed.size) stop("PUSH_ALLOWED_USER_IDS가 비어 있어 아무에게도 안 보내요.");

let endpoint;
try {
  endpoint = JSON.parse(readFileSync(file, "utf8"))?.endpoint;
} catch {
  stop("구독 정보 파일을 읽지 못했어요.");
}
if (!isAllowedPushEndpoint(endpoint)) stop("알림 중계 서버 주소가 아니에요.");

const keys = {
  publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  privateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  subject: process.env.VAPID_SUBJECT || "https://seedon.vercel.app",
};
if (!keys.publicKey || !keys.privateKey) stop("VAPID 열쇠가 없어요. 먼저 node scripts/make-vapid-keys.mjs");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secret) stop("주소의 주인을 확인할 DB 열쇠(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)가 없어요.");
const db = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const r = await sendIfOwnerAllowed(db, endpoint, allowed, async () => {
  const req = buildEmptyPushRequest(endpoint, keys);
  return fetch(req.url, { method: req.method, headers: req.headers, signal: AbortSignal.timeout(10_000) });
});
if (!r.sent) {
  stop(
    r.reason === "check-failed"
      ? "주소의 주인을 확인하지 못해서 안 보냈어요."
      : "이 주소의 지금 주인이 허용 목록에 없어서(또는 DB에 없는 주소라서) 안 보냈어요.",
  );
}
// 중계 서버가 준 문구는 그대로 찍지 않고 숫자 상태만
console.log(`중계 서버 답: ${r.result.status}`);
process.exit(r.result.ok ? 0 : 1);
