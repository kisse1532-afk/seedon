import { NextResponse } from "next/server";
import { cleanCode, cleanNameTag, isHelpKind } from "@/lib/pilot/rules";
import { limiter, pilotDb, readJson, sameOrigin, studentFrom } from "@/lib/pilot/server";

const allow = limiter(10, 300);
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** 학생이 「선생님께 요청하기」를 눌렀을 때. 번호를 받은 그 선생님 한 명에게만 간다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("다시 시도해 주세요.", 403);
  const db = pilotDb();
  if (!db) return fail("demo", 503);
  const userId = await studentFrom(request);
  if (!userId) return fail("로그인한 학생만 요청할 수 있어요.", 401);
  if (!allow(userId)) return fail("조금 뒤에 다시 눌러 주세요.", 429);

  const body = await readJson(request);
  const no = cleanCode(body?.teacherNo);
  const tag = cleanNameTag(body?.nameTag);
  const kinds = Array.isArray(body?.kinds) ? [...new Set(body.kinds.filter(isHelpKind))] : [];
  if (!no || !tag || kinds.length === 0 || typeof body?.programId !== "string") return fail("빈칸을 확인해 주세요.", 400);

  const { data: teacher } = await db
    .from("school_teachers")
    .select("id")
    .eq("teacher_no", no)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (!teacher) return fail("선생님 번호가 맞는지 다시 확인해 주세요.", 404);
  const { data: program } = await db.from("programs").select("id").eq("id", body.programId).eq("status", "published").maybeSingle();
  if (!program) return fail("지금은 안내를 내려둔 공고예요.", 404);

  // 같은 선생님께 같은 공고를 다시 부탁하면 새 줄을 만들지 않고 그 요청을 고쳐서 다시 「새 요청」으로
  const { error } = await db.from("teacher_requests").upsert(
    { student_id: userId, teacher_id: teacher.id, program_id: program.id, name_tag: tag, kinds, status: "new", updated_at: new Date().toISOString() },
    { onConflict: "student_id,teacher_id,program_id" },
  );
  return error ? fail("보내지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503) : NextResponse.json({ ok: true });
}

/** 학생이 보낸 요청을 거두기 — 그 공고로 보낸 것 전부. 선생님 화면에서 바로 사라진다. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return fail("다시 시도해 주세요.", 403);
  const db = pilotDb();
  if (!db) return fail("demo", 503);
  const userId = await studentFrom(request);
  if (!userId) return fail("다시 로그인해 주세요.", 401);
  const body = await readJson(request, 300);
  if (typeof body?.programId !== "string") return fail("다시 시도해 주세요.", 400);
  const { error } = await db.from("teacher_requests").delete().eq("student_id", userId).eq("program_id", body.programId);
  return error ? fail("취소하지 못했어요. 다시 눌러 주세요.", 503) : NextResponse.json({ ok: true });
}
