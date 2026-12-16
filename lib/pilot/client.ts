/**
 * 시범 흐름에서 브라우저가 쓰는 작은 부품.
 */
import { supabase } from "@/lib/supabase";
import { trackSource } from "@/lib/track-source";
import { anonCountOn } from "@/lib/metrics";
import { readAnonCountRaw } from "@/lib/metrics-client";
import { isDemoId, type TeacherRequest } from "@/lib/pilot/demo";
import type { OutcomeKind } from "@/lib/pilot/rules";

export async function bearer(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  return data.session ? { authorization: `Bearer ${data.session.access_token}` } : {};
}

/**
 * 「아직 못 했어요」 이유·결과를 합계에 +1. 「숫자 보태기」를 껐거나 로그인 안 했거나 예시 공고면 안 보낸다.
 * 실패해도 화면에는 아무 영향이 없다.
 */
export function countOutcomeQuietly(kind: OutcomeKind, programId: string): void {
  if (isDemoId(programId) || trackSource() !== "web" || !anonCountOn(readAnonCountRaw())) return;
  void (async () => {
    const auth = await bearer();
    if (!auth.authorization) return;
    await fetch("/api/pilot/outcome", {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ kind, programId }),
      keepalive: true,
    });
  })().catch(() => undefined);
}

/** 링크 보내기: 폰의 공유 창 → 안 되면 복사 */
export async function shareLink(url: string, text: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (typeof navigator.share === "function" && navigator.maxTouchPoints > 0) {
    try {
      await navigator.share({ text, url });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}

/* ── 시연 요청: 같은 브라우저에서 학생 화면 → 선생님 화면을 이어 보여 주려고 이 브라우저에만 둔다 ── */
const DEMO_KEY = "seedon_demo_requests_v1";
const DEMO_EVENT = "seedon-demo-requests";
export type DemoRequest = TeacherRequest & { teacherNo: string };

export const readDemoRequestsRaw = (): string | null => {
  try {
    return localStorage.getItem(DEMO_KEY);
  } catch {
    return null;
  }
};
export function parseDemoRequests(raw: string | null): DemoRequest[] {
  try {
    const v: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? (v as DemoRequest[]).filter((r) => r && typeof r.id === "string" && isDemoId(String(r.programId)) && Array.isArray(r.kinds)) : [];
  } catch {
    return [];
  }
}
export function saveDemoRequests(list: DemoRequest[]): boolean {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(list.slice(0, 20)));
    window.dispatchEvent(new Event(DEMO_EVENT));
    return true;
  } catch {
    return false;
  }
}
export function subscribeDemoRequests(on: () => void): () => void {
  window.addEventListener(DEMO_EVENT, on);
  window.addEventListener("storage", on);
  return () => {
    window.removeEventListener(DEMO_EVENT, on);
    window.removeEventListener("storage", on);
  };
}

/** 화면이 뜬 뒤에만 알 수 있는 값(주소·브라우저 이름표)을 읽을 때 쓰는 빈 구독 */
export const noSubscribe = () => () => undefined;
