/**
 * 「신청했어요」 표시 — 이 기기(브라우저)에만 저장한다.
 *
 * 공식 페이지에서 신청을 마친 학생이 스스로 눌러 두는 표시다. 서버로 보내지 않는다:
 * 몇 명이 눌렀는지 세려면 DB 표가 있어야 하는데, 그건 로드 OK가 필요한 빨간 구역이라
 * 이번 조각에서는 만들지 않았다(2026-12-06 작업 합의). 그래서 이 표시는 본인 폰에서만
 * 보이고, 씨드온 운영자도 볼 수 없다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export const APPLIED_STORAGE_KEY = "seedon_applied_v1";
export const APPLIED_CHANGE_EVENT = "seedon-applied-change";

export type AppliedMark = { id: string; at: string };

/** 저장된 글을 읽는다. 모양이 이상한 항목은 버리고, 같은 공고는 하나만 남긴다. */
export function parseApplied(raw: string | null): AppliedMark[] {
  if (!raw) return [];
  try {
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const seen = new Set<string>();
    const out: AppliedMark[] = [];
    for (const x of arr) {
      if (!x || typeof x !== "object") continue;
      const { id, at } = x as Record<string, unknown>;
      if (typeof id !== "string" || !id || id.length > 200 || seen.has(id)) continue;
      if (typeof at !== "string" || Number.isNaN(Date.parse(at))) continue;
      seen.add(id);
      out.push({ id, at });
    }
    return out;
  } catch {
    return [];
  }
}

/** 표시를 켜거나 끈 뒤의 목록 */
export function toggleApplied(list: AppliedMark[], id: string, now: string): AppliedMark[] {
  return list.some((m) => m.id === id) ? list.filter((m) => m.id !== id) : [...list, { id, at: now }];
}

/* ── 브라우저에서만 쓰는 부분 ───────────────────────── */

/** useSyncExternalStore용. 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서도 깨지지 않는다. */
export function readAppliedRaw(): string | null {
  try {
    return localStorage.getItem(APPLIED_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function subscribeApplied(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === APPLIED_STORAGE_KEY) onChange();
  };
  window.addEventListener(APPLIED_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(APPLIED_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** 켜고 끈다. 저장에 실패하면 false */
export function toggleAppliedInBrowser(id: string): boolean {
  try {
    const next = toggleApplied(parseApplied(readAppliedRaw()), id, new Date().toISOString());
    localStorage.setItem(APPLIED_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(APPLIED_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** 한 공고의 표시를 지운다(「내 신청」에서 기록 지우기). 없으면 그대로. 저장에 실패하면 false */
export function removeAppliedInBrowser(id: string): boolean {
  try {
    const list = parseApplied(readAppliedRaw());
    if (!list.some((m) => m.id === id)) return true;
    localStorage.setItem(APPLIED_STORAGE_KEY, JSON.stringify(list.filter((m) => m.id !== id)));
    window.dispatchEvent(new Event(APPLIED_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** 이 폰의 「신청했어요」 표시를 모두 지운다 */
export function clearAppliedInBrowser(): boolean {
  try {
    localStorage.removeItem(APPLIED_STORAGE_KEY);
    window.dispatchEvent(new Event(APPLIED_CHANGE_EVENT));
    return true;
  } catch {
    return false;
  }
}
