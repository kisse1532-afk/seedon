import {
  PUSH_DIAG_MAX_BYTES,
  makeMinuteLimiter,
  pushDiagLogLine,
  sanitizePushDiag,
} from "@/lib/push-diag";

/**
 * 휴대폰 알림 켜기 진단 받기 (2026-12-09). 규칙은 lib/push-diag.ts.
 *
 * 로그인 없이 받는다(로그인이 풀린 것 자체가 실패 이유일 수 있어서). DB에 저장하지 않고
 * `[push-diag]` 로그 한 줄만 남긴다. 계정·구독 주소·IP는 남기지 않는다.
 * 본문 2KB 넘으면 413, 형식이 틀리면 400, 분당 60줄 넘으면 조용히 버린다(그래도 204).
 */
export const dynamic = "force-dynamic";

const allow = makeMinuteLimiter(60);

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > PUSH_DIAG_MAX_BYTES) return new Response(null, { status: 413 });
  let text: string;
  try {
    text = await request.text();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (new TextEncoder().encode(text).length > PUSH_DIAG_MAX_BYTES) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const diag = sanitizePushDiag(body);
  if (!diag) return new Response(null, { status: 400 });
  if (allow()) console.log(pushDiagLogLine(diag));
  return new Response(null, { status: 204 });
}
