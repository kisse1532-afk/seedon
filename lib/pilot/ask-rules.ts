/**
 * AI 도우미의 규칙판 — 등록된 공고에 적힌 글만 꺼내서 답한다. AI 키 없이도 돈다.
 *
 * 지킬 것
 *  - 공고에 없는 내용은 말하지 않는다. 안 적혀 있으면 「안 적혀 있어요」라고 하고 물어볼 곳을 알려 준다.
 *  - 되는지 안 되는지 정해 주지 않는다(절대규칙 2).
 *  - 위기 말이 보이면 공고보다 1388을 먼저 보여 준다(화면이 crisis를 보고 그린다).
 */
import type { Category, Program } from "@/lib/data";
import { hasCrisisSignal } from "@/lib/crisis";
import { REGIONS, regionAliases } from "@/lib/regions";
import { deadlineSentence, fitsFilters, isClosedNow, splitWhoCanApply, type Grade } from "@/lib/program-filter";
import { WHO_LABEL, docsFor } from "@/lib/program-docs";
import { matchCategory, rankPrograms } from "@/lib/recommend";

export type AskAnswer = {
  text: string;
  /** 근거가 된 공고. 화면이 이 id로 카드를 붙인다 */
  programIds: string[];
  crisis: boolean;
};

const SRC = { regions: REGIONS, aliases: regionAliases };
const HELP = "더 궁금하면 선생님이나 청소년전화 1388에 물어봐도 돼요.";

const gradeIn = (q: string): Grade | "" =>
  /학교\s*(안|밖)|자퇴|검정고시/.test(q) ? "out" : /고등|고\s*[1-3]/.test(q) ? "high" : /중학|중\s*[1-3]/.test(q) ? "middle" : "";
const regionIn = (q: string) => REGIONS.find((r) => regionAliases(r).some((a) => a.length >= 2 && q.includes(a))) ?? "";

const conditionLabel = (region: string, grade: Grade | "") =>
  [region, grade === "middle" ? "중학생" : grade === "high" ? "고등학생" : grade === "out" ? "학교 밖에서 지내는 청소년" : ""].filter(Boolean).join(" ");

/** 질문에 공고 이름(의 두 글자 이상 낱말 대부분)이 들어 있으면 그 공고 */
export function namedProgram(q: string, programs: Program[]): Program | undefined {
  const flat = q.replace(/\s+/g, "");
  let best: { p: Program; hit: number } | undefined;
  for (const p of programs) {
    const words = p.title.replace(/[[\]「」()<>·,—-]/g, " ").split(/\s+/).filter((w) => w.length >= 2 && !/^\d+년?$|^예시$|^청소년$|^지원(사업)?$/.test(w));
    if (words.length === 0) continue;
    const hit = words.filter((w) => flat.includes(w)).length;
    if (hit / words.length >= 0.6 && (!best || hit > best.hit)) best = { p, hit };
  }
  return best?.p;
}

/** 이름을 다 안 적어도, 한 공고 이름에만 있는 세 글자 넘는 낱말(예: 교재비)로 그 공고의 서류·마감·방법을 물으면 그 공고 */
function byUniqueWord(q: string, programs: Program[]): Program | undefined {
  if (!/서류|준비|언제|마감|어떻게|방법|누가/.test(q)) return undefined;
  const words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
  for (const w of words) {
    const hits = programs.filter((p) => p.title.includes(w));
    if (hits.length === 1) return hits[0];
  }
  return undefined;
}

const docsText = (p: Program) => {
  const docs = docsFor(p.id);
  return docs
    ? `필요한 서류는 ${docs.items.map((i) => `${i.name}(${i.who.map((w) => WHO_LABEL[w]).join("·")})`).join(", ")}예요. ${docs.note ?? ""}`.trim()
    : "필요한 서류는 씨드온에 아직 안 적혀 있어요. 공식 공고에서 확인해 주세요.";
};

/** 한 공고에 대한 질문 */
function aboutOne(q: string, p: Program, today: string): string {
  const { how, who } = splitWhoCanApply(p.apply_method);
  const parts: string[] = [];
  if (/서류|준비물|준비해|떼/.test(q)) parts.push(docsText(p));
  if (/언제|마감|기간|며칠/.test(q)) parts.push(deadlineSentence(p, today));
  if (/나도|누가|조건|대상|될까|되나|돼요\?|자격|학년|몇\s*살/.test(q)) {
    const w = p.who_text?.trim() || who;
    parts.push(
      w
        ? `공고에는 이렇게 적혀 있어요. "${w}" 내가 되는지는 씨드온이 정해 줄 수 없어서, 헷갈리면 선생님께 물어보는 게 제일 정확해요.`
        : "누가 신청할 수 있는지는 씨드온에 아직 안 적혀 있어요. 공식 공고를 보거나 선생님께 물어봐 주세요.",
    );
  }
  if (/어떻게|방법|신청하(려|고|는)|어디서/.test(q)) parts.push(how || "신청 방법은 공식 공고에서 확인해 주세요.");
  if (parts.length === 0) parts.push(p.description, deadlineSentence(p, today));
  return `「${p.title}」 이야기예요.\n${parts.join("\n")}`;
}

export function ruleAnswer(question: string, programs: Program[], today: string, focusId?: string): AskAnswer {
  const q = question.trim();
  const crisis = hasCrisisSignal(q);
  if (crisis) {
    const ids = programs.filter((p) => p.category === "counseling" && !isClosedNow(p, today)).slice(0, 2).map((p) => p.id);
    return { crisis, programIds: ids, text: "말해줘서 고마워요. 지금은 공고보다 사람과 이야기하는 게 먼저예요. 청소년전화 1388은 24시간 열려 있고, 이름을 안 밝혀도 돼요." };
  }

  const listing = /있어요|있나|찾아|추천해|알려줘|뭐가\s*있|제일|가까운\s*거|가까운\s*게/.test(q);
  const named = namedProgram(q, programs) ?? (listing ? undefined : byUniqueWord(q, programs));
  const one = named ?? (listing ? undefined : programs.find((p) => p.id === focusId));
  if (one) return { crisis, programIds: [one.id], text: aboutOne(q, one, today) };

  if (/서류/.test(q) && !matchCategory(q)) {
    const withDocs = programs.filter((p) => docsFor(p.id) && !isClosedNow(p, today)).slice(0, 3);
    return {
      crisis,
      programIds: withDocs.map((p) => p.id),
      text: withDocs.length
        ? "서류는 공고마다 달라요. 아래 공고는 필요한 서류를 정리해 뒀어요. 공고 이름을 같이 적어주면 그 공고 서류만 알려줄게요."
        : "서류는 공고마다 달라요. 궁금한 공고 이름을 같이 적어 주세요.",
    };
  }

  const open = programs.filter((p) => !isClosedNow(p, today));
  const grade = gradeIn(q);
  const region = regionIn(q);
  const fits = open.filter((p) => fitsFilters(p, { grade, region, categories: [] }, SRC));

  if (/마감/.test(q)) {
    const soon = fits
      .filter((p) => p.apply_deadline)
      .sort((a, b) => a.apply_deadline!.localeCompare(b.apply_deadline!))
      .slice(0, 3);
    return soon.length
      ? { crisis, programIds: soon.map((p) => p.id), text: `마감이 가까운 순서로 ${soon.length}개예요. 제일 빠른 건 「${soon[0].title}」이고, ${deadlineSentence(soon[0], today)}` }
      : { crisis, programIds: [], text: `지금 마감일이 정해진 공고는 없어요. 아무 때나 신청하는 공고는 공고 목록에서 볼 수 있어요. ${HELP}` };
  }

  const category: Category | null = matchCategory(q.toLowerCase());
  // 학년·지역만 말했으면 좁은 공고가 앞서지 않게, 마감이 가까운 것부터 분야마다 하나씩
  if (!category && (grade || region) && fits.length > 0) {
    // 마감 있는 것 → 바로 쓰는 것 → 본인이 신청하는 것 → 나머지
    const order = (p: Program) => p.apply_deadline ?? (p.enrollment_status === "언제든 이용" ? "9997" : p.enrollment_status === "상시 신청" ? "9998" : "9999");
    const soonest = [...fits].sort((a, b) => order(a).localeCompare(order(b)));
    const picks = soonest.filter((p, i) => soonest.findIndex((x) => x.category === p.category) === i).slice(0, 3);
    return { crisis, programIds: picks.map((p) => p.id), text: `${conditionLabel(region, grade)} 조건으로 씨드온에 올라온 공고에서 분야마다 하나씩 ${picks.length}개를 골랐어요. 관심 있는 분야를 같이 적어주면 더 맞는 걸 찾아줄게요.` };
  }
  const { items } = rankPrograms(q, category ? fits.filter((p) => p.category === category) : fits, { today, limit: 3 });
  const ids = items.map((i) => i.program.id);
  if ((category || grade || region) && ids.length > 0) {
    const cond = conditionLabel(region, grade);
    return { crisis, programIds: ids, text: `${cond ? `${cond} 조건으로 ` : ""}씨드온에 올라온 공고에서 ${ids.length}개를 찾았어요. 눌러서 「신청 전 안내」를 확인해 보세요.` };
  }
  return {
    crisis,
    programIds: category || grade || region ? [] : ids,
    text:
      category || grade || region
        ? `지금 씨드온에 올라온 공고 중에는 딱 맞는 게 없어요. 없는 공고를 지어내지 않고, 새로 올라오면 맞춤 알림으로 알려줄게요. ${HELP}`
        : `질문을 잘 못 알아들었어요. 공고 이름이나 「마감」「서류」「진로」 같은 말을 넣어 주세요. ${ids.length ? "그동안 지금 열려 있는 공고를 보여줄게요." : HELP}`,
  };
}

/**
 * AI가 쓴 답을 내보내기 전 검사. 하나라도 걸리면 규칙판 답을 쓴다.
 *  - 근거 공고가 실제 목록에 있어야 한다
 *  - 답에 나온 숫자는 모두 그 공고들 글이나 질문에 그대로 있어야 한다(금액·날짜 지어내기 막기)
 *  - 링크는 답에 쓰지 않는다(카드가 대신 붙는다)
 */
export function groundedIn(text: string, sources: string, question: string): boolean {
  if (/https?:|www\./i.test(text)) return false;
  const known = new Set(`${sources}\n${question}`.match(/\d+/g)?.map((n) => String(Number(n))) ?? []);
  ["1388", "1"].forEach((n) => known.add(n));
  return (text.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) ?? []).every((n) => known.has(String(Number(n))));
}
/** 공고 한 장을 글로. AI에게 주는 자료이자 숫자 대조의 근거다. */
export function programSheet(p: Program, today: string): string {
  return [
    `id: ${p.id}${isClosedNow(p, today) ? " [이번 모집 끝남]" : ""}`,
    `이름: ${p.title} (${p.org})`,
    `내용: ${p.description}`,
    `언제까지: ${deadlineSentence(p, today)} ${p.apply_deadline ?? ""}`,
    `누가: ${p.who_text ?? "안 적혀 있음"}`,
    `신청 방법: ${p.apply_method ?? "안 적혀 있음"}`,
    `서류: ${docsText(p)}`,
    `문의: ${p.phone ?? "안 적혀 있음"}`,
  ].join("\n").replace(/(\d),(?=\d{3})/g, "$1");
}
