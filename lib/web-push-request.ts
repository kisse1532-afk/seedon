/**
 * 웹 푸시 요청 만들기 — 서버에서만 쓴다(node:crypto). 화면 코드에서 불러오지 말 것.
 *
 * 우리는 **내용 없는 빈 알림만** 보낸다(lib/web-push.ts 맨 위 설명). 그래서 이 파일은
 * 내용을 받는 자리가 아예 없다 — 알림 받을 주소(endpoint)와 운영자 열쇠(VAPID)만 받는다.
 * 내용을 암호화하는 코드도 필요 없어서 외부 패키지 없이 Node 기본 기능만 쓴다.
 *
 * VAPID: "이 알림은 씨드온 서버가 보냈다"는 서명. 공개 키는 폰이 구독할 때 쓰고(공개돼도 됨),
 * 비밀 키는 서버 환경 변수(VAPID_PRIVATE_KEY)에만 둔다. 만드는 법은 scripts/make-vapid-keys.mjs.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */
import { createPrivateKey, sign } from "node:crypto";

export type VapidKeys = {
  /** 65바이트 공개 키(0x04 + x + y), base64url */
  publicKey: string;
  /** 32바이트 비밀 키(d), base64url */
  privateKey: string;
  /** 문제가 생겼을 때 알림 중계 회사가 연락할 곳. "mailto:..." 또는 "https://..." */
  subject: string;
};

export type PushRequest = {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  /** 늘 비어 있다 — 내용을 보내지 않는다 */
  body: null;
};

/**
 * 알림을 못 받은 폰이 다시 켜질 때까지 중계 서버가 들고 있을 시간(초). **2분.**
 * 예전엔 하루였다 — 그 사이 공용 폰이 다른 계정으로 바뀌면 늦게 도착한 알림이 그 사람에게 뜰 수 있었다
 * (PR #129 재검사 P1). 「새 기회가 있어요」는 늦게 받을 필요가 없다. 못 받은 건 알림함에 그대로 있다.
 */
export const PUSH_TTL_SECONDS = 120;

const b64url = (buf: Buffer) => buf.toString("base64url");

function privateKeyObject(keys: VapidKeys) {
  const pub = Buffer.from(keys.publicKey, "base64url");
  if (pub.length !== 65 || pub[0] !== 0x04) throw new Error("VAPID 공개 키 모양이 이상해요(65바이트여야 해요).");
  const d = Buffer.from(keys.privateKey, "base64url");
  if (d.length !== 32) throw new Error("VAPID 비밀 키 모양이 이상해요(32바이트여야 해요).");
  return createPrivateKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33)), d: b64url(d) },
  });
}

/** VAPID 서명(JWT, ES256). 유효 시간은 12시간(최대 24시간까지 허용됨). */
export function vapidJwt(endpoint: string, keys: VapidKeys, now: Date = new Date()): string {
  if (!/^(mailto:|https:\/\/)/.test(keys.subject)) throw new Error("VAPID_SUBJECT는 mailto: 또는 https:// 로 시작해야 해요.");
  const header = b64url(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(now.getTime() / 1000) + 12 * 60 * 60,
    sub: keys.subject,
  };
  const payload = b64url(Buffer.from(JSON.stringify(claims)));
  const input = `${header}.${payload}`;
  const sig = sign("sha256", Buffer.from(input), { key: privateKeyObject(keys), dsaEncoding: "ieee-p1363" });
  return `${input}.${b64url(sig)}`;
}

/** 빈 알림 한 건을 보내는 요청. 받는 자리는 알림 주소뿐이다. */
export function buildEmptyPushRequest(endpoint: string, keys: VapidKeys, now: Date = new Date()): PushRequest {
  return {
    url: endpoint,
    method: "POST",
    headers: {
      Authorization: `vapid t=${vapidJwt(endpoint, keys, now)}, k=${keys.publicKey}`,
      TTL: String(PUSH_TTL_SECONDS),
      Urgency: "normal",
      "Content-Length": "0",
    },
    body: null,
  };
}

/** 중계 서버 답: 이 주소는 이제 없음(앱 지움·알림 끔) → 우리 표에서도 지운다 */
export function isGoneStatus(status: number) {
  return status === 404 || status === 410;
}
