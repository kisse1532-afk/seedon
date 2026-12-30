/**
 * 시범 지표 — 브라우저에서 「+1」 보내기 (규칙은 lib/metrics.ts).
 *
 * - **로그인하지 않았으면 아무것도 안 보낸다** (로드 결정 2026.12.07 — 로그인한 학생만 센다).
 * - 학생이 껐으면 아무것도 안 보낸다.
 * - 로컬·사내 주소에서 연 화면(화면 촬영·점검)은 세지 않는다(lib/track-source.ts).
 * - 같은 것은 폰이 한 번만 보낸다. 폰의 기억은 폰에만 남는다.
 * - 서버에는 「무엇」과 「어느 공고」 두 칸, 그리고 로그인 확인용 열쇠만 간다.
 *   열쇠는 씨드온 서버(/api/metric)로만 가고, 서버는 로그인을 확인한 뒤 계정 id 없이 +1 한다
 *   (하루 중복 막기는 그날만 쓰는 가림값으로 — supabase/migrations/20261209_pilot_metrics.sql.
 *   합격 기록은 가림값도 없이 폰의 기억으로만 — 20261211_result_date_and_passed_metric.sql).
 * - Supabase DB 함수를 브라우저가 직접 부르지 않는다(검사 #126 P1 — 공개로 열면 누구나 부풀린다).
 * - 실패해도 화면에는 아무 영향이 없다.
 */
import { supabase } from "@/lib/supabase";
import { trackSource } from "@/lib/track-source";
import {
  ANON_COUNT_CHANGE_EVENT,
  ANON_COUNT_STORAGE_KEY,
  SENT_STORAGE_KEY,
  METRIC_ENDPOINT,
  anonCountOn,
  forgetPassed,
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

let passedForgets = 0;

/**
 * 「내 신청」에서 기록을 지울 때 「합격을 보냈어요」 기억도 이 폰에서 지운다(검사 #136 P2). null이면 모든 공고.
 * 지운 뒤 같은 공고를 다시 「붙었어요」로 고르면 한 번 더 세어질 수 있다(받아들인 것).
 */
export function forgetPassedInBrowser(programId: string | null): boolean {
  passedForgets += 1; // 아직 로그인 확인을 기다리는 요청이 지운 기억을 되살리지 않게
  try {
    const raw = localStorage.getItem(SENT_STORAGE_KEY);
    if (raw === null) return true;
    const next = forgetPassed(raw, programId);
    if (next === "{}") localStorage.removeItem(SENT_STORAGE_KEY);
    else localStorage.setItem(SENT_STORAGE_KEY, next);
    return true;
  } catch {
    return false;
  }
}

/** 한 번만 「+1」. 보냈으면 true (시험·화면 확인용) */
export async function countOnce(metric: MetricName, programId: string | null, alertKey?: string): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!anonCountOn(readAnonCountRaw())) return false;
  if (trackSource() !== "web") return false;

  const forgetsBefore = passedForgets;
  let token: string | null = null;
  try {
    const { data } = await supabase.auth.getSession();
    token = data.session?.access_token ?? null;
  } catch {
    token = null;
  }
  if (!token) return false; // 로그인 안 한 학생은 세지 않는다
  if (metric === "result_passed" && forgetsBefore !== passedForgets) return false; // 그 사이에 기록을 지웠다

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
    const res = await fetch(METRIC_ENDPOINT, metricRequestInit(metric, programId, token));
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
