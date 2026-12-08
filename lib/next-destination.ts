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

/** 앱 안의 경로만 받는다. 바깥 주소를 그대로 넣어두면 로그인 직후 남의 사이트로 튕길 수 있다. */
export function rememberNext(path: string): void {
  if (typeof window === "undefined") return;
  if (!path.startsWith("/") || path.startsWith("//")) return;
  sessionStorage.setItem(KEY, path);
}

/** 꺼내면서 지운다. 한 번 쓰고 남아 있으면 다음 로그인 때 엉뚱한 데로 간다. */
export function takeNext(fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const saved = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return saved && saved.startsWith("/") && !saved.startsWith("//") ? saved : fallback;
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
