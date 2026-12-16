import { NextResponse } from "next/server";
import type { TeacherRequest } from "@/lib/pilot/demo";
import { isHelpKind, isRequestStatus } from "@/lib/pilot/rules";
import { pilotDb, readJson, sameOrigin, teacherSession } from "@/lib/pilot/server";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * 이 선생님에게 온 요청만. teacher_id를 쿠키의 자리로 고정해서, 같은 학교·같은 역할이어도 남의 요청은 안 나온다.
 * 학생 계정 id·맞춤 설정은 읽지 않는다.
 */
export async function GET() {
  const me = await teacherSession();
  const db = pilotDb();
  if (me?.mode !== "live" || !db) return fail("다시 들어와 주세요.", 401);
  const { data, error } = await db
    .from("teacher_requests")
    .select("id, name_tag, program_id, kinds, status, created_at, programs(title, apply_deadline)")
    .eq("teacher_id", me.id)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return fail("불러오지 못했어요.", 503);
  const requests: TeacherRequest[] = (data ?? []).map((r) => {
    const p = r.programs as unknown as { title: string; apply_deadline: string | null } | null;
    return {
      id: r.id,
      nameTag: r.name_tag,
      programId: r.program_id,
      programTitle: p?.title ?? "내려간 공고",
      deadline: p?.apply_deadline ?? null,
      kinds: (r.kinds as string[]).filter(isHelpKind),
      status: isRequestStatus(r.status) ? r.status : "new",
      createdAt: String(r.created_at).slice(0, 10),
    };
  });
  return NextResponse.json({ requests }, { headers: { "cache-control": "no-store" } });
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return fail("다시 시도해 주세요.", 403);
  const me = await teacherSession();
  const db = pilotDb();
  if (me?.mode !== "live" || !db) return fail("다시 들어와 주세요.", 401);
  const body = await readJson(request, 300);
  if (typeof body?.id !== "string" || !isRequestStatus(body.status)) return fail("다시 시도해 주세요.", 400);
  const { data, error } = await db
    .from("teacher_requests")
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq("id", body.id)
    .eq("teacher_id", me.id)
    .select("id");
  if (error) return fail("바꾸지 못했어요. 다시 눌러 주세요.", 503);
  return data?.length ? NextResponse.json({ ok: true }) : fail("학생이 요청을 거뒀어요.", 404);
}
