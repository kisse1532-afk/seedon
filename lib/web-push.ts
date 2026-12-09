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
      badge: "/icons/badge-96.png",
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

export type PushSubscriptionInput = { endpoint: string };

/**
 * 폰이 보낸 구독 정보(PushSubscription.toJSON())에서 **주소 하나만** 꺼낸다. 이상하면 null.
 *
 * 구독 정보에는 열쇠 두 개(p256dh·auth)도 따라오지만, 우리는 내용 없는 빈 알림만 보내서
 * 쓸 일이 없다. 쓰지 않는 건 받지도 저장하지도 않는다(최소 수집, PR #125 검사).
 */
export function parseSubscription(raw: unknown): PushSubscriptionInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { endpoint?: unknown };
  if (!isAllowedPushEndpoint(r.endpoint)) return null;
  return { endpoint: r.endpoint };
}

/**
 * 「하루에 한 번까지만 보내요」를 지키는 검사. 마지막으로 보낸 때가 한국 날짜로 오늘이면 true.
 * 예약 작업을 같은 날 손으로 다시 돌려도 두 번 가지 않게 한다.
 */
export function sentTodayKst(lastSentAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!lastSentAt) return false;
  const t = new Date(lastSentAt);
  if (Number.isNaN(t.getTime())) return false;
  const kstDay = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
  return kstDay(t) === kstDay(now);
}

/** 이 폰의 알림이 서버에 켜져 있는지. "unknown" = 확인하지 못함(꺼짐으로 보여주지 않는다) */
export type PushServerStatus = { state: "on"; sending: boolean } | { state: "off" } | { state: "unknown" };

/** /api/push/status 응답을 화면이 쓰는 상태로. 응답이 이상하거나 실패면 "unknown" */
export async function readPushStatus(res: { ok: boolean; json(): Promise<unknown> } | null): Promise<PushServerStatus> {
  if (!res || !res.ok) return { state: "unknown" };
  try {
    const j = (await res.json()) as { on?: unknown; sending?: unknown } | null;
    if (j?.on === true) return { state: "on", sending: j.sending === true };
    if (j?.on === false) return { state: "off" };
  } catch {
    // 아래로
  }
  return { state: "unknown" };
}

/** 브라우저 구독 하나 — 시험에서 가짜로 바꿔 끼울 수 있게 필요한 것만 */
export type RevocableSub = { unsubscribe(): Promise<boolean> };

/**
 * 「이 폰에 구독이 있는지」 묻기. 구독이 없으면 null, **물어보다 실패하면 예외**.
 * 실패를 null(=구독 없음)로 바꾸면 안 된다 — 구독이 남아 있는데 「꺼짐」으로 보이게 된다(PR #125 재검사 P1).
 */
export type SubLookup<S extends RevocableSub = RevocableSub> = () => Promise<S | null>;

/** 폰 구독 해지가 **확실히** 됐는지. 브라우저가 true를 돌려줘야만 성공이다(false·예외는 실패). */
export async function unsubscribeConfirmed(sub: RevocableSub): Promise<boolean> {
  try {
    return (await sub.unsubscribe()) === true;
  } catch {
    return false;
  }
}

/**
 * 끄기(로그아웃 포함)의 순서와 성공 판정. 화면 코드(lib/push-client.ts)가 이걸 부른다.
 * **"off"는 폰 구독 조회·서버 삭제·폰 구독 해지가 모두 성공했을 때만**이다(PR #125 재검사 P1).
 *
 * 1. 이 폰의 구독을 조회한다. 조회가 실패하면 "failed"(구독이 남아 있을 수 있다).
 *    조회가 성공했고 구독이 정말 없으면 끌 게 없으니 "off".
 * 2. 서버 줄을 지운다. **실패하면 여기서 멈추고 "failed"** — 폰 구독을 그대로 둬야
 *    다시 눌렀을 때 같은 주소로 다시 지울 수 있다.
 * 3. 폰 구독을 푼다. 브라우저가 해지를 확인해 주지 않으면 "failed" — 다시 누르면 1부터
 *    다시 한다(서버에서 이미 없는 줄을 지우는 건 성공으로 돌아온다).
 */
export async function revokePush<S extends RevocableSub>(
  lookup: SubLookup<S>,
  removeOnServer: (sub: S) => Promise<boolean>,
): Promise<"off" | "failed"> {
  let sub: S | null;
  try {
    sub = await lookup();
  } catch {
    return "failed";
  }
  if (!sub) return "off";
  let removed = false;
  try {
    removed = (await removeOnServer(sub)) === true;
  } catch {
    removed = false;
  }
  if (!removed) return "failed";
  return (await unsubscribeConfirmed(sub)) ? "off" : "failed";
}

/**
 * 로그아웃 때 서버에서 못 지웠는데도 「그래도 로그아웃」을 고른 경우.
 * 서버 삭제를 한 번 더 해 보고, 그래도 안 되면 **폰 구독만** 푼다.
 *  - "off": 서버 줄도 폰 구독도 지워짐
 *  - "phone-only": 서버 줄은 남았지만 폰 구독은 확실히 풀림 → 그 폰으로는 더 오지 않는다
 *    (남은 주소는 다음 발송 때 중계 서버가 404·410으로 답해서 지워진다)
 *  - "failed": 폰 구독 조회나 해지를 확인하지 못함 → 로그아웃하면 안 된다(알림이 계속 올 수 있다)
 */
export async function revokePhoneFirst<S extends RevocableSub>(
  lookup: SubLookup<S>,
  removeOnServer: (sub: S) => Promise<boolean>,
): Promise<"off" | "phone-only" | "failed"> {
  let sub: S | null;
  try {
    sub = await lookup();
  } catch {
    return "failed";
  }
  if (!sub) return "off";
  let removed = false;
  try {
    removed = (await removeOnServer(sub)) === true;
  } catch {
    removed = false;
  }
  if (!(await unsubscribeConfirmed(sub))) return "failed";
  return removed ? "off" : "phone-only";
}

/**
 * 켜기 요청(/api/push/subscribe) 뒤 「이 주소의 주인」 판정 (PR #129 재검사 P1).
 *
 * 서버는 같은 주소가 이미 있으면 **덮어쓰지 않는다**(주인을 바꾸지 않는다). 그래서 넣은 뒤 다시 읽어
 * 주인이 나면 "ok", 다른 계정이면 "other-account"(화면은 이 폰 구독을 끊고 새 주소로 다시 켠다),
 * 줄이 없거나 읽지 못하면 "failed".
 */
export function subscribeOwnerCheck(row: { user_id?: unknown } | null | undefined, me: string): "ok" | "other-account" | "failed" {
  const owner = row?.user_id;
  if (typeof owner !== "string" || !owner) return "failed";
  return owner === me ? "ok" : "other-account";
}

/** 서버에 새 주소를 등록한 결과 */
export type RegisterReply = "ok" | "other-account" | "login" | "not-ready" | "failed";

/**
 * 휴대폰 알림 켜기 — **늘 새 주소로** (PR #129 재검사 P1).
 *
 * 같은 알림 주소를 계정끼리 물려 쓰면, 서버가 「주인 확인 → 보내기」를 하는 사이 주인이 바뀌어
 * 다른 계정 폰에 알림이 갈 수 있었다. 그래서:
 *  1. 이 폰에 예전 구독이 있으면 서버 줄을 지워 보고(본인 줄만 지워진다) 폰 구독을 **끊는다**.
 *     끊었는지 확인하지 못하면 "failed" — 예전 주소를 그대로 다시 쓰지 않는다.
 *  2. 새로 구독해서(새 주소) 서버에 등록한다.
 *  3. 서버가 "other-account"(이미 다른 계정 주소)라고 하면 그 구독도 끊고 한 번만 다시 한다.
 *  4. 등록이 실패하면 새로 만든 구독도 끊는다(서버에 안 붙은 주소가 폰에 남지 않게).
 */
export async function freshSubscribe<S extends RevocableSub>(deps: {
  existing: SubLookup<S>;
  removeOnServer: (sub: S) => Promise<boolean>;
  subscribe: () => Promise<S>;
  register: (sub: S) => Promise<RegisterReply>;
}): Promise<FreshSubscribeResult<S>> {
  let old: S | null;
  try {
    old = await deps.existing();
  } catch {
    return { result: "failed", failedAt: "phone" };
  }
  if (old) {
    await deps.removeOnServer(old).catch(() => false);
    if (!(await unsubscribeConfirmed(old))) return { result: "failed", failedAt: "phone" };
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    let sub: S;
    try {
      sub = await deps.subscribe();
    } catch {
      return { result: "failed", failedAt: "phone" };
    }
    let reply: RegisterReply;
    try {
      reply = await deps.register(sub);
    } catch {
      reply = "failed";
    }
    if (reply === "ok") return { result: "on", sub };
    const dropped = await unsubscribeConfirmed(sub);
    if (reply === "failed") return { result: "failed", failedAt: "save" };
    if (reply !== "other-account") return { result: reply };
    if (!dropped) return { result: "failed", failedAt: "phone" };
  }
  return { result: "failed", failedAt: "save" };
}

/**
 * freshSubscribe 결과. 실패면 **어디서** 멈췄는지 같이 준다 —
 *  phone = 이 폰이 알림 주소를 만들거나 예전 주소를 끊지 못함, save = 서버에 저장하지 못함.
 * 화면이 「켜지 못했어요」 뒤에 이유를 쉬운 말로 붙이는 데 쓴다(2026-12-09 로드 폰 시험에서 행이 0개였던 일).
 */
export type FreshSubscribeResult<S> =
  | { result: "on"; sub: S }
  | { result: "login" | "not-ready" }
  | { result: "failed"; failedAt: "phone" | "save" };

/**
 * 「휴대폰 알림 켜기」가 안 된 이유. 화면은 이 이유를 그대로 보여 주고, **「켜졌어요」는
 * 서버(DB)에 저장된 것까지 확인했을 때만** 보여 준다(2026-12-09: 허용까지 눌렀는데 DB에 줄이 0개였다).
 */
export type EnableFailure =
  | "dismissed" // 폰이 물었을 때 「허용」을 누르지 않음(닫음)
  | "denied" // 알림이 막혀 있음
  | "login" // 로그인이 풀림
  | "not-ready" // 운영자가 아직 켜지 않음
  | "no-worker" // 알림을 받을 준비(서비스워커)가 이 폰에서 끝나지 않음
  | "phone-failed" // 이 폰이 알림 주소를 만들지 못함
  | "save-failed" // 서버에 저장하지 못함
  | "not-confirmed"; // 저장했다는데 다시 확인해 보니 켜져 있지 않음

/** 켜기 실패 이유 → 화면 문구(중학생이 읽고 바로 뭘 할지 알 수 있게, ~해요체) */
export function enableFailMessage(f: EnableFailure, opts: { ios?: boolean } = {}): string {
  switch (f) {
    case "dismissed":
      return "휴대폰이 '알림을 보내도 될까요?'라고 물을 때 '허용'을 눌러야 켜져요. 다시 눌러 주세요.";
    case "denied":
      return "이 폰에서 씨드온 알림이 막혀 있어요. 휴대폰 설정 → 알림에서 '허용'으로 바꾼 다음 다시 눌러 주세요.";
    case "login":
      return "로그인이 풀려서 켜지 못했어요. 다시 로그인한 다음 눌러 주세요.";
    case "not-ready":
      return "휴대폰 알림은 아직 준비 중이에요. 그동안은 알림함에서 확인해 주세요.";
    case "no-worker":
      return opts.ios
        ? "알림 받을 준비가 아직 안 됐어요. 홈 화면의 씨드온을 완전히 껐다가 다시 열고 눌러 주세요."
        : "알림 받을 준비가 아직 안 됐어요. 씨드온 화면을 닫았다가 다시 열고 눌러 주세요.";
    case "phone-failed":
      return opts.ios
        ? "아이폰은 홈 화면에 추가한 씨드온에서만 켤 수 있어요. 홈 화면의 씨드온 아이콘으로 열었는지 확인하고 다시 눌러 주세요."
        : "이 폰이 알림 받을 준비를 하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
    case "save-failed":
      return "저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.";
    case "not-confirmed":
      return "켜졌는지 확인하지 못했어요. 다시 눌러 주세요.";
  }
}

/**
 * 서비스워커가 알림을 띄워도 되는지 (PR #129 재검사 P1).
 * 폰에 「구독할 때 계정」(owner)과 「지금 로그인한 계정」(current)을 표시해 두고,
 * **둘 다 있고 같을 때만** 띄운다. 로그아웃했거나 다른 계정으로 바뀌었으면 띄우지 않는다.
 * public/sw.js는 이 파일을 못 불러와서 같은 판단을 직접 적어 둔다(시험이 확인).
 */
export function pushShowAllowed(owner: string | null | undefined, current: string | null | undefined): boolean {
  return typeof owner === "string" && owner.length > 0 && owner === current;
}

/** 폰에 표시해 두는 곳 — sw.js와 같은 글자여야 한다(시험이 확인). 계정 id가 아니라 그 해시만 적는다. */
export const PUSH_MARK_CACHE = "seedon-push-owner";
export const PUSH_MARK_OWNER = "/__seedon/push-owner";
export const PUSH_MARK_CURRENT = "/__seedon/push-current";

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
  | "unknown" // 서버에 켜져 있는지 확인하지 못함(꺼짐으로 속이지 않는다)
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
  /** 서버에도 이 폰 주소가 있는지. null = 확인하지 못함 */
  subscribed: boolean | null;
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
  if (e.subscribed === null) return "unknown";
  return e.subscribed && e.permission === "granted" ? "on" : "off";
}

/**
 * 시범 기간 「누구에게 보내도 되나」 허용 목록 (로드 결정 2026-12-08).
 *
 * 휴대폰 알림은 로드 OK 전까지 **테스트 계정에만** 보낸다. 운영자가 환경 변수
 * PUSH_ALLOWED_USER_IDS 에 학생 id를 쉼표로 적은 계정만 받는다.
 * **비어 있거나 없으면 아무에게도 안 보낸다**(안전 쪽 기본값). 실수로 WEB_PUSH_ENABLED=1만
 * 켜도 실제 학생에게 가지 않게 하려는 장치다.
 * 예약 작업(lib/web-push-server.ts)과 시험 발송(/api/push/test, scripts/push-try.mjs)이 모두 이걸 거친다.
 * 그리고 보내기 바로 앞에서 「그 주소의 지금 주인」을 lib/web-push-guard.ts 로 한 번 더 본다.
 */
export function parseAllowedUserIds(raw: string | null | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase()) // UUID 대소문자 차이로 세 길의 판단이 갈리지 않게
      .filter(Boolean)
  );
}

/** 받을 학생 중 허용 목록에 있는 사람만 남긴다. 목록이 비어 있으면 아무도 안 남는다. */
export function allowedPushTargets(userIds: readonly string[], allowed: ReadonlySet<string>) {
  const users = [...new Set(userIds)];
  const targets = users.filter((id) => allowed.has(id.toLowerCase()));
  return { targets, notAllowed: users.length - targets.length, noAllowlist: allowed.size === 0 };
}
