#!/usr/bin/env node
/**
 * 홈 화면 아이콘 만들기 — `node scripts/make-app-icons.mjs`
 *
 * 원본: public/brand/logo/seedon-appicon.svg (브랜드 에셋 v1.0의 앱 아이콘)
 * 결과: public/icons/ 아래 PNG 네 장
 *
 *  - icon-192.png / icon-512.png : 안드로이드 기본 아이콘. 원본 그대로(모서리 둥근 판)
 *  - icon-maskable-512.png       : 안드로이드가 동그라미·물방울 모양으로 잘라 쓰는 판.
 *                                  모서리를 둥글리지 않고 초록을 끝까지 채운다.
 *                                  안 그러면 잘린 자리에 흰 테두리가 남는다
 *  - apple-icon-180.png          : 아이폰 홈 화면. 아이폰은 투명한 곳을 검게 칠하므로
 *                                  역시 모서리를 둥글리지 않는다(둥글리기는 아이폰이 한다)
 *
 * 잎 간격만 앱 안 로고와 같게 띄우고(아래 설명), 나머지 그림은 원본과 같다.
 */
import { readFileSync, mkdirSync } from "node:fs";
import sharp from "sharp";

const original = readFileSync(new URL("../public/brand/logo/seedon-appicon.svg", import.meta.url), "utf8");
// 잎을 위·오른쪽으로 3만큼 띄운다(BRAND.md 「잎 간격」 B안, 2026.08.16 로드 결정).
// 홈 화면 아이콘은 작게 보여서 원본 간격이면 잎과 스위치가 붙어 보인다. 앱 안 로고(Logo.tsx)와 같게 맞춘다.
const src = original.replace('<path d="M68 21', '<path transform="translate(3,-3)" d="M68 21');
if (src === original) throw new Error("원본 SVG 모양이 바뀌었어요. 이 스크립트의 바꾸기 규칙을 고쳐 주세요.");
// 모서리를 둥글리지 않은 판 (maskable·아이폰용)
const square = src.replace(/<rect width="512" height="512" rx="128"/, '<rect width="512" height="512"');
if (square === src) throw new Error("원본 SVG 모양이 바뀌었어요. 이 스크립트의 바꾸기 규칙을 고쳐 주세요.");

const out = new URL("../public/icons/", import.meta.url);
mkdirSync(out, { recursive: true });

const jobs = [
  ["icon-192.png", src, 192],
  ["icon-512.png", src, 512],
  ["icon-maskable-512.png", square, 512],
  ["apple-icon-180.png", square, 180],
];
for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(new URL(name, out).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  console.log("만듦:", name, `${size}px`);
}
