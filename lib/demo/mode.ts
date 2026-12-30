/**
 * 「시연 전용」 스위치. 켜지면 사이트 전체가 /demo만 보여 준다 — 실제 공고·로그인·관리자는 열리지 않는다.
 *  - 이 브랜치의 Vercel 미리보기: 저절로 켜진다
 *  - 그 밖(운영 주소·다른 미리보기): SEEDON_DEMO_ONLY=1 일 때만 켜진다
 * 다른 파일을 불러오지 않는다(미들웨어와 시험이 같이 쓴다).
 */
export const DEMO_BRANCH = "kisse1532-afk/seedon-demo-v2";

type Env = { SEEDON_DEMO_ONLY?: string; VERCEL_GIT_COMMIT_REF?: string };
// 미들웨어 빌드는 process.env를 이름까지 적어야 확실히 읽는다
const current = (): Env => ({ SEEDON_DEMO_ONLY: process.env.SEEDON_DEMO_ONLY, VERCEL_GIT_COMMIT_REF: process.env.VERCEL_GIT_COMMIT_REF });

export function isDemoOnly(env: Env = current()): boolean {
  return env.SEEDON_DEMO_ONLY === "1" || env.VERCEL_GIT_COMMIT_REF === DEMO_BRANCH;
}

const OPEN = /^\/(demo|_next|brand|icons|og|offline|opengraph-image)(\/|$)/;
const OPEN_FILES = ["/sw.js", "/manifest.webmanifest", "/favicon.ico", "/robots.txt"];

/** 시연 전용일 때 이 주소를 어떻게 할지. 목록에 없는 주소는 전부 /demo로 보낸다(새 화면이 생겨도 새지 않게). */
export function demoRoute(pathname: string): "pass" | "block" | "redirect" {
  if (OPEN.test(pathname) || OPEN_FILES.includes(pathname)) return "pass";
  if (pathname === "/api" || pathname.startsWith("/api/") || pathname === "/sitemap.xml") return "block";
  return "redirect";
}
