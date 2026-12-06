import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  METRIC_BODY_MAX,
  RATE_PER_KEY_PER_MIN,
  RATE_TOTAL_PER_MIN,
  RateWindow,
  parseMetricRequest,
} from "@/lib/metrics";

/**
 * POST /api/metric — 시범 지표 「+1」을 받는 유일한 문 (조각 6, 검사 반영 #126).
 *
 * 왜 브라우저가 DB 함수를 직접 부르지 않나
 *  - 로그인에 쓰는 Supabase 연결로 부르면 학생 계정 열쇠(토큰)가 같이 간다.
 *  - DB 함수를 공개로 열어 두면 누구나 몇만 번이고 불러 숫자를 부풀린다.
 * 그래서 DB 함수(count_metric)는 서버 키로만 부를 수 있게 닫고, 여기서 검사한 뒤 부른다.
 *
 * 여기서 하는 검사
 *  1. 실제 사이트(Vercel production)에서 온 것만 센다. 미리보기 배포는 받기만 하고 세지 않는다
 *  2. 다른 사이트에서 보낸 요청은 거절(Origin·Sec-Fetch-Site)
 *  3. 내용은 「무엇·공고」 두 칸만, 허용된 이름만, 크기 제한(lib/metrics.ts parseMetricRequest)
 *  4. 한 번 요청 = +1. 몇을 더할지 받는 칸이 없다
 *  5. 같은 곳에서 1분에 너무 많이 오면 멈춤(RateWindow). 접속 주소는 저장하지 않고,
 *     서버가 켜질 때 만든 무작위 글자와 섞어 되돌릴 수 없는 값으로 1분 동안만 메모리에서 센다
 *  6. 게시 중인 실제 공고인지는 DB 함수가 다시 본다
 *
 * 남는 위험: 주소를 여러 개 쓰는 사람은 막지 못한다. 그래도 DB 함수가 하루 상한을 두고,
 * 상한에 닿은 날은 관리자 화면에 「부풀리기 의심」으로 뜬다.
 *
 * 로그를 남기지 않는다. 계정·쿠키를 읽지 않는다.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SALT = randomBytes(16).toString("hex");
const limiter = new RateWindow(RATE_PER_KEY_PER_MIN, RATE_TOTAL_PER_MIN);

function reply(status: number) {
  return new Response(null, { status, headers: { "cache-control": "no-store" } });
}

function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403);
  if (Number(req.headers.get("content-length") ?? 0) > METRIC_BODY_MAX) return reply(413);

  let text = "";
  try {
    text = await req.text();
  } catch {
    return reply(400);
  }
  const payload = parseMetricRequest(text);
  if (!payload) return reply(400);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "none";
  const key = createHash("sha256").update(SALT + ip).digest("hex").slice(0, 16);
  if (!limiter.allow(key, Date.now())) return reply(429);

  // 미리보기 배포·로컬에서 연 화면은 세지 않는다(받은 척만). 실서비스 숫자에 섞이지 않게.
  const env = process.env.VERCEL_ENV;
  if (env && env !== "production") return reply(204);
  if (!supabaseAdmin) return reply(503);

  const { error } = await supabaseAdmin.rpc("count_metric", payload);
  return reply(error ? 503 : 204);
}
