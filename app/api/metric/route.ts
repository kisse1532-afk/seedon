import { createHash, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { checkAge } from "@/lib/age";
import {
  METRIC_BODY_MAX,
  RATE_PER_KEY_PER_MIN,
  RATE_TOTAL_PER_MIN,
  RateWindow,
  isCountableStudent,
  parseBearer,
  parseMetricRequest,
} from "@/lib/metrics";

/**
 * POST /api/metric — 시범 지표 「+1」을 받는 유일한 문 (조각 6, #126).
 *
 * 로드 결정 2026.12.07: **로그인한 학생만** 센다.
 *  - 로그인 열쇠가 없거나 확인이 안 되면 401, 아무것도 세지 않는다.
 *  - 확인되면 서버 키로 DB 함수(count_metric)를 부른다. 함수는 계정 id를 합계 표에 남기지 않고,
 *    그날만 쓰는 비밀 소금으로 만든 가림값으로 「같은 학생·같은 공고는 하루 한 번」만 막는다.
 *    날이 바뀌면 소금과 가림값을 지운다. 운영자 계정도 함수가 뺀다.
 *    합격 숫자(result_passed)는 가림값도 만들지 않고 날짜별 합계만 올린다(검사 #136 P1).
 *
 * 여기서 하는 검사
 *  1. 다른 사이트에서 보낸 요청은 거절(Origin·Sec-Fetch-Site)
 *  2. 크기 제한 — 길이 머리말이 없어도 실제로 읽는 글자 수를 METRIC_BODY_MAX로 자른다
 *  3. 내용은 「무엇·공고」 두 칸만, 허용된 이름만(lib/metrics.ts parseMetricRequest). +1 고정.
 *     합격 숫자(result_passed)에 공고가 붙어 오면 거절한다(검사 #136 P1 — 공고 없이 숫자만)
 *  4. 실제 사이트(Vercel production)에서만 센다. 미리보기·로컬은 받기만 하고 세지 않는다
 *  5. 로그인 확인(Supabase에 열쇠를 물어봄)
 *  5-1. **학생인지 확인**(검사 #126 P1) — 그 계정의 회원 정보(user_profiles)를 서버 키로 읽어
 *     청소년(role='youth')이고 만 14세 확인이 된 계정만 센다. 어른(선생님·보호자) 계정, 회원 정보를
 *     안 채운 계정, 운영자 계정은 204로 받기만 하고 세지 않는다(lib/metrics.ts isCountableStudent).
 *     회원 정보를 못 읽으면 세지 않는다(503).
 *  6. 한 계정이 1분에 너무 많이 보내면 멈춤(RateWindow). 계정 id는 서버가 켜질 때 만든 무작위
 *     글자와 섞은 값으로만 1분 동안 메모리에서 센다. 접속 주소(IP)는 읽지 않는다
 *  7. 게시 중인 실제 공고인지·하루 한 번인지는 DB 함수가 다시 본다(합격 숫자는 하루 전체 상한만)
 *
 * 로그를 남기지 않는다. 쿠키를 읽지 않는다.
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

/** 본문을 max 바이트까지만 읽는다. 넘으면 null */
async function readCapped(req: NextRequest, max: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply(403);
  if (Number(req.headers.get("content-length") ?? 0) > METRIC_BODY_MAX) return reply(413);

  const token = parseBearer(req.headers.get("authorization"));
  if (!token) return reply(401); // 로그인 안 한 학생은 세지 않는다

  let text: string | null;
  try {
    text = await readCapped(req, METRIC_BODY_MAX);
  } catch {
    return reply(400);
  }
  if (text === null) return reply(413);
  const payload = parseMetricRequest(text);
  if (!payload) return reply(400);

  // 실제 사이트에서만 센다. 미리보기 배포·로컬에서 연 화면은 받은 척만(실서비스 숫자에 섞이지 않게).
  if (process.env.VERCEL_ENV !== "production") return reply(204);
  if (!supabaseAdmin) return reply(503);

  const { data, error: authError } = await supabaseAdmin.auth.getUser(token);
  const userId = data?.user?.id;
  if (authError || !userId) return reply(401);

  // 로그인한 「학생」만 센다 — 어른·회원 정보 없는 계정·운영자는 받기만 하고 안 센다.
  const { data: profile, error: profileError } = await supabaseAdmin
    .from("user_profiles")
    .select("role, birth_year, birthday_passed, is_internal")
    .eq("user_id", userId)
    .maybeSingle();
  if (profileError) return reply(503);
  const ageOk = Boolean(profile) && checkAge(profile?.birth_year, profile?.birthday_passed).ok;
  if (!isCountableStudent(profile ?? null, ageOk)) return reply(204);

  const key = createHash("sha256").update(SALT + userId).digest("hex").slice(0, 16);
  if (!limiter.allow(key, Date.now())) return reply(429);

  const { error } = await supabaseAdmin.rpc("count_metric", { ...payload, p_user: userId });
  return reply(error ? 503 : 204);
}
