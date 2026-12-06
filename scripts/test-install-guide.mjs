// 웹앱 껍데기 시험 — `node --test scripts/test-install-guide.mjs`
//  1) 「홈 화면에 추가하는 법」 안내가 폰·브라우저를 맞게 가리는지 (lib/install-guide.ts)
//  2) 서비스워커(public/sw.js)가 로그인·관리자·API 요청을 건드리지 않는지
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { detectInstallEnv, kakaoOpenExternalUrl } from "../lib/install-guide.ts";

const UA = {
  iosSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iosChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iosKakao:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.4.5",
  androidKakao:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36;KAKAOTALK 2410430",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 309.0.0.40.113 Android",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  samsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  ipadAsMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windowsChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

test("폰·브라우저를 맞게 가린다", () => {
  assert.equal(detectInstallEnv(UA.iosSafari), "ios-safari");
  assert.equal(detectInstallEnv(UA.iosChrome), "ios-other");
  assert.equal(detectInstallEnv(UA.iosKakao), "kakao");
  assert.equal(detectInstallEnv(UA.androidKakao), "kakao");
  assert.equal(detectInstallEnv(UA.androidInstagram), "inapp");
  assert.equal(detectInstallEnv(UA.androidChrome), "android");
  assert.equal(detectInstallEnv(UA.samsung), "android");
  assert.equal(detectInstallEnv(UA.ipadAsMac, false, 5), "ios-safari");
  assert.equal(detectInstallEnv(UA.ipadAsMac, false, 0), "desktop");
  assert.equal(detectInstallEnv(UA.windowsChrome), "desktop");
});

test("홈 화면에서 연 경우는 어느 폰이든 '이미 추가함'", () => {
  assert.equal(detectInstallEnv(UA.iosSafari, true), "installed");
  assert.equal(detectInstallEnv(UA.androidKakao, true), "installed");
});

test("카카오톡 바깥 브라우저 열기 주소", () => {
  assert.equal(
    kakaoOpenExternalUrl("https://seedon.vercel.app/install"),
    "kakaotalk://web/openExternal?url=https%3A%2F%2Fseedon.vercel.app%2Finstall",
  );
});

// ── 서비스워커 ─────────────────────────────────────────────
function loadServiceWorker({ offline = false } = {}) {
  const listeners = {};
  const self = {
    location: { origin: "https://seedon.vercel.app" },
    addEventListener: (type, fn) => (listeners[type] = fn),
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() },
  };
  const opened = [];
  const caches = {
    open: async (name) => ({ add: async (req) => opened.push([name, req.url]) }),
    keys: async () => [],
    match: async () => "OFFLINE_PAGE",
  };
  class FakeRequest {
    constructor(url) {
      this.url = url;
    }
  }
  const src = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
  vm.runInNewContext(src, { self, caches, Request: FakeRequest, URL, Response, fetch: async () => {
      if (offline) throw new TypeError("Failed to fetch");
      return "NETWORK";
    },
  });
  return { listeners, opened };
}

/** fetch 이벤트를 흉내 낸다. 서비스워커가 손을 댔으면 respondWith에 넘긴 응답을 돌려준다. */
async function dispatch(listeners, path, { mode = "navigate", method = "GET", origin = "https://seedon.vercel.app" } = {}) {
  let response;
  listeners.fetch({
    request: { url: origin + path, mode, method },
    respondWith: (p) => (response = p),
  });
  return response === undefined ? "untouched" : await response;
}

test("서비스워커는 오프라인 안내 한 장만 저장한다", async () => {
  const { listeners, opened } = loadServiceWorker();
  const waits = [];
  listeners.install({ waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  assert.deepEqual(opened.map(([, url]) => url), ["/offline"]);
});

test("로그인·관리자·API 요청은 건드리지 않는다", async () => {
  const { listeners } = loadServiceWorker();
  for (const path of ["/admin", "/admin/login", "/admin/programs/1", "/api/apply", "/login", "/login?next=/mypage", "/auth/callback"]) {
    assert.equal(await dispatch(listeners, path), "untouched", path);
  }
});

test("화면 여는 요청이 아니거나 다른 사이트면 건드리지 않는다", async () => {
  const { listeners } = loadServiceWorker();
  assert.equal(await dispatch(listeners, "/", { mode: "cors" }), "untouched");
  assert.equal(await dispatch(listeners, "/", { method: "POST" }), "untouched");
  assert.equal(await dispatch(listeners, "/", { origin: "https://example.com" }), "untouched");
});

test("보통 화면은 인터넷에서 새로 받는다", async () => {
  const { listeners } = loadServiceWorker();
  assert.equal(await dispatch(listeners, "/"), "NETWORK");
  assert.equal(await dispatch(listeners, "/install"), "NETWORK");
});

test("인터넷이 끊기면 오프라인 안내를 보여 준다", async () => {
  const { listeners } = loadServiceWorker({ offline: true });
  assert.equal(await dispatch(listeners, "/programs/edu-01"), "OFFLINE_PAGE");
});
