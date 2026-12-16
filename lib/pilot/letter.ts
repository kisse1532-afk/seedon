/**
 * 추천서 초안 뼈대 — AI 없이 쓰는 기본 틀과 입력 검사.
 * 학생 이름은 받지 않는다. 글에는 「[학생 이름]」 빈칸만 들어가고, 선생님이 자기 컴퓨터에서 채운다.
 */
import { findPii, hasStigma } from "@/lib/pilot/rules";

export const STRENGTHS = [
  "성실해요", "책임감이 있어요", "친구를 잘 도와요", "끝까지 해내요",
  "호기심이 많아요", "스스로 계획을 세워요", "발표를 잘해요", "꾸준히 나아지고 있어요",
] as const;

const SENTENCE: Record<(typeof STRENGTHS)[number], string> = {
  "성실해요": "[학생 이름] 학생은 맡은 일을 미루지 않고 성실하게 해냅니다.",
  "책임감이 있어요": "맡은 역할을 끝까지 책임지는 모습을 보여 주었습니다.",
  "친구를 잘 도와요": "어려워하는 친구에게 먼저 다가가 돕는 학생입니다.",
  "끝까지 해내요": "쉽게 포기하지 않고 끝까지 해내는 힘이 있습니다.",
  "호기심이 많아요": "궁금한 것을 그냥 넘기지 않고 스스로 찾아봅니다.",
  "스스로 계획을 세워요": "해야 할 일을 스스로 계획하고 지켜 나갑니다.",
  "발표를 잘해요": "자기 생각을 또렷하게 정리해 다른 사람에게 전합니다.",
  "꾸준히 나아지고 있어요": "지난 시간 동안 꾸준히 나아지는 모습을 보여 주었습니다.",
};

export type LetterInput = { strengths: string[]; scene: string; programTitle: string };

/** 바깥에서 온 값을 맞춘다. 문제가 있으면 이유를 돌려준다. */
export function cleanLetterInput(body: unknown): { ok: LetterInput } | { error: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const strengths = Array.isArray(b.strengths)
    ? [...new Set(b.strengths.filter((s): s is string => (STRENGTHS as readonly unknown[]).includes(s)))].slice(0, 4)
    : [];
  const scene = typeof b.scene === "string" ? b.scene.trim().slice(0, 300) : "";
  const programTitle = typeof b.programTitle === "string" ? b.programTitle.trim().slice(0, 120) : "";
  if (strengths.length === 0) return { error: "장점을 하나 이상 골라 주세요." };
  const pii = findPii(`${scene}\n${programTitle}`);
  if (pii) return { error: `${pii}가 들어 있어요. 지우고 다시 눌러 주세요.` };
  if (hasStigma(scene)) return { error: "가정 형편을 나타내는 말은 빼 주세요. 학생이 한 일과 장점만 적어 주세요." };
  return { ok: { strengths, scene, programTitle } };
}

export function letterTemplate({ strengths, scene, programTitle }: LetterInput): string {
  const body = strengths.map((s) => SENTENCE[s as (typeof STRENGTHS)[number]]).join(" ");
  return [
    "추천서 (초안)",
    "",
    `저는 [학생 이름] 학생을 [기간] 동안 지도한 [선생님 성함]입니다.${programTitle ? ` 「${programTitle}」에 이 학생을 추천합니다.` : " 이 학생을 추천합니다."}`,
    "",
    body,
    "",
    scene ? `기억에 남는 일이 있습니다. ${scene}` : "[기억에 남는 일을 한두 문장으로 적어 주세요. 언제, 무엇을, 어떻게 했는지 쓰면 좋습니다.]",
    "",
    "이번 기회가 이 학생에게 좋은 경험이 되리라 믿습니다. 긍정적으로 살펴봐 주시기 바랍니다.",
    "",
    "[날짜]  [학교]  [선생님 성함]",
  ].join("\n");
}
