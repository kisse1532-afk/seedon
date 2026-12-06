/**
 * 휴대폰 알림(웹 푸시) — 화면과 서버가 같이 쓰는 규칙 (조각 5, 이슈 #116).
 *
 * 가장 중요한 약속: **잠금화면에 뜨는 글은 늘 「새 기회가 있어요」 하나뿐이다.**
 *  - 공고 이름·분야·마감일·교육급여 같은 내용은 알림 제목·본문·태그 어디에도 넣지 않는다.
 *    잠금화면은 옆 사람·가족이 볼 수 있는 곳이라서다(절대규칙 2: 잠금화면에 드러내지 않는다).
 *  - 서버는 아예 **내용 없는 빈 알림**을 보낸다. 그래서 구글·애플의 알림 중계 서버도
 *    무슨 공고인지 모른다. 폰(public/sw.js)이 빈 알림을 받으면 아래 고정 문구로 띄운다.
 *  - 누르면 씨드온 알림함(/alerts/inbox)이 열리고, 무슨 공고인지는 거기서 본다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 * (public/sw.js는 이 파일을 못 불러와서 같은 글자를 직접 적어 둔다 — 시험이 둘이 같은지 본다.)
 */

/** 잠금화면·알림 제목. 바꾸지 말 것 — 바꾸면 public/sw.js도 같이 바꾸고 시험이 확인한다. */
export const PUSH_TITLE = "새 기회가 있어요";
/** 알림 본문은 비워 둔다. */
export const PUSH_BODY = "";
/** 여러 번 와도 하나로 겹쳐 보이게 하는 이름표. 내용이 드러나지 않는 고정값이다. */
export const PUSH_TAG = "seedon";
/** 알림을 누르면 열리는 곳 */
export const PUSH_OPEN_URL = "/alerts/inbox";

/** 폰이 띄우는 알림 모습 — sw.js와 같은 값이어야 한다(시험이 확인). */
export function pushNotification() {
  return {
    title: PUSH_TITLE,
    options: {
      body: PUSH_BODY,
      tag: PUSH_TAG,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: PUSH_OPEN_URL },
    },
  } as const;
}

/**
 * 알림을 보내도 되는 중계 서버 주소인지.
 *
 * 학생 폰이 알려 주는 "알림 받을 주소"(endpoint)로 우리 서버가 요청을 보낸다.
 * 아무 주소나 받으면 누군가 우리 서버를 시켜 엉뚱한 곳(내부망 등)에 요청을 보내게 할 수 있어서,
 * 브라우저 회사들의 알림 중계 서버만 받는다.
 */
const PUSH_HOSTS: ReadonlyArray<RegExp> = [
  /^fcm\.googleapis\.com$/, // 크롬·삼성 인터넷·엣지(안드로이드)
  /^android\.googleapis\.com$/,
  /^web\.push\.apple\.com$/, // 아이폰·맥 사파리
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, // 파이어폭스
  /^push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/, // 윈도 엣지
];

export function isAllowedPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return false;
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return false;
  return PUSH_HOSTS.some((re) => re.test(u.hostname));
}

export type PushSubscriptionInput = { endpoint: string; p256dh: string; auth: string };

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** 폰이 보낸 구독 정보(PushSubscription.toJSON())를 확인한다. 이상하면 null. */
export function parseSubscription(raw: unknown): PushSubscriptionInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (!isAllowedPushEndpoint(r.endpoint)) return null;
  const p256dh = r.keys?.p256dh;
  const auth = r.keys?.auth;
  if (typeof p256dh !== "string" || typeof auth !== "string") return null;
  if (p256dh.length > 200 || auth.length > 100 || !B64URL.test(p256dh) || !B64URL.test(auth)) return null;
  return { endpoint: r.endpoint, p256dh, auth };
}

/** 공개 키(base64url)를 브라우저가 받는 바이트 배열로 */
export function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 알림 설정 화면이 지금 무엇을 보여줄지 */
export type PushUiState =
  | "checking" // 아직 확인 중
  | "not-ready" // 운영자가 아직 켜지 않음(공개 키 없음)
  | "inapp" // 카카오톡 등 앱 안 브라우저
  | "ios-install" // 아이폰인데 홈 화면에 추가하지 않음
  | "unsupported" // 이 브라우저는 못 받음
  | "guest" // 로그인 안 함
  | "denied" // 알림을 막아 둠
  | "off"
  | "on";

export type PushEnv = {
  /** detectInstallEnv 결과 (lib/install-guide.ts) */
  env: "installed" | "kakao" | "inapp" | "ios-safari" | "ios-other" | "android" | "desktop";
  /** 아이폰·아이패드인지 (홈 화면에서 열었어도) */
  ios: boolean;
  /** 이 브라우저에 PushManager·서비스워커·Notification이 있는지 */
  supported: boolean;
  /** 운영자가 공개 키를 넣었는지 */
  ready: boolean;
  loggedIn: boolean | null;
  permission: "default" | "granted" | "denied";
  subscribed: boolean;
};

export function pushUiState(e: PushEnv): PushUiState {
  if (!e.ready) return "not-ready";
  if (e.env === "kakao" || e.env === "inapp") return "inapp";
  // 아이폰은 iOS 16.4부터, 그것도 홈 화면에 추가해서 연 경우에만 알림을 받을 수 있다.
  if (e.ios && e.env !== "installed") return "ios-install";
  if (!e.supported) return "unsupported";
  if (e.loggedIn === null) return "checking";
  if (!e.loggedIn) return "guest";
  if (e.permission === "denied") return "denied";
  return e.subscribed && e.permission === "granted" ? "on" : "off";
}
