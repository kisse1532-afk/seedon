/**
 * 휴대폰 알림 켜기·끄기 — 브라우저에서 (조각 5). 규칙은 lib/web-push.ts.
 *
 * 켜기: 폰에 "알림 허용"을 묻고 → 브라우저 회사 알림 서버에 구독 → 그 주소를 서버(/api/push/subscribe)에 보낸다.
 * 상태 확인: /api/push/status — 켜짐·꺼짐만 받는다. 확인을 못 하면 「꺼짐」이 아니라 「확인 못 함」.
 * 끄기: 서버 줄을 /api/push/unsubscribe로 지우고(성공을 확인한 뒤에만) 폰 구독을 푼다. 순서·판정은 revokePush.
 *   폰 구독 조회·서버 삭제·폰 구독 해지 중 하나라도 실패하면 「꺼짐」이 아니다(PR #125 재검사 P1).
 * 로그아웃할 때도 그 폰의 줄을 지운다 — 다른 사람이 같은 폰으로 로그인해도 앞사람 알림이 안 오게.
 *
 * 화면은 push_subscriptions 표를 직접 읽거나 지우지 않는다. DB 권한 자체가 없다(PR #125 검사 P1).
 */
import { supabase } from "@/lib/supabase";
import {
  readPushStatus,
  revokePhoneFirst,
  revokePush,
  urlBase64ToUint8Array,
  type PushServerStatus,
} from "@/lib/web-push";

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

/**
 * 이 폰의 구독. 없으면 null, **조회에 실패하면 예외를 그대로 던진다** —
 * 실패를 null(구독 없음)로 바꾸면 구독이 남았는데 「꺼짐」으로 보인다(PR #125 재검사 P1).
 */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

async function accessToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

async function postPush(path: string, token: string, body: unknown) {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

/** 이 폰의 구독이 서버에도 있는지(꺼진 걸 켜진 것처럼, 확인 못 한 걸 꺼진 것처럼 보여주지 않으려고) */
export async function serverPushStatus(sub: PushSubscription): Promise<PushServerStatus> {
  const token = await accessToken();
  if (!token) return { state: "unknown" };
  const res = await postPush("/api/push/status", token, { endpoint: sub.endpoint }).catch(() => null);
  return readPushStatus(res);
}

/**
 * 로그인 직후 한 번: 이 폰에 앞사람(다른 계정)의 알림 줄이 남아 있으면 서버가 지운다.
 * 로그아웃 버튼을 안 누르고 나간 경우(세션 만료 등)를 위한 것. 실패해도 로그인은 그대로.
 */
export async function clearOtherAccountOnThisPhone(): Promise<void> {
  if (!VAPID_PUBLIC_KEY) return;
  const sub = await currentSubscription().catch(() => null);
  if (sub) await serverPushStatus(sub).catch(() => {});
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

async function removeOnServer(sub: PushSubscription): Promise<boolean> {
  const token = await accessToken();
  if (!token) return false;
  const res = await postPush("/api/push/unsubscribe", token, { endpoint: sub.endpoint });
  return res.ok;
}

/**
 * 끄기. 서버 줄을 먼저 지우고, **지워진 걸 확인한 뒤에만** 폰 구독을 푼다.
 * 폰 구독 조회·서버 삭제·폰 구독 해지 중 하나라도 실패하면 "failed" —
 * 화면은 「끄지 못했어요」를 보여주고 다시 누르게 한다.
 */
export async function disablePush(): Promise<"off" | "failed"> {
  return revokePush(currentSubscription, removeOnServer);
}

/**
 * 로그아웃 때 서버에서 못 지웠는데도 「그래도 로그아웃」을 고른 경우.
 * 서버 삭제를 한 번 더 해 보고, 안 되면 폰 구독만 푼다(그 폰으로는 더 오지 않고, 서버에 남은
 * 주소는 다음 발송 때 중계 서버가 「없어진 주소」(404·410)라고 답해서 지워진다).
 * **폰 구독 해지를 확인하지 못하면 "failed"** — 화면은 로그아웃을 멈춘다.
 */
export async function unsubscribeThisPhoneOnly(): Promise<"off" | "phone-only" | "failed"> {
  return revokePhoneFirst(currentSubscription, removeOnServer);
}
