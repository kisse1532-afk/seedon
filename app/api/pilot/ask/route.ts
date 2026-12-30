import { NextResponse } from "next/server";
import { aiAnswer } from "@/lib/pilot/ai";
import { ASK_MAX_CHARS } from "@/lib/pilot/ask-hints";
import { ruleAnswer } from "@/lib/pilot/ask-rules";
import { programsOrDemo } from "@/lib/pilot/programs";
import { demoProgram, isDemoId } from "@/lib/pilot/demo";
import { limiter, readJson, sameOrigin } from "@/lib/pilot/server";

export const maxDuration = 20;
const allow = limiter(60, 60); // 서버 한 대가 1분에 받는 수(누가 물었는지는 보지 않는다)

/**
 * AI 도우미: 질문 한 줄 → 등록된 공고에서만 답한다. 질문은 저장하지 않는다.
 * 위기 말이 보이면 AI를 부르지 않고 1388을 먼저 보여 준다. AI가 안 되면 규칙판이 답한다.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await readJson(request);
  const q = typeof body?.q === "string" ? body.q.trim().slice(0, ASK_MAX_CHARS) : "";
  if (!q) return NextResponse.json({ error: "궁금한 걸 적어 주세요." }, { status: 400 });
  if (!allow("all")) return NextResponse.json({ error: "지금 질문이 많아요. 1분 뒤에 다시 해 주세요." }, { status: 429 });

  const { programs, demo, today } = await programsOrDemo();
  const focusId = typeof body?.programId === "string" ? body.programId : undefined;
  // 예시 공고 화면에서 물었으면 그 예시만 본다(실제 공고와 섞지 않는다)
  const focusDemo = focusId && isDemoId(focusId) && !demo ? demoProgram(focusId, today) : undefined;
  const pool = focusDemo ? [focusDemo] : programs;

  const ruled = ruleAnswer(q, pool, today, focusId);
  const ai = ruled.crisis || demo || focusDemo ? null : await aiAnswer(q, pool, today, focusId);
  const a = ai ?? ruled;
  return NextResponse.json({
    text: a.text,
    crisis: a.crisis || ruled.crisis,
    by: ai ? "ai" : "rules",
    demo: demo || Boolean(focusDemo),
    cards: a.programIds.flatMap((id) => pool.filter((p) => p.id === id)).map((p) => ({ id: p.id, title: p.title, org: p.org })),
  });
}
