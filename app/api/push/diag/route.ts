import {
  PUSH_DIAG_MAX_BYTES,
  isSameOriginDiag,
  makeMinuteLimiter,
  pushDiagLogLine,
  pushDiagOpen,
  readCapped,
  sanitizePushDiag,
} from "@/lib/push-diag";

/**
 * 휴대폰 알림 켜기 진단 받기 (2026-12-09). 규칙은 lib/push-diag.ts.
 *
 * 로그인 없이 받는다(로그인이 풀린 것 자체가 실패 이유일 수 있어서). DB에 저장하지 않고
 * `[push-diag]` 로그 한 줄만 남긴다. 계정·구독 주소·IP는 남기지 않는다.
 *
 * 남용 막기(PR #134 검사 P1 — 분당 제한이 인스턴스마다 따로라 그것만으로는 부족하다):
 *  - 시험 기간(PUSH_DIAG_UNTIL, 2026-12-24 한국 시간)이 지나면 아무것도 남기지 않는다
 *  - 우리 사이트 화면에서 보낸 요청(같은 출처)만 받는다
 *  - Content-Length가 없거나 2KB 넘으면 읽지 않고, 읽을 때도 2KB까지만 읽는다
 *  - 한 요청은 로그 한 줄, 칸마다 길이 상한(sanitizePushDiag)
 * 버리는 경우에도 늘 204 — 무엇에 걸렸는지 알려 주지 않는다.
 */
export const dynamic = "force-dynamic";

const allow = makeMinuteLimiter(60);
const NO_CONTENT = () => new Response(null, { status: 204 });

export async function POST(request: Request) {
  if (!pushDiagOpen()) return NO_CONTENT();
  if (!isSameOriginDiag(request.headers)) return NO_CONTENT();
  const declared = request.headers.get("content-length");
  if (!declared || !/^\d+$/.test(declared) || Number(declared) > PUSH_DIAG_MAX_BYTES) return NO_CONTENT();

  const text = await readCapped(request.body, PUSH_DIAG_MAX_BYTES);
  if (text === null) return NO_CONTENT();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NO_CONTENT();
  }
  const diag = sanitizePushDiag(body);
  if (diag && allow()) console.log(pushDiagLogLine(diag));
  return NO_CONTENT();
}
