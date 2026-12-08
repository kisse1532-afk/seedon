/**
 * 휴대폰 알림 API(/api/push/*)가 같이 쓰는 확인 — 서버에서만 (조각 5).
 *
 * 화면(브라우저)은 push_subscriptions 표를 직접 읽거나 지우지 못한다(DB 권한 자체가 없음).
 * 켜기·상태 확인·끄기는 모두 이 서버 API를 거치고, 여기서 로그인한 본인인지 확인한다.
 * 화면에 돌려주는 것은 켜짐·꺼짐 같은 상태뿐이다 — 저장된 주소는 내보내지 않는다(PR #125 검사 P1).
 */
import "server-only";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isAllowedPushEndpoint } from "@/lib/web-push";

type Ok = { userId: string; db: NonNullable<typeof supabaseAdmin>; body: unknown };

/** 로그인 확인 + 본문 읽기. 실패면 바로 돌려줄 응답을 준다. */
export async function pushRequest(request: Request): Promise<Ok | NextResponse> {
  // 운영자가 공개 키를 넣기 전(로드 OK 전)에는 받지 않는다.
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !supabaseAdmin) {
    return NextResponse.json({ error: "not-ready" }, { status: 503 });
  }
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "login" }, { status: 401 });
  const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !auth.user) return NextResponse.json({ error: "login" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  return { userId: auth.user.id, db: supabaseAdmin, body };
}

/** 본문의 { endpoint }를 꺼낸다. 알림 중계 서버 주소가 아니면 null */
export function endpointFrom(body: unknown): string | null {
  const e = (body as { endpoint?: unknown } | null)?.endpoint;
  return isAllowedPushEndpoint(e) ? e : null;
}

/** DB 오류는 코드만 남긴다 — 오류 문장에 주소가 섞여 로그에 남지 않게 */
export function logDbError(where: string, error: { code?: string } | null) {
  console.error(`[push] ${where} 실패`, error?.code ?? "unknown");
}
