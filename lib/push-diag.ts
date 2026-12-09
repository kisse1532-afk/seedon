/**
 * 휴대폰 알림 켜기 진단 — 폰이 「왜 안 켜졌는지」를 서버 로그로 알려 준다 (2026-12-09).
 *
 * 로드가 아이폰에서 「켜지 못했어요」를 봤는데, 그 폰을 개발자가 직접 볼 수 없었다.
 * 그래서 켜기를 누를 때마다(성공이든 실패든) 폰이 짧은 진단 한 줄을 /api/push/diag 로 보낸다.
 * 서버는 DB에 저장하지 않고 로그(`[push-diag]`)에 한 줄만 남긴다.
 *
 * **보내지 않는 것**: 계정 id·이메일·구독 주소(endpoint)·키·IP. 아래 PUSH_DIAG_FIELDS에 있는 칸만 받고,
 * 나머지는 서버가 버린다(sanitizePushDiag). 오류 메시지에 주소가 섞여 있으면 `[url]`로 가린다.
 */

export const PUSH_DIAG_MAX_BYTES = 2048;

/**
 * 시험 기간에만 연다 — 이 시각(2026-12-24 한국 시간 하루 끝) 뒤로는 204만 주고 아무것도 남기지 않는다.
 * 분당 제한이 서버 인스턴스마다 따로라(PR #134 검사 P1) 무한정 열어 두지 않는다.
 * 일찍 끄려면 이 값을 지난 시각으로 바꾸면 된다.
 */
export const PUSH_DIAG_UNTIL = Date.parse("2026-12-25T00:00:00+09:00");

export function pushDiagOpen(now: number = Date.now()): boolean {
  return now < PUSH_DIAG_UNTIL;
}

/**
 * 우리 사이트 화면에서 보낸 요청만 받는다. 브라우저가 붙이는 Sec-Fetch-Site가 있으면 same-origin이어야 하고,
 * Origin은 반드시 있어야 하며 요청 받은 주소(host)와 같아야 한다. (curl처럼 머리글을 꾸미는 호출은
 * 못 막지만, 다른 사이트에 심은 스크립트로 남의 브라우저를 빌려 쌓는 건 막는다.)
 */
export function isSameOriginDiag(h: { get(name: string): string | null }): boolean {
  const site = h.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = h.get("origin");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host.split(",")[0].trim();
  } catch {
    return false;
  }
}

/**
 * 본문을 최대 max 바이트까지만 읽는다. 넘으면 읽기를 멈추고 null. 다 읽기 전에 버퍼링하지 않는다.
 */
export async function readCapped(body: ReadableStream<Uint8Array> | null, max: number): Promise<string | null> {
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const all = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    all.set(c, off);
    off += c.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(all);
  } catch {
    return null;
  }
}
export const PUSH_DIAG_MSG_MAX = 200;

/** 켜기 결과 이유. "ok" = 켜졌어요, "exception" = 예상 못 한 예외 */
const REASONS = new Set([
  "ok",
  "dismissed",
  "denied",
  "login",
  "not-ready",
  "no-worker",
  "phone-failed",
  "save-failed",
  "not-confirmed",
  "other-account",
  "exception",
]);

/** 어디서 멈췄는지(켜기 순서대로) */
const STEPS = new Set(["permission", "session", "worker", "existing", "subscribe", "register", "confirm", "done"]);
const SW_STATES = new Set(["active", "waiting", "installing", "none", "error"]);
const PERMISSIONS = new Set(["granted", "denied", "default", "unsupported"]);

export type PushDiag = {
  reason: string;
  step: string | null;
  ios: boolean;
  iosVersion: string | null;
  standalone: boolean;
  permission: string;
  pushManager: boolean;
  sw: string;
  httpStatus: number | null;
  errName: string | null;
  errMsg: string | null;
  at: string;
};

export const PUSH_DIAG_FIELDS = [
  "reason",
  "step",
  "ios",
  "iosVersion",
  "standalone",
  "permission",
  "pushManager",
  "sw",
  "httpStatus",
  "errName",
  "errMsg",
  "at",
] as const;

/** UA → 아이폰인지, iOS 버전("17.4" 같은 것). 아이패드 데스크톱 모드는 maxTouchPoints로 판단 */
export function iosFromUa(ua: string, maxTouchPoints = 0): { ios: boolean; iosVersion: string | null } {
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1);
  if (!ios) return { ios: false, iosVersion: null };
  const m = ua.match(/OS (\d+)[_.](\d+)(?:[_.](\d+))?/) ?? ua.match(/Version\/(\d+)\.(\d+)(?:\.(\d+))?/);
  const iosVersion = m ? [m[1], m[2], m[3]].filter(Boolean).join(".") : null;
  return { ios, iosVersion };
}

/**
 * 오류 메시지 → 앞 200자. 사람·기기를 알아볼 수 있는 모양은 가린다(PR #134 검사 P2):
 * 주소(URL), 이메일, UUID(계정 id 모양), IP, 전화번호, 20자 넘는 영숫자 덩어리(키·토큰 모양).
 */
export function cleanErrMsg(msg: unknown): string | null {
  if (typeof msg !== "string" || !msg) return null;
  return msg
    .slice(0, 2000)
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[url]")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[uuid]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}\b/gi, "[ip]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone]")
    .replace(/[A-Za-z0-9_\-+/=]{21,}/g, "[token]")
    .slice(0, PUSH_DIAG_MSG_MAX);
}

function str(v: unknown, max: number): string | null {
  return typeof v === "string" && v ? v.slice(0, max) : null;
}

/**
 * 서버에서: 받은 본문 → 허용한 칸만 남긴 진단. 형식이 틀리면 null.
 * 모르는 칸(계정 id·endpoint 등이 실수로 섞여도)은 전부 버린다.
 */
export function sanitizePushDiag(body: unknown): PushDiag | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.reason !== "string" || !REASONS.has(b.reason)) return null;
  const step = typeof b.step === "string" && STEPS.has(b.step) ? b.step : null;
  const iosVersion = typeof b.iosVersion === "string" && /^\d{1,2}(\.\d{1,2}){0,2}$/.test(b.iosVersion) ? b.iosVersion : null;
  const permission = typeof b.permission === "string" && PERMISSIONS.has(b.permission) ? b.permission : "unsupported";
  const sw = typeof b.sw === "string" && SW_STATES.has(b.sw) ? b.sw : "none";
  const httpStatus =
    typeof b.httpStatus === "number" && Number.isInteger(b.httpStatus) && b.httpStatus >= 0 && b.httpStatus < 600
      ? b.httpStatus
      : null;
  const errName = typeof b.errName === "string" && /^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(b.errName) ? b.errName : null;
  const at = str(b.at, 40);
  return {
    reason: b.reason,
    step,
    ios: b.ios === true,
    iosVersion,
    standalone: b.standalone === true,
    permission,
    pushManager: b.pushManager === true,
    sw,
    httpStatus,
    errName,
    errMsg: cleanErrMsg(b.errMsg),
    at: at && !Number.isNaN(Date.parse(at)) ? at : new Date().toISOString(),
  };
}

/** 로그 한 줄. 칸 순서를 고정해 둔다(사람이 Vercel 로그에서 눈으로 읽기 쉽게) */
export function pushDiagLogLine(d: PushDiag): string {
  const ordered: Record<string, unknown> = {};
  for (const k of PUSH_DIAG_FIELDS) ordered[k] = d[k];
  return `[push-diag] ${JSON.stringify(ordered)}`;
}

/** 서버 인스턴스 하나에서 분당 몇 줄까지 남길지. IP는 기억하지 않는다(전체 개수만 센다) */
export function makeMinuteLimiter(max: number, now: () => number = Date.now) {
  let windowStart = 0;
  let count = 0;
  return function allow(): boolean {
    const t = now();
    if (t - windowStart >= 60_000) {
      windowStart = t;
      count = 0;
    }
    count += 1;
    return count <= max;
  };
}
