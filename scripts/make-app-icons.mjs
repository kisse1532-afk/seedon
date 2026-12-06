#!/usr/bin/env node
/**
 * 홈 화면 아이콘·파비콘 만들기 — `node scripts/make-app-icons.mjs`
 *
 * 원본: public/brand/logo/seedon-mark.svg (2026.12.06 로드가 고른 최종 로고의 그림 부분)
 * 바탕: 숲 초록 #1F3A24. 크림 바탕보다 또렷하다 — 크림 위에선 연두 잎(#8BC34A)이
 *       바탕과 거의 같은 밝기라 작은 아이콘에서 잎이 흐려진다. 짙은 초록 위에는
 *       로고의 「짙은 띠용」 색(스위치 #2FB98A, 잎 #A5D66B)을 쓴다. 잎맥은 항상 흰색.
 *
 * 결과
 *  - public/icons/icon-192.png · icon-512.png : 안드로이드 기본(모서리 둥근 판)
 *  - public/icons/icon-maskable-512.png       : 안드로이드가 동그라미·물방울로 잘라 쓰는 판.
 *        바탕을 끝까지 채우고, 그림은 가운데 지름 80% 원(안전 영역) 안에 들어가게 줄인다
 *  - public/icons/apple-icon-180.png          : 아이폰. 투명한 곳을 검게 칠하므로 모서리를
 *        둥글리지 않는다(둥글리기는 아이폰이 한다)
 *  - public/brand/favicon.png (64px), public/brand/logo/seedon-appicon-final.svg,
 *    app/favicon.ico (16·32·48px) : 브라우저 탭 아이콘
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const BG = "#1F3A24";
const root = new URL("../", import.meta.url);
const path = (p) => fileURLToPath(new URL(p, root));

// 원본 그림을 그대로 읽어 색만 짙은 띠용으로 바꾼다(모양·잎맥 굵기는 원본 그대로).
const mark = readFileSync(path("public/brand/logo/seedon-mark.svg"), "utf8");
const inner = mark.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
const shapes = inner.replace('fill="#007A52"', 'fill="#2FB98A"').replace('fill="#8BC34A"', 'fill="#A5D66B"');
if (shapes === inner || !shapes.includes('stroke="#FFFFFF"')) {
  throw new Error("seedon-mark.svg 모양이 바뀌었어요. 이 스크립트의 바꾸기 규칙을 고쳐 주세요.");
}

// 그림이 실제로 차지하는 칸: x 0..82, y 4..66 (가운데 41, 35)
const MARK = { cx: 41, cy: 35, w: 82, h: 62 };

/** size 정사각형 안에 그림 폭이 size × widthRatio가 되게 가운데 둔 SVG */
function iconSvg(size, widthRatio, rounded) {
  const s = (size * widthRatio) / MARK.w;
  const tx = size / 2 - MARK.cx * s;
  const ty = size / 2 - MARK.cy * s;
  const rx = rounded ? ` rx="${size * 0.25}"` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
    `<rect width="${size}" height="${size}"${rx} fill="${BG}"/>` +
    `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${s.toFixed(4)})">${shapes}</g></svg>`
  );
}

// maskable 안전 영역: 가운데 지름 80% 원. 그림 대각선(약 103)이 그 원의 90%를 넘지 않게.
const diag = Math.hypot(MARK.w, MARK.h);
const MASKABLE_RATIO = (0.8 * 0.9 * MARK.w) / diag; // ≈ 0.57

const png = (svg, size) => sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toBuffer();

mkdirSync(path("public/icons/"), { recursive: true });
const jobs = [
  ["public/icons/icon-192.png", iconSvg(512, 0.64, true), 192],
  ["public/icons/icon-512.png", iconSvg(512, 0.64, true), 512],
  ["public/icons/icon-maskable-512.png", iconSvg(512, MASKABLE_RATIO, false), 512],
  ["public/icons/apple-icon-180.png", iconSvg(512, 0.62, false), 180],
  ["public/brand/favicon.png", iconSvg(512, 0.78, true), 64],
];
for (const [file, svg, size] of jobs) {
  writeFileSync(path(file), await png(svg, size));
  console.log("만듦:", file, `${size}px`);
}

// 탭 아이콘 SVG (선명한 화면용)
writeFileSync(path("public/brand/logo/seedon-appicon-final.svg"), iconSvg(512, 0.78, true) + "\n");
console.log("만듦: public/brand/logo/seedon-appicon-final.svg");

// favicon.ico — PNG를 그대로 담는 ICO(모든 최신 브라우저가 읽는다)
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map((n) => png(iconSvg(512, 0.82, true), n)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((n, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(n, e);
  header.writeUInt8(n, e + 1);
  header.writeUInt16LE(1, e + 4); // planes
  header.writeUInt16LE(32, e + 6); // bpp
  header.writeUInt32LE(pngs[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
writeFileSync(path("app/favicon.ico"), Buffer.concat([header, ...pngs]));
console.log("만듦: app/favicon.ico (16·32·48px)");
