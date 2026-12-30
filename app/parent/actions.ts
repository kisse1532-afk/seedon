"use server";

import { setParentDone } from "@/lib/parent-request-server";

/** 부모님이 서류 하나를 「다 했어요」로 표시하거나 되돌린다. 열린 링크·부탁한 서류에서만. 실패하면 null */
export async function markParentDone(token: string, key: string, on: boolean) {
  if (typeof key !== "string" || key.length === 0 || key.length > 60 || typeof on !== "boolean") return null;
  return setParentDone(token, key, on);
}
