import { emergencyContacts } from "@/lib/data";

/**
 * 오프라인 안내 화면 — 인터넷이 끊겼을 때 서비스워커(public/sw.js)가 대신 보여 준다.
 *
 * 왜 보통 페이지(page.tsx)가 아니라 HTML 한 장인가:
 * 보통 페이지는 따로 받아 오는 스타일·스크립트 파일이 있어야 제대로 보이는데,
 * 인터넷이 끊기면 그걸 못 받는다. 그래서 글꼴·색·그림을 전부 이 한 장 안에 넣었다.
 *
 * 긴급 전화번호를 같이 넣는다. 인터넷이 없어도 전화는 걸린다.
 * 번호는 lib/data.ts 한 곳에서 가져온다 — 여기 따로 적으면 반드시 어긋난다(푸터에서 실제로 그랬다).
 */
export const dynamic = "force-static";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function GET() {
  const phones = emergencyContacts
    .map(
      (c) =>
        `<li><a href="tel:${esc(c.number.replace(/[^0-9]/g, ""))}"><b>${esc(c.number)}</b><span>${esc(c.name)}</span></a></li>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#37562F">
<meta name="robots" content="noindex">
<title>인터넷 연결을 확인해 주세요 | 씨드온</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; background: #FAF6EE; color: #576351;
    font-family: Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 32px 16px calc(32px + env(safe-area-inset-bottom));
    text-align: center; line-height: 1.6;
  }
  main { width: 100%; max-width: 360px; }
  svg { width: 72px; height: auto; margin-bottom: 20px; }
  h1 { color: #487A4E; font-size: 22px; font-weight: 700; margin: 0 0 8px; }
  p { margin: 0 0 24px; font-size: 15px; }
  button {
    width: 100%; border: 0; border-radius: 16px; padding: 16px; font: inherit; font-size: 15px;
    font-weight: 700; color: #fff; background: #17916A; cursor: pointer;
  }
  h2 { font-size: 13px; font-weight: 600; color: #7B8C72; margin: 32px 0 10px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  li a {
    display: flex; flex-direction: column; gap: 2px; padding: 12px 8px; border-radius: 14px;
    background: #fff; border: 1px solid #E7DFD0; color: #487A4E; text-decoration: none; font-size: 12px;
  }
  li b { font-size: 16px; color: #17916A; }
</style>
</head>
<body>
<main>
  <svg viewBox="0 -3 99 67" aria-hidden="true">
    <rect x="2" y="20" width="76" height="44" rx="22" fill="#2BBE8C"/>
    <path d="M68 21 A24 24 0 0 1 92 2 A24 24 0 0 1 68 21 Z" fill="#72CF5E" transform="translate(3,-3)"/>
    <circle cx="56" cy="42" r="15" fill="#FAF6EE"/>
  </svg>
  <h1>인터넷 연결을 확인해 주세요</h1>
  <p>지금은 인터넷이 안 돼서 씨드온을 열 수 없어요.<br>와이파이나 데이터를 켠 다음 다시 눌러 주세요.</p>
  <button type="button" onclick="location.reload()">다시 열기</button>
  <h2>급할 땐 인터넷 없이도 전화할 수 있어요</h2>
  <ul>${phones}</ul>
</main>
<script>window.addEventListener("online", function () { location.reload(); });</script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
