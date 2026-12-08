#!/usr/bin/env node
/**
 * 휴대폰 알림(웹 푸시)용 VAPID 열쇠 한 쌍 만들기 (조각 5).
 *
 *   node scripts/make-vapid-keys.mjs              → .env.local 에 덧붙임 (로컬 시험용)
 *   node scripts/make-vapid-keys.mjs <파일 경로>   → 그 파일에 덧붙임
 *
 * 비밀 키는 화면에 찍지 않고 파일에만 쓴다(.env* 는 저장소에 안 올라감).
 * 운영용 열쇠는 이걸로 따로 만들어 Vercel 환경 변수에 직접 붙여넣는다 — 캡처로 주고받지 않는다.
 * 열쇠를 바꾸면 그동안 켠 학생들의 알림이 끊겨서 다시 켜야 한다. 한 번 만들면 그대로 쓴다.
 */
import { generateKeyPairSync } from "node:crypto";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const out = resolve(process.argv[2] || ".env.local");
if (existsSync(out) && /VAPID_PRIVATE_KEY=/.test(readFileSync(out, "utf8"))) {
  console.log(`이미 ${out}에 VAPID 열쇠가 있어요. 바꾸려면 그 줄을 먼저 지우세요.`);
  process.exit(1);
}
const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const jwk = privateKey.export({ format: "jwk" });
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]).toString("base64url");
appendFileSync(
  out,
  `\n# 휴대폰 알림 열쇠 (scripts/make-vapid-keys.mjs, ${new Date().toISOString().slice(0, 10)})\n` +
    `NEXT_PUBLIC_VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${jwk.d}\n`,
);
console.log(`열쇠를 ${out}에 적었어요. (공개 키 앞부분: ${pub.slice(0, 12)}…) 비밀 키는 화면에 안 찍어요.`);
