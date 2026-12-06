#!/usr/bin/env node
/**
 * 로컬 시험: 내 브라우저 한 곳에 빈 알림을 한 번 보내 본다 (조각 5). 운영 DB를 쓰지 않는다.
 *
 *   node --env-file=.env.local scripts/push-try.mjs <구독정보.json>
 *
 * 구독정보.json = 브라우저에서 (await navigator.serviceWorker.ready).pushManager.getSubscription()의
 * toJSON() 결과. 실제 운영 발송은 하루 작업(lib/web-push-server.ts)만 한다.
 */
import { readFileSync } from "node:fs";
import { buildEmptyPushRequest } from "../lib/web-push-request.ts";
import { isAllowedPushEndpoint } from "../lib/web-push.ts";

const file = process.argv[2];
if (!file) {
  console.log("구독 정보 파일을 주세요. 예: node --env-file=.env.local scripts/push-try.mjs sub.json");
  process.exit(1);
}
const sub = JSON.parse(readFileSync(file, "utf8"));
if (!isAllowedPushEndpoint(sub.endpoint)) {
  console.log("알림 중계 서버 주소가 아니에요.");
  process.exit(1);
}
const keys = {
  publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
  privateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  subject: process.env.VAPID_SUBJECT || "https://seedon.vercel.app",
};
if (!keys.publicKey || !keys.privateKey) {
  console.log("VAPID 열쇠가 없어요. 먼저 node scripts/make-vapid-keys.mjs");
  process.exit(1);
}
const req = buildEmptyPushRequest(sub.endpoint, keys);
const res = await fetch(req.url, { method: req.method, headers: req.headers });
console.log(`중계 서버 답: ${res.status} ${res.statusText} (${new URL(sub.endpoint).host})`);
process.exit(res.ok ? 0 : 1);
