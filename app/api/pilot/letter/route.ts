import { NextResponse } from "next/server";
import { aiLetter } from "@/lib/pilot/ai";
import { cleanLetterInput, letterTemplate } from "@/lib/pilot/letter";
import { limiter, readJson, sameOrigin, teacherSession } from "@/lib/pilot/server";

export const maxDuration = 30;
const allow = limiter(10, 60);

/** 추천서 초안 뼈대. 넣은 글도 만든 글도 저장하지 않는다. 시연 자리는 AI를 부르지 않는다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "다시 시도해 주세요." }, { status: 403 });
  const me = await teacherSession();
  if (!me) return NextResponse.json({ error: "다시 들어와 주세요." }, { status: 401 });
  if (!allow(me.mode === "live" ? me.id : "demo")) return NextResponse.json({ error: "잠시 뒤 다시 눌러 주세요." }, { status: 429 });
  const input = cleanLetterInput(await readJson(request));
  if ("error" in input) return NextResponse.json({ error: input.error }, { status: 400 });
  const ai = me.mode === "live" ? await aiLetter(input.ok) : null;
  return NextResponse.json({ text: ai ?? letterTemplate(input.ok), by: ai ? "ai" : "template" });
}
