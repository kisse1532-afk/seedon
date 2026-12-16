import { NextResponse } from "next/server";
import { DEMO_SCHOOL_CODE } from "@/lib/pilot/demo";
import { cleanCode, isTeacherRole } from "@/lib/pilot/rules";
import { TEACHER_COOKIE, TEACHER_DAYS, limiter, newSecret, newTeacherNo, pilotDb, readJson, sameOrigin, sha256 } from "@/lib/pilot/server";

const allow = limiter(20, 20); // 코드 찍어 보기를 느리게
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const cookie = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

/** 학교 초대 코드 + 역할 → 선생님 자리 만들기. 코드가 같아도 자리는 사람마다 따로다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("다시 시도해 주세요.", 403);
  const body = await readJson(request, 300);
  const code = cleanCode(body?.code);
  const role = body?.role;
  if (!code) return fail("학교에서 받은 초대 코드를 적어 주세요.", 400);
  if (!isTeacherRole(role)) return fail("맡은 역할을 골라 주세요.", 400);

  if (code === DEMO_SCHOOL_CODE) {
    const res = NextResponse.json({ ok: true });
    res.cookies.set(TEACHER_COOKIE, `demo.${role}`, cookie(60 * 60 * 12));
    return res;
  }

  const db = pilotDb();
  if (!db) return fail(`지금은 시연 모드라 시연용 코드(${DEMO_SCHOOL_CODE})로만 들어갈 수 있어요.`, 403);
  if (!allow("join")) return fail("잠시 뒤 다시 시도해 주세요.", 429);
  const secret = newSecret();
  const { data, error } = await db.rpc("join_school", {
    p_code_hash: sha256(code),
    p_role: role,
    p_teacher_no: newTeacherNo(),
    p_token_hash: sha256(secret),
    p_days: TEACHER_DAYS,
  });
  if (error) return fail("들어가지 못했어요. 다시 눌러 주세요.", 503);
  if (!data) return fail("코드가 맞지 않거나 기한이 끝났어요. 학교 담당자에게 새 코드를 받아 주세요.", 404);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(TEACHER_COOKIE, secret, cookie(60 * 60 * 24 * TEACHER_DAYS));
  return res;
}

/** 나가기 — 이 브라우저에서만 닫는다 */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return fail("다시 시도해 주세요.", 403);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(TEACHER_COOKIE);
  return res;
}
