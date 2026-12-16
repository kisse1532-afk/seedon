import { isDemoId } from "@/lib/pilot/demo";
import { isOutcomeKind } from "@/lib/pilot/rules";
import { limiter, pilotDb, readJson, sameOrigin, studentFrom } from "@/lib/pilot/server";

const allow = limiter(30, 600);
const reply = (status: number) => new Response(null, { status, headers: { "cache-control": "no-store" } });

/** 「아직 못 했어요」 이유·결과 +1. 로그인한 학생만, 합계만. 실제 사이트에서만 센다(app/api/metric과 같은 규칙). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply(403);
  const db = pilotDb();
  if (!db || process.env.VERCEL_ENV !== "production") return reply(204);
  const body = await readJson(request, 300);
  if (!isOutcomeKind(body?.kind) || typeof body?.programId !== "string" || isDemoId(body.programId)) return reply(400);
  const userId = await studentFrom(request);
  if (!userId) return reply(401);
  if (!allow(userId)) return reply(429);
  const { error } = await db.rpc("count_outcome", { p_kind: body.kind, p_program_id: body.programId, p_user: userId });
  return reply(error ? 503 : 204);
}
