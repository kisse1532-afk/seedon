/**
 * 휴대폰 알림 켜기·끄기 — 브라우저에서 (조각 5). 규칙은 lib/web-push.ts.
 *
 * 켜기: 폰에 "알림 허용"을 묻고 → 브라우저 회사 알림 서버에 구독 → 그 주소를 서버(/api/push/subscribe)에 보낸다.
 * 끄기: 폰의 구독을 풀고 → 본인 줄을 표에서 지운다(RLS로 본인 것만).
 * 로그아웃할 때도 그 폰의 줄을 지운다 — 다른 사람이 같은 폰으로 로그인해도 앞사람 알림이 안 오게.
 */
import { supabase } from "@/lib/supabase";
import { urlBase64ToUint8Array } from "@/lib/web-push";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function registration() {
  // 배포본에서는 RegisterServiceWorker가 이미 등록해 둔다. 개발 중이면 여기서 등록한다.
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  // 설치가 실패하면 ready는 영영 안 끝난다. 「켜는 중…」에 멈춰 있지 않게 20초에서 끊는다.
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("service worker timeout")), 20_000)),
  ]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** 이 폰의 구독이 서버에도 있는지(꺼진 걸 켜진 것처럼 보여주지 않으려고) */
export async function isSubscribedOnServer(sub: PushSubscription): Promise<boolean> {
  const { data, error } = await supabase.from("push_subscriptions").select("id").eq("endpoint", sub.endpoint).maybeSingle();
  return !error && Boolean(data);
}

export type EnableResult = "on" | "denied" | "login" | "not-ready" | "failed";

export async function enablePush(): Promise<EnableResult> {
  if (!VAPID_PUBLIC_KEY || !pushSupported()) return "not-ready";
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  if (!token) return "login";

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "failed";

  try {
    const reg = await registration();
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      }));
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });
    if (res.status === 401) return "login";
    if (res.status === 503) return "not-ready";
    return res.ok ? "on" : "failed";
  } catch {
    return "failed";
  }
}

/** 끄기. 서버 줄을 먼저 지우고(로그인 상태일 때만 지울 수 있음) 폰 구독을 푼다. */
export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe().catch(() => {});
}
