/**
 * 씨드온 서비스워커 — 두 가지만 한다:
 *  1) 인터넷이 끊긴 채로 화면을 열면 "인터넷 연결을 확인해 주세요" 안내(/offline)를 보여 준다.
 *  2) 휴대폰 알림(조각 5): 알림이 오면 늘 「새 기회가 있어요」만 띄우고, 누르면 알림함을 연다.
 *
 * 일부러 하지 않는 것 (2026.12.06 웹앱 껍데기 합의):
 *  - 화면·데이터를 저장해 두지 않는다. 저장해 두면 마감이 지난 공고나 바뀐 금액이
 *    낡은 채로 보일 수 있고, 같은 폰을 쓰는 다른 사람에게 개인정보가 남을 수 있다.
 *    저장하는 건 오프라인 안내 화면 한 장뿐이다.
 *  - 로그인·관리자·API 요청은 아예 건드리지 않는다(아래 SKIP).
 *  - 알림에 실린 내용은 읽지 않는다. 서버는 빈 알림만 보내고, 혹시 무언가 실려 와도
 *    무시하고 아래 고정 문구만 띄운다(공고 이름·분야가 잠금화면에 뜨지 않게).
 *
 * 고칠 때: 오프라인 화면을 바꿨으면 VERSION 숫자를 올린다. 그래야 폰에 깔린
 * 예전 안내 화면이 새것으로 바뀐다.
 */
const VERSION = "seedon-offline-v1";
const OFFLINE_URL = "/offline";

/** 이 주소로 시작하는 요청은 서비스워커가 손대지 않고 그대로 보낸다. */
const SKIP = ["/admin", "/api/", "/login", "/auth"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      // 알림용 계정 표시(PUSH_MARK_CACHE)는 지우지 않는다 — 지우면 켜 둔 알림이 안 뜬다
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== PUSH_MARK_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  // 화면 자체를 여는 요청(주소 입력·링크·새로고침)만 본다. 그림·글꼴·데이터 요청은 그대로 둔다.
  if (req.method !== "GET" || req.mode !== "navigate") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (SKIP.some((p) => url.pathname === p.replace(/\/$/, "") || url.pathname.startsWith(p))) return;

  // 언제나 인터넷에서 새로 받는다. 받기에 실패했을 때만 오프라인 안내를 보여 준다.
  event.respondWith(
    fetch(req).catch(async () => {
      const cached = await caches.match(OFFLINE_URL);
      return cached || Response.error();
    }),
  );
});

/* ── 휴대폰 알림 (조각 5) ─────────────────────────────────────────
   글자는 lib/web-push.ts의 PUSH_TITLE·PUSH_TAG·PUSH_OPEN_URL과 같아야 한다.
   scripts/test-web-push.mjs가 둘이 같은지, 알림 내용을 읽지 않는지 확인한다. */
const PUSH_TITLE = "새 기회가 있어요";
const PUSH_TAG = "seedon";
const PUSH_OPEN_URL = "/alerts/inbox";

/* 계정이 바뀐 폰 지키기 (PR #129 재검사 P1).
   화면(lib/push-client.ts)이 이 폰에 「구독할 때 계정」(owner)과 「지금 로그인한 계정」(current)을
   해시로 적어 둔다. 둘 다 있고 같을 때만 알림을 띄운다 — lib/web-push.ts pushShowAllowed와 같은 판단.
   로그아웃했거나 다른 계정으로 바뀐 뒤 늦게 도착한 알림은 띄우지 않고, 이 폰 구독을 끊는다.
   (그 뒤 서버가 보내면 중계 서버가 「없어진 주소」라고 답해서 서버 줄도 지워진다.) */
const PUSH_MARK_CACHE = "seedon-push-owner";
const PUSH_MARK_OWNER = "/__seedon/push-owner";
const PUSH_MARK_CURRENT = "/__seedon/push-current";

async function readMark(cache, key) {
  const res = await cache.match(key);
  return res ? res.text() : "";
}

async function pushShowAllowedHere() {
  try {
    const cache = await caches.open(PUSH_MARK_CACHE);
    const [owner, current] = await Promise.all([readMark(cache, PUSH_MARK_OWNER), readMark(cache, PUSH_MARK_CURRENT)]);
    return typeof owner === "string" && owner.length > 0 && owner === current;
  } catch {
    return false; // 확인 못 하면 띄우지 않는다(안전 쪽)
  }
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    pushShowAllowedHere().then((ok) => {
      if (!ok) {
        return self.registration.pushManager
          .getSubscription()
          .then((s) => (s ? s.unsubscribe() : false))
          .catch(() => false);
      }
      return self.registration.showNotification(PUSH_TITLE, {
        body: "",
        tag: PUSH_TAG,
        icon: "/icons/icon-192.png",
        badge: "/icons/badge-96.png",
        data: { url: PUSH_OPEN_URL },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(PUSH_OPEN_URL, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (new URL(c.url).origin === self.location.origin && "focus" in c) {
          // 이 서비스워커가 관리하지 않는 창이면 navigate가 거절된다 → 새 창으로 알림함을 연다
          return c
            .focus()
            .then((w) => (w && "navigate" in w ? w.navigate(target) : Promise.reject(new Error("no navigate"))))
            .then((w) => w || self.clients.openWindow(target))
            .catch(() => self.clients.openWindow(target));
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
