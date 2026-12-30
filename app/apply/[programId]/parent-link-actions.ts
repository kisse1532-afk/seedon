"use server";

import { createParentLink, readOwnParentLink, revokeParentLink } from "@/lib/parent-request-server";

/**
 * 「부모님께 부탁하기」 — 학생 폰이 부르는 서버 동작 (2026-12-10, 화면 1벌 시안).
 * 링크를 만들기만 한다. 누구에게도 보내지 않는다 — 학생이 자기 카톡·문자로 직접 보낸다.
 */

export async function makeParentLink(programId: string) {
  if (typeof programId !== "string" || programId.length === 0 || programId.length > 200) return null;
  return createParentLink(programId);
}

/** 부모님이 「다 했어요」 누른 서류 — 학생 체크리스트에 더하려고 읽는다 */
export async function checkParentLink(token: string, manage: string) {
  const v = await readOwnParentLink(token, manage);
  if (!v) return null; // 못 읽음 — 폰은 링크를 그대로 기억한다
  if (v === "missing") return { state: "gone" as const, doneKeys: [] as string[], docKeys: [] as string[] };
  return { state: v.state, doneKeys: v.doneKeys, docKeys: v.docKeys };
}

export async function stopParentLink(token: string, manage: string) {
  return revokeParentLink(token, manage);
}
