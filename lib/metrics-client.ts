/**
 * 시범 지표 — 브라우저에서 「+1」 보내기 (규칙은 lib/metrics.ts).
 *
 * - 학생이 껐으면 아무것도 안 보낸다.
 * - 로컬·사내 주소에서 연 화면(화면 촬영·점검)은 세지 않는다(lib/track-source.ts).
 * - 같은 것은 폰이 한 번만 보낸다. 폰의 기억은 폰에만 남는다.
 * - 서버에는 「무엇」과 (신청·상세 열기일 때만) 「어느 공고」 두 칸만 간다.
 *   로그인했어도 계정 id를 넣지 않는다. 받는 DB 함수도 계정을 읽지 않는다.
 * - Supabase를 직접 부르지 않는다(검사 #126 P1). 로그인에 쓰는 Supabase 연결은 학생 계정 열쇠(토큰)를
 *   저절로 붙이기 때문이다. 대신 씨드온 서버(/api/metric)로 계정 열쇠·쿠키 없이 보낸다(lib/metrics.ts metricRequestInit).
 * - 실패해도 화면에는 아무 영향이 없다.
 */
import { trackSource } from "@/lib/track-source";
import {
  ANON_COUNT_CHANGE_EVENT,
  ANON_COUNT_STORAGE_KEY,
  SENT_STORAGE_KEY,
  METRIC_ENDPOINT,
  anonCountOn,
  metricRequestInit,
  kstDay,
  parseSent,
  planSend,
  type MetricName,
} from "@/lib/metrics";

export function readAnonCountRaw(): string | null {
  try {
    return localStorage.getItem(ANON_COUNT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAnonCount(on: boolean): void {
  try {
    localStorage.setItem(ANON_COUNT_STORAGE_KEY, on ? "on" : "off");
    window.dispatchEvent(new Event(ANON_COUNT_CHANGE_EVENT));
  } catch {
    /* 저장소를 못 쓰는 브라우저 — 이때는 어차피 「이미 보냈어요」도 못 남기므로 아래 countOnce가 안 보낸다 */
  }
}

export function subscribeAnonCount(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === ANON_COUNT_STORAGE_KEY) onChange();
  };
  window.addEventListener(ANON_COUNT_CHANGE_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ANON_COUNT_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** 한 번만 「+1」. 보냈으면 true (시험·화면 확인용) */
export async function countOnce(metric: MetricName, programId: string | null, alertKey?: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!anonCountOn(readAnonCountRaw())) return false;
  if (trackSource() !== "web") return false;

  let plan: ReturnType<typeof planSend>;
  try {
    plan = planSend(localStorage.getItem(SENT_STORAGE_KEY), metric, kstDay(), programId, alertKey);
    if (!plan.send) return false;
    // 먼저 폰에 「보냈어요」를 적는다 — 저장이 안 되는 브라우저면 같은 걸 계속 셀 수 있으니 아예 안 보낸다.
    localStorage.setItem(SENT_STORAGE_KEY, plan.nextRaw);
  } catch {
    return false;
  }

  let ok = false;
  try {
    const res = await fetch(METRIC_ENDPOINT, metricRequestInit(metric, programId));
    ok = res.ok;
  } catch {
    ok = false;
  }
  if (!ok) {
    // 표가 아직 없거나(SQL 적용 전) 연결이 끊겼거나 서버가 멈춰 달라고 했으면(너무 많이 보냄), 다음에 다시 셀 수 있게 기억을 되돌린다.
    try {
      const map = parseSent(localStorage.getItem(SENT_STORAGE_KEY));
      delete map[plan.key];
      localStorage.setItem(SENT_STORAGE_KEY, JSON.stringify(map));
    } catch {
      /* 그냥 넘어간다 */
    }
    return false;
  }
  return true;
}

/** 기다리지 않고 보낸다 */
export function countOnceQuietly(metric: MetricName, programId: string | null, alertKey?: string): void {
  void countOnce(metric, programId, alertKey).catch(() => false);
}
