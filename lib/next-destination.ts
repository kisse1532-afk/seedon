/**
 * 로그인하러 보내기 전에 "원래 가려던 곳"을 기억해둔다.
 *
 * 이게 없으면 북마크를 보려다 로그인한 사람이 마이페이지에 떨어진다. 자기가
 * 뭘 하려고 했는지 다시 찾아 들어가야 하고, 그 한 단계에서 그냥 나가버린다.
 *
 * 주소창(?next=)이 아니라 브라우저 임시 저장소를 쓴다. 로그인은 이메일 입력 →
 * 약관 → 완료처럼 화면을 여러 번 거치는데, 그 전부에 파라미터를 손으로 이어
 * 붙이면 한 군데만 빠뜨려도 조용히 사라진다. 탭을 닫으면 같이 지워진다.
 */
const KEY = "seedon_next";

/**
 * 앱 안의 경로인지 확인하고, 맞으면 정리한 경로(경로+?+#)를, 아니면 null을 돌려준다.
 *
 * 예전엔 "/"로 시작하고 "//"로 시작하지 않는지만 봤다. 그런데 "/\evil.com"처럼 브라우저가
 * 주소로 풀면 남의 사이트가 되는 모양이 있다(검사 #130 P2). 그래서 실제로 주소를 풀어 보고
 * 출처(origin)가 그대로인지 확인한다. 바깥 주소를 그대로 넣어두면 로그인 직후 남의 사이트로 튕길 수 있다.
 */
export function safeNextPath(path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return null;
  // 역슬래시·제어 문자(줄바꿈·탭 등)는 브라우저마다 다르게 풀려서 아예 받지 않는다
  if (path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path)) return null;
  const base = "https://seedon.invalid";
  let u: URL;
  try {
    u = new URL(path, base);
  } catch {
    return null;
  }
  if (u.origin !== base) return null;
  // 점 경로를 풀고 나면 "/.//evil.com", "/a/..//evil.com" 같은 것이 "//evil.com"이 된다.
  // 그대로 돌려주면 브라우저는 그걸 남의 사이트 주소로 읽는다(검사 #131 P1). 풀린 뒤의 모양을 다시 본다.
  if (u.pathname.startsWith("//") || u.pathname.startsWith("/\\")) return null;
  const out = u.pathname + u.search + u.hash;
  // 마지막으로 결과 글자 자체도 확인한다: "/" 하나로 시작하고 두 번째 글자가 "/"·"\\"가 아니어야 한다.
  if (out[0] !== "/" || out[1] === "/" || out[1] === "\\") return null;
  return out;
}

export function rememberNext(path: string): void {
  if (typeof window === "undefined") return;
  const safe = safeNextPath(path);
  if (!safe) return;
  try {
    sessionStorage.setItem(KEY, safe);
  } catch {
    /* 저장소를 못 쓰면 기억만 포기한다 */
  }
}

/** 꺼내면서 지운다. 한 번 쓰고 남아 있으면 다음 로그인 때 엉뚱한 데로 간다. */
export function takeNext(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  let saved: string | null = null;
  try {
    saved = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {
    return fallback;
  }
  return safeNextPath(saved) ?? fallback;
}

/** 청소년 본인 계정만 쓰는 화면(맞춤 목록·맞춤 설정). 알림함(/alerts/inbox)은 누구나 쓴다. */
function isStudentOnly(path: string): boolean {
  // 끝 슬래시("/alerts/", "/alerts/settings//")도 같은 화면이다 (검사 #131 P2)
  const p = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return p === "/alerts" || p === "/alerts/settings";
}

/**
 * 로그인·가입을 마친 뒤 실제로 보낼 곳 (검사 #130 P2).
 * 기억해 둔 곳이 있으면 거기로 가되, 선생님·보호자 계정이 학생 전용 화면을 기억해 두었으면
 * (공고 목록의 「가입·로그인」 배너가 맞춤 설정을 기억한다) 계정 유형 기본 화면으로 보낸다.
 * 학생용 차단 안내를 한 번 거쳐 가게 하지 않으려는 것이다.
 */
export function resolveAfterLogin(saved: string | null | undefined, role: string | null | undefined, justSignedUp: boolean): string {
  const safe = safeNextPath(saved);
  if (safe && !(role !== "youth" && isStudentOnly(safe))) return safe;
  return homeAfterLogin(role, justSignedUp);
}

/**
 * 로그인·가입을 마친 뒤 「원래 가려던 곳」이 없을 때 보낼 곳 (2026-12-08 학생 한 흐름).
 *
 * 예전엔 누구든 마이페이지에 떨어졌다. 막 가입한 학생은 거기서 무엇을 눌러야 할지 몰라,
 * 「학년·지역 고르기 → 나에게 맞는 공고」로 이어지지 않았다.
 *  - 막 가입한 청소년: 맞춤 설정(학년·지역·관심 분야)으로 — 다음에 할 일이 바로 그거다
 *  - 다시 로그인한 청소년: 나에게 맞는 공고로 — 설정이 없으면 그 화면이 설정하러 가는 길을 준다
 *  - 어른(선생님·보호자)·모름: 지금처럼 마이페이지
 */
export function homeAfterLogin(role: string | null | undefined, justSignedUp: boolean): string {
  if (role !== "youth") return "/mypage";
  return justSignedUp ? "/alerts/settings" : "/alerts";
}

/** 로그인 끝 화면의 버튼 문구. 어디로 가는지 버튼이 말해야 눌러 본다. */
export function nextButtonLabel(path: string): string {
  if (path === "/alerts/settings") return "내 학년·지역 고르러 가기";
  if (path === "/alerts") return "나에게 맞는 공고 보기";
  if (path === "/mypage") return "내 정보로 가기";
  return "하던 것 이어서 하기";
}
