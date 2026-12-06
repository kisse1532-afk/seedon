#!/usr/bin/env node
/**
 * 휴대폰 알림 배지 만들기 — `node scripts/make-push-badge.mjs`
 *
 * 배지 = 안드로이드 상태 표시줄·알림 머리에 뜨는 작은 아이콘. 안드로이드는 이 그림의
 * **색은 버리고 모양(투명하지 않은 곳)만** 흰색으로 칠한다. 그래서 컬러 앱 아이콘을 주면
 * 네모 덩어리로 뭉개진다.
 *
 * 그래서 새 로고(스위치 + 잎, public/brand/logo/seedon-mark.svg와 같은 좌표)를 한 색 실루엣으로 그린다.
 *  - 스위치 안 동그라미는 **구멍(투명)** 으로 뚫는다. 흰 판 위에 흰 동그라미를 칠하면
 *    안 보이거나, 다른 색으로 칠하면 로고와 반대 색으로 뒤집혀 보인다(2026.12.07 로드 지적).
 *  - 잎맥(가는 사선)은 24px 크기에서 티끌로만 보여서 넣지 않는다. 잎은 꽉 찬 모양.
 *
 * 결과: public/icons/badge-96.png (투명 바탕 + 흰 실루엣, 96×96)
 */
import sharp from "sharp";

// seedon-mark.svg의 그림 범위(x 0~82, y 4~66)를 96칸 정사각형 한가운데에 놓는다
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-9 -15 100 100" width="96" height="96">
  <defs><mask id="hole"><rect x="-9" y="-15" width="100" height="100" fill="#fff"/><circle cx="58" cy="44" r="14" fill="#000"/></mask></defs>
  <rect x="0" y="22" width="80" height="44" rx="22" fill="#fff" mask="url(#hole)"/>
  <path d="M66 22 Q66 6 82 4 Q82 20 66 22 Z" fill="#fff"/>
</svg>`;

const out = new URL("../public/icons/badge-96.png", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
await sharp(Buffer.from(svg), { density: 300 }).resize(96, 96).png().toFile(decodeURIComponent(out));
console.log("만듦: badge-96.png 96px");
