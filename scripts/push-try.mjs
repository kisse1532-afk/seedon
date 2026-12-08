#!/usr/bin/env node
/**
 * 로컬 시험: 내 브라우저 한 곳에 빈 알림을 한 번 보내 본다 (조각 5). 운영 DB를 쓰지 않는다.
 *
 *   node --env-file=.env.local scripts/push-try.mjs <구독정보.json> <학생 id>
 *
 * 시범 기간 규칙(2026-12-08): <학생 id>가 PUSH_ALLOWED_USER_IDS 에 있어야만 보낸다.
 * 목록이 비어 있으면 아무에게도 안 보낸다(예약 작업과 같은 검사, lib/web-push.ts).
 *
 * 구독정보.json = 브라우저에서 (await navigator.serviceWorker.ready).pushManager.getSubscription()의
 * toJSON() 결과. 실제 운영 발송은 하루 작업(lib/web-push-server.ts)만 한다.
 */
import { readFileSync } from "node:fs";
import { buildEmptyPushRequest } from "../lib/web-push-request.ts";
import { allowedPushTargets, isAllowedPushEndpoint, parseAllowedUserIds } from "../lib/web-push.ts";

const file = process.argv[2];
const userId = process.argv[3];
if (!file || !userId) {
  console.log("구독 정보 파일과 학생 id를 주세요. 예: node --env-file=.env.local scripts/push-try.mjs sub.json <학생 id>");
  process.exit(1);
}
const { targets, noAllowlist } = allowedPushTargets([userId], parseAllowedUserIds(process.env.PUSH_ALLOWED_USER_IDS));
if (noAllowlist || !targets.length) {
  console.log(noAllowlist ? "PUSH_ALLOWED_USER_IDS가 비어 있어 아무에게도 안 보내요." : "이 학생 id는 허용 목록에 없어서 안 보내요.");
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
