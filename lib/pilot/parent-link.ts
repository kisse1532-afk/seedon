/**
 * 부모님 도움 링크 — 서버에 아무것도 저장하지 않는 방식.
 *
 * 링크 글자(token)에는 「어느 공고」와 「언제까지 열리는지」 두 가지만 들어 있다. 학생 이름·계정·학년·
 * 맞춤 설정은 넣을 칸 자체가 없다. 공고 내용은 누구나 볼 수 있는 것이라 서명이 필요한 비밀도 없다.
 * 부모님의 체크는 부모님 폰에만 남고, 「아이에게 알리기」도 부모님이 직접 보내는 링크다.
 *
 * 다른 파일을 불러오지 않는다(화면·서버·시험이 같이 쓴다).
 */
export const PARENT_LINK_DAYS = 14;
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;

const toB64 = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));

export function makeParentToken(programId: string, today: string): string | null {
  if (!ID.test(programId)) return null;
  const until = new Date(Date.parse(today) + PARENT_LINK_DAYS * 86_400_000).toISOString().slice(0, 10);
  return toB64(`${until}|${programId}`);
}

export type ParentLink = { state: "ok"; programId: string; until: string } | { state: "ended" } | { state: "bad" };

export function readParentToken(token: string, today: string): ParentLink {
  if (!token || token.length > 220) return { state: "bad" };
  let text: string;
  try {
    text = fromB64(token);
  } catch {
    return { state: "bad" };
  }
  const m = /^(\d{4}-\d{2}-\d{2})\|(.+)$/.exec(text);
  if (!m || !ID.test(m[2]) || Number.isNaN(Date.parse(m[1]))) return { state: "bad" };
  return m[1] < today ? { state: "ended" } : { state: "ok", until: m[1], programId: m[2] };
}

/** 카톡·문자에 같이 붙는 글. 공고 이름을 넣지 않는다 — 알림 미리보기로 옆 사람이 볼 수 있다. */
export const PARENT_SHARE_TEXT = "서류 준비를 같이 해주세요. 앱을 안 깔아도 바로 열려요.";
export const PARENT_DONE_TEXT = "부탁한 서류를 준비했어. 눌러서 이어서 해봐.";
