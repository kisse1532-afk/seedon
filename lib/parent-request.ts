/**
 * 부모님 서류 부탁 링크 — 서버·브라우저 둘 다 쓰는 규칙 (2026-12-10, 화면 1벌 시안).
 *
 * 흐름
 *   1. 학생이 공고의 「필요한 서류」에서 「부모님께 부탁하기」를 누른다.
 *   2. 서버가 추측할 수 없는 링크 글자(token)와 관리 글자(manage)를 만들어 학생 폰에 준다.
 *      DB에는 둘 다 해시만 남긴다(supabase/migrations/20261211_parent_doc_requests.sql).
 *   3. 학생이 그 링크를 자기 카톡·문자로 직접 보낸다. **씨드온은 아무것도 보내지 않는다.**
 *   4. 부모님이 링크를 열면 떼야 할 서류·어디서 떼나·어디에 내나가 한 화면에 나온다.
 *      「다 했어요」를 누르면 그 서류 키가 표에 남고, 학생 폰이 다음에 열 때 체크리스트에 더한다.
 *   5. 링크는 14일 뒤 끝나고, 학생이 언제든 끌 수 있다(manage 글자가 있어야 끈다).
 *
 * 받지 않는 것: 부모님 이름·연락처·주민등록번호, 서류 파일, 학생 계정.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다(타입만 가져온다).
 */

import type { DocItem } from "./program-docs";

export const PARENT_LINK_DAYS = 14;

/** 링크·관리 글자: 32바이트 무작위를 base64url로 → 43글자 */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const isToken = (s: unknown): s is string => typeof s === "string" && TOKEN_RE.test(s);

export const parentLinkPath = (token: string) => `/parent/${token}`;

export function expiresAtFrom(now: Date): string {
  return new Date(now.getTime() + PARENT_LINK_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/** 부모님이 준비하는 서류만 — 링크에 실을 서류 */
export function parentDocKeys(items: readonly Pick<DocItem, "key" | "who">[]): string[] {
  return items.filter((i) => i.who.includes("parent")).map((i) => i.key);
}

export type LinkRow = { expires_at: string; revoked_at: string | null };
export type LinkState = "active" | "expired" | "revoked";

export function linkState(row: LinkRow, now: Date): LinkState {
  if (row.revoked_at) return "revoked";
  const exp = Date.parse(row.expires_at);
  if (Number.isNaN(exp) || exp <= now.getTime()) return "expired";
  return "active";
}

/** 「다 했어요」 뒤의 목록. 부탁한 서류 키만 받는다(다른 키는 무시). */
export function setDone(done: readonly string[], allowed: readonly string[], key: string, on: boolean): string[] {
  if (!allowed.includes(key)) return allowed.filter((k) => done.includes(k));
  const next = new Set(done.filter((k) => allowed.includes(k)));
  if (on) next.add(key);
  else next.delete(key);
  return allowed.filter((k) => next.has(k));
}

/**
 * 부모님이 「다 했어요」 누른 서류를 학생 체크리스트에 더한다. **더하기만 한다** —
 * 부모님이 나중에 「다 했어요」를 되돌려도 학생이 직접 체크한 건 지우지 않는다.
 * 바뀐 게 없으면 null.
 */
export function mergeParentDone(checked: readonly string[], parentDone: readonly string[]): string[] | null {
  const add = parentDone.filter((k) => !checked.includes(k));
  return add.length > 0 ? [...checked, ...add] : null;
}

/** 부모님 화면은 부모님께 말하는 글이다 — 학생 화면 문장의 「부모님이 」를 뺀다.
 *  (예: 「앱이 어려우면 부모님이 주민센터에 가서 떼요」 → 「앱이 어려우면 주민센터에 가서 떼요」) */
export const toParentVoice = (s: string) => s.replace(/부모님이\s+/g, "");

/** 학생이 공유할 때 같이 가는 글. 공고 이름은 넣지 않는다(카톡 미리보기·잠금화면에 보이지 않게). */
export const SHARE_TITLE = "씨드온 서류 부탁";
export const SHARE_TEXT = "신청하려는 곳에 낼 서류를 부탁드려요. 링크를 열면 어디서 떼는지 나와요.";

/* ── 학생 폰에 기억하는 링크 (localStorage) ───────────────────── */

export const PARENT_LINKS_KEY = "seedon_parent_links_v1";
export const PARENT_LINKS_EVENT = "seedon-parent-links-change";

export type LocalLink = { token: string; manage: string; expiresAt: string };
export type LocalLinks = Record<string, LocalLink>;

export function parseLocalLinks(raw: string | null): LocalLinks {
  if (!raw) return {};
  try {
    const obj: unknown = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
    const out: LocalLinks = {};
    for (const [id, v] of Object.entries(obj as Record<string, unknown>)) {
      if (!id || id.length > 200 || !v || typeof v !== "object") continue;
      const e = v as Record<string, unknown>;
      if (!isToken(e.token) || !isToken(e.manage) || typeof e.expiresAt !== "string") continue;
      if (Number.isNaN(Date.parse(e.expiresAt))) continue;
      out[id] = { token: e.token, manage: e.manage, expiresAt: e.expiresAt };
    }
    return out;
  } catch {
    return {};
  }
}

/** 끝난 링크는 폰에서도 잊는다 */
export function dropExpired(links: LocalLinks, now: Date): LocalLinks {
  const out: LocalLinks = {};
  for (const [id, l] of Object.entries(links)) if (Date.parse(l.expiresAt) > now.getTime()) out[id] = l;
  return out;
}

/** 「12월 24일까지 열려요」 */
export function untilLabel(expiresAt: string): string {
  const d = new Date(Date.parse(expiresAt) + 9 * 60 * 60 * 1000); // KST
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일까지 열려요`;
}
