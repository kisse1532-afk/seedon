/**
 * 휴대폰 알림 켜기·끄기 — 브라우저에서 (조각 5). 규칙은 lib/web-push.ts.
 *
 * 켜기: 폰에 "알림 허용"을 묻고 → 브라우저 회사 알림 서버에 구독 → 그 주소를 서버(/api/push/subscribe)에 보낸다.
 * 상태 확인: /api/push/status — 켜짐·꺼짐만 받는다. 확인을 못 하면 「꺼짐」이 아니라 「확인 못 함」.
 * 끄기: 서버 줄을 /api/push/unsubscribe로 지우고(성공을 확인한 뒤에만) 폰 구독을 푼다. 순서·판정은 revokePush.
 *   폰 구독 조회·서버 삭제·폰 구독 해지 중 하나라도 실패하면 「꺼짐」이 아니다(PR #125 재검사 P1).
 * 로그아웃할 때도 그 폰의 줄을 지운다 — 다른 사람이 같은 폰으로 로그인해도 앞사람 알림이 안 오게.
 *
 * 계정이 바뀌는 폰 지키기 (PR #129 재검사 P1):
 *  - 켤 때는 늘 **새 주소**로 구독한다(freshSubscribe). 같은 주소를 계정끼리 물려 쓰지 않는다.
 *  - 폰에 「구독할 때 계정」과 「지금 로그인한 계정」을 해시로 표시해 두고, 서비스워커는 둘이 같을 때만
 *    알림을 띄운다(public/sw.js). 로그아웃·계정 전환 뒤에 늦게 도착한 알림은 띄우지 않는다.
 *  - 다른 계정으로 로그인하면 이 폰 구독을 끊는다(syncPushOnSignIn).
 *
 * 화면은 push_subscriptions 표를 직접 읽거나 지우지 않는다. DB 권한 자체가 없다(PR #125 검사 P1).
 */
import { supabase } from "@/lib/supabase";
import { cleanErrMsg, iosFromUa, type PushDiag } from "@/lib/push-diag";
import {
  PUSH_MARK_CACHE,
  PUSH_MARK_CURRENT,
  PUSH_MARK_OWNER,
  freshSubscribe,
  readPushStatus,
  revokePhoneFirst,
  revokePush,
  unsubscribeConfirmed,
  urlBase64ToUint8Array,
  type EnableFailure,
  type PushServerStatus,
  type RegisterReply,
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
  // 배포본에서는 RegisterServiceWorker가 이미 등록해 둔다. 개발 중이거나 아직 없으면 여기서 등록한다.
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (!existing) await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  // 등록만 돼 있고 아직 일할 준비(active)가 안 된 서비스워커로는 구독이 안 된다 — 처음 연 폰에서
  // 바로 누르면 그럴 수 있다(2026-12-09). 그래서 늘 ready(준비 끝)를 기다린다.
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

/** 계정 id → 폰에 적어 둘 해시(계정 id 자체는 남기지 않는다). 못 만들면 null */
async function accountMark(userId: string): Promise<string | null> {
  try {
    const bytes = new TextEncoder().encode(`seedon-push:${userId}`);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

/** 폰 표시 쓰기·지우기. 실패해도 조용히 — 표시가 없으면 서비스워커는 알림을 안 띄운다(안전 쪽). */
async function writeMark(key: string, userId: string | null): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const cache = await caches.open(PUSH_MARK_CACHE);
    const mark = userId ? await accountMark(userId) : null;
    if (mark) await cache.put(key, new Response(mark));
    else await cache.delete(key);
  } catch {
    // 아래 서비스워커가 표시 없음 = 안 띄움으로 처리한다
  }
}

/** 지금 로그인한 계정을 폰에 표시한다(로그아웃이면 지운다). 로그인 상태가 바뀔 때마다 부른다. */
export async function markCurrentAccount(userId: string | null): Promise<void> {
  await writeMark(PUSH_MARK_CURRENT, userId);
}

/**
 * 로그인 직후 한 번: 이 폰 구독이 지금 계정 것인지 본다.
 *  - 내 것(켜짐): 「구독할 때 계정」 표시를 나로 맞춘다.
 *  - 아니면(서버에 없음, 또는 다른 계정 것이라 서버가 지움): **이 폰 구독을 끊는다.**
 *    앞사람이 로그아웃 버튼 없이 나갔어도(세션 만료 등) 앞사람 알림이 이 폰에 오지 않게.
 *  - 확인 못 함: 그대로 둔다(서비스워커가 계정 표시로 한 번 더 막는다).
 * 실패해도 로그인은 그대로.
 */
export async function syncPushOnSignIn(userId: string): Promise<void> {
  await markCurrentAccount(userId);
  if (!VAPID_PUBLIC_KEY) return;
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  const st = await serverPushStatus(sub).catch(() => ({ state: "unknown" }) as const);
  if (st.state === "on") await writeMark(PUSH_MARK_OWNER, userId);
  else if (st.state === "off") {
    await unsubscribeConfirmed(sub);
    await writeMark(PUSH_MARK_OWNER, null);
  }
}

export type EnableResult = "on" | EnableFailure;

/**
 * 진단용 흔적 — 마지막 「켜기」가 어디까지 갔는지, 마지막 예외가 무엇이었는지.
 * 계정 id·구독 주소는 여기에 넣지 않는다(lib/push-diag.ts).
 */
const trace: { step: string | null; httpStatus: number | null; errName: string | null; errMsg: string | null } = {
  step: null,
  httpStatus: null,
  errName: null,
  errMsg: null,
};

function noteError(e: unknown) {
  const err = e as { name?: unknown; message?: unknown } | null;
  trace.errName = typeof err?.name === "string" ? err.name : typeof e;
  trace.errMsg = cleanErrMsg(typeof err?.message === "string" ? err.message : String(e));
}

async function swState(): Promise<string> {
  try {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return "none";
    const reg = await navigator.serviceWorker.getRegistration("/");
    if (!reg) return "none";
    return reg.active ? "active" : reg.waiting ? "waiting" : reg.installing ? "installing" : "none";
  } catch {
    return "error";
  }
}

/**
 * 「켜기」 결과를 서버 로그로 알린다(성공은 reason="ok"). 화면 문장을 사람이 옮겨 적지 않아도
 * 개발자가 어디서 멈췄는지 볼 수 있게(2026-12-09 로드 아이폰). 실패해도 조용히 — 화면에는 영향 없음.
 */
export async function sendPushDiag(reason: string, err?: unknown): Promise<void> {
  try {
    if (err !== undefined) noteError(err);
    const { ios, iosVersion } = iosFromUa(navigator.userAgent, navigator.maxTouchPoints);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const diag: PushDiag = {
      reason,
      step: trace.step,
      ios,
      iosVersion,
      standalone,
      permission: "Notification" in window ? Notification.permission : "unsupported",
      pushManager: "PushManager" in window,
      sw: await swState(),
      httpStatus: trace.httpStatus,
      errName: trace.errName,
      errMsg: trace.errMsg,
      at: new Date().toISOString(),
    };
    await fetch("/api/push/diag", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(diag),
      keepalive: true,
    });
  } catch {
    // 진단은 덤이다
  }
}

/**
 * 휴대폰 알림 켜기. "on"은 **서버(DB)에 저장까지 끝났을 때만**이다. 아니면 멈춘 이유를 돌려준다 —
 * 화면이 그 이유를 쉬운 말로 보여 준다(enableFailMessage). 2026-12-09 로드가 폰에서 허용까지 눌렀는데
 * DB에 줄이 0개였고, 화면만 봐서는 어디서 멈췄는지 알 수 없었다.
 */
export async function enablePush(): Promise<EnableResult> {
  trace.step = "permission";
  trace.httpStatus = null;
  trace.errName = null;
  trace.errMsg = null;
  if (!VAPID_PUBLIC_KEY || !pushSupported()) return "not-ready";

  // 허용 질문을 **가장 먼저** 띄운다. 아이폰(사파리)은 버튼을 누른 바로 그 순간에만 질문을 띄워 주고,
  // 로그인 확인처럼 기다리는 일을 먼저 하면 질문 없이 거절할 수 있다.
  let permission: NotificationPermission = Notification.permission;
  if (permission !== "granted") {
    try {
      permission = await Notification.requestPermission();
    } catch (e) {
      noteError(e);
      return "phone-failed";
    }
  }
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "dismissed";

  trace.step = "session";
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  const userId = s.session?.user.id;
  if (!token || !userId) return "login";

  trace.step = "worker";
  let reg: ServiceWorkerRegistration;
  try {
    reg = await registration();
  } catch (e) {
    noteError(e);
    return "no-worker";
  }

  try {
    // 늘 새 주소로: 예전 구독은 끊고 새로 만든다(PR #129 재검사 P1 — 주소를 계정끼리 물려 쓰지 않게)
    const r = await freshSubscribe<PushSubscription>({
      existing: () => {
        trace.step = "existing";
        return reg.pushManager.getSubscription().catch((e) => {
          noteError(e);
          throw e;
        });
      },
      removeOnServer,
      subscribe: () => {
        trace.step = "subscribe";
        return reg.pushManager
          .subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
          })
          .catch((e) => {
            noteError(e);
            throw e;
          });
      },
      register: async (sub): Promise<RegisterReply> => {
        trace.step = "register";
        const res = await postPush("/api/push/subscribe", token, { subscription: sub.toJSON() }).catch((e) => {
          noteError(e);
          throw e;
        });
        trace.httpStatus = res.status;
        if (res.status === 401) return "login";
        if (res.status === 503) return "not-ready";
        if (res.status === 409) return "other-account";
        return res.ok ? "ok" : "failed";
      },
    });
    if (r.result === "failed") return r.failedAt === "phone" ? "phone-failed" : "save-failed";
    if (r.result !== "on") return r.result;
    // 이 폰이 「누구 것으로 구독했는지」 표시 — 서비스워커가 지금 계정과 같을 때만 알림을 띄운다
    await writeMark(PUSH_MARK_OWNER, userId);
    await markCurrentAccount(userId);
    trace.step = "confirm";
    return "on";
  } catch (e) {
    noteError(e);
    return "save-failed";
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
  const r = await revokePush(currentSubscription, removeOnServer);
  if (r === "off") await writeMark(PUSH_MARK_OWNER, null);
  return r;
}

/**
 * 로그아웃 때 서버에서 못 지웠는데도 「그래도 로그아웃」을 고른 경우.
 * 서버 삭제를 한 번 더 해 보고, 안 되면 폰 구독만 푼다(그 폰으로는 더 오지 않고, 서버에 남은
 * 주소는 다음 발송 때 중계 서버가 「없어진 주소」(404·410)라고 답해서 지워진다).
 * **폰 구독 해지를 확인하지 못하면 "failed"** — 화면은 로그아웃을 멈춘다.
 */
export async function unsubscribeThisPhoneOnly(): Promise<"off" | "phone-only" | "failed"> {
  const r = await revokePhoneFirst(currentSubscription, removeOnServer);
  if (r !== "failed") await writeMark(PUSH_MARK_OWNER, null);
  return r;
}
