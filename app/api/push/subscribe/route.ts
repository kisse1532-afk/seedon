import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { parseSubscription } from "@/lib/web-push";

/**
 * 휴대폰 알림 켜기 — 이 폰의 "알림 받을 주소"를 로그인한 학생 계정에 붙인다 (조각 5).
 *
 * 왜 화면이 표에 직접 안 넣고 여기를 거치나:
 *  - 같은 폰을 형제·친구가 번갈아 로그인하면, 그 폰 줄은 마지막에 켠 사람 것이어야 한다.
 *    그런데 다른 사람 줄은 화면(본인만 보는 권한)에서 보이지도 고치지도 못한다.
 *  - 알림 주소가 정말 브라우저 회사의 알림 서버인지 여기서 한 번 더 확인한다(lib/web-push.ts).
 *
 * 끄기는 여기를 거치지 않는다 — 화면이 본인 줄을 직접 지운다(RLS로 본인 것만 지워짐).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // 운영자가 공개 키를 넣기 전(로드 OK 전)에는 받지 않는다.
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !supabaseAdmin) {
    return NextResponse.json({ error: "not-ready" }, { status: 503 });
  }
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ error: "login" }, { status: 401 });
  const { data: auth, error: authError } = await supabaseAdmin.auth.getUser(token);
  if (authError || !auth.user) return NextResponse.json({ error: "login" }, { status: 401 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const sub = parseSubscription((raw as { subscription?: unknown } | null)?.subscription);
  if (!sub) return NextResponse.json({ error: "bad" }, { status: 400 });

  const { error } = await supabaseAdmin
    .from("push_subscriptions")
    .upsert({ user_id: auth.user.id, ...sub, last_sent_at: null }, { onConflict: "endpoint" });
  if (error) {
    console.error("[push/subscribe] 저장 실패", error.message);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
