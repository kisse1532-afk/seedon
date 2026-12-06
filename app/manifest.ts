import type { MetadataRoute } from "next";

/**
 * 웹앱 설정 — 휴대폰 「홈 화면에 추가」를 하면 이 내용대로 앱처럼 깔린다.
 * Next가 /manifest.webmanifest 주소로 내보내고, 모든 화면 <head>에 자동으로 링크를 단다.
 *
 * 왜 (2026.12.06 로드 결정): 첫 시범은 스토어 앱이 아니라 웹앱으로 한다.
 * 돈·심사가 없고, 선생님이 링크·QR 하나로 바로 나눠 줄 수 있어서다.
 *
 * - display "standalone": 주소창 없이 앱처럼 꽉 찬 화면. 시계·배터리 줄은 남긴다
 *   ("fullscreen"은 그것까지 가려서 오히려 불편하다)
 * - 색은 브랜드 에셋(public/brand/BRAND.md) 그대로: 바탕 Cream, 위쪽 줄 Dark Surface
 * - 아이콘은 scripts/make-app-icons.mjs로 만든다
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "씨드온",
    short_name: "씨드온",
    description: "몰라서 못 받던 청소년 지원을 쉬운 말로 찾아봐요.",
    lang: "ko",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FAF6EE",
    theme_color: "#37562F",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
