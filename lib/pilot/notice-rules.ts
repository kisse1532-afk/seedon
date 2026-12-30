/**
 * AI 없이 안내문 글에서 쉬운 안내 초안을 뽑는 규칙판.
 * AI 키가 없거나 하루 횟수를 다 썼을 때, 그리고 시연에서 쓴다. 원문에 없는 내용은 만들지 않는다 —
 * 못 찾은 칸은 비워 두고 선생님이 채운다.
 */
import { EMPTY_DRAFT, type NoticeDraft } from "@/lib/alerts/notice";
import type { Grade } from "@/lib/alerts/options";
import type { Category } from "@/lib/data";
import { findPii } from "@/lib/pilot/rules";

/** 안내문에 흔한 딱딱한 말 → 쉬운 말. 낙인 표현은 바꾸지 않고 게시 전 검사(checkDraft)가 막는다. */
const PLAIN: [RegExp, string][] = [
  [/제출하시기 바랍니다|제출 바랍니다/g, "내면 돼요"],
  [/신청하시기 바랍니다|신청 바랍니다/g, "신청하면 돼요"],
  [/하시기 바랍니다/g, "해 주세요"],
  [/작성하여/g, "써서"],
  [/작성합니다/g, "써요"],
  [/제공합니다/g, "해줘요"],
  [/지원합니다/g, "도와줘요"],
  [/모집합니다/g, "모집해요"],
  [/운영합니다/g, "열어요"],
  [/가능합니다/g, "돼요"],
  [/있습니다/g, "있어요"],
  [/없습니다/g, "없어요"],
  [/합니다/g, "해요"],
  [/됩니다/g, "돼요"],
  [/입니다/g, "이에요"],
  [/관내/g, "우리 지역"],
  [/누리집/g, "홈페이지"],
  [/ 및 /g, "과 "],
  [/금번/g, "이번"],
];
export const toPlain = (s: string) => PLAIN.reduce((t, [re, to]) => t.replace(re, to), s).trim();

/**
 * 올리면 안 되는 글인지. 맞으면 이유를 돌려준다.
 * 공개 모집 안내문의 문의 전화·메일은 괜찮으므로, 주민등록번호와 내부 공문·명단 모양만 막는다.
 */
export function notAllowedSource(text: string): string | null {
  if (findPii(text) === "주민등록번호") return "주민등록번호처럼 보이는 숫자가 있어요. 지우고 다시 올려 주세요.";
  if (/대외비|내부\s*결재|^\s*수신\s*(자|처)?\s*[:：]?\s*내부/m.test(text) || (/^\s*수신\s/m.test(text) && /^\s*(\(?경유\)?|시행\s)/m.test(text)))
    return "학교 내부 공문처럼 보여요. 학생·학부모에게 공개된 모집 안내문만 올려 주세요.";
  // 「1반 3번 홍○○ 010-…」 같은 줄이 여럿이면 명단이다
  const phones = text.match(/01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/g)?.length ?? 0;
  if (phones >= 3 || /학생\s*명단|추천\s*학생\s*명부/.test(text)) return "학생 명단처럼 보여요. 학생 이름·연락처가 든 글은 올릴 수 없어요.";
  return null;
}

const field = (text: string, names: string) =>
  new RegExp(`^\\s*[-·○□■▶*\\d.\\s]*(?:${names})\\s*[:：]\\s*(.+)$`, "m").exec(text)?.[1].trim() ?? "";

function findDeadline(text: string): string {
  const line = field(text, "신청\\s*기간|접수\\s*기간|모집\\s*기간|신청\\s*마감|마감일?|접수\\s*마감");
  // 「A부터 B까지」면 뒤 날짜가 마감이다. 연도가 없는 날짜는 짐작하지 않는다.
  const all = [...line.matchAll(/(20\d{2})\s*[.년/-]\s*(\d{1,2})\s*[.월/-]\s*(\d{1,2})/g)];
  const last = all.at(-1);
  return last ? `${last[1]}-${last[2].padStart(2, "0")}-${last[3].padStart(2, "0")}` : "";
}

function findGrades(who: string): Grade[] {
  const out = new Set<Grade>();
  const add = (p: "m" | "h", ns: number[]) => ns.forEach((n) => out.add(`${p}${n}` as Grade));
  for (const [p, word] of [["m", "중"], ["h", "고"]] as const) {
    const one = new RegExp(`${word}(?:학교|등학교)?\\s*([1-3])\\s*학년?`, "g");
    const hits = [...who.matchAll(one)].map((m) => Number(m[1]));
    if (hits.length) add(p, hits);
    else if (new RegExp(`${word === "중" ? "중학생|중·고|중학교" : "고등학생|중·고|고등학교"}`).test(who)) add(p, [1, 2, 3]);
  }
  if (/학교 밖/.test(who)) out.add("out");
  return [...out];
}

function guess(text: string): Category {
  if (/공모|대회|경진/.test(text)) return "contest";
  if (/진로|직업|취업/.test(text)) return "career";
  if (/상담|마음/.test(text)) return "counseling";
  if (/장학|학습|교재|멘토링/.test(text)) return "education";
  return "culture";
}

export function ruleDraft(text: string): { draft: NoticeDraft; notes: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const who = field(text, "참가\\s*대상|신청\\s*대상|지원\\s*대상|모집\\s*대상|대상");
  const draft: NoticeDraft = {
    ...EMPTY_DRAFT,
    title: (field(text, "사업명|프로그램명|제목") || lines[0] || "").slice(0, 120),
    org: field(text, "주관|주최|운영\\s*기관|기관명?").slice(0, 80),
    description: toPlain(field(text, "지원\\s*내용|활동\\s*내용|주요\\s*내용|내용")),
    who: toPlain(who),
    applyMethod: toPlain(field(text, "신청\\s*방법|접수\\s*방법|참가\\s*방법")),
    deadline: findDeadline(text),
    link: /https:\/\/[^\s)\]>]+/.exec(text)?.[0] ?? "",
    phone: /0\d{1,2}-\d{3,4}-\d{4}/.exec(field(text, "문의|문의처|연락처|전화"))?.[0] ?? "",
    category: guess(text),
    grades: findGrades(who),
    needsRecommendation: /추천서|추천을 받/.test(text),
  };
  const empty = [
    [draft.org, "운영하는 곳"],
    [draft.description, "무엇을 해주는지"],
    [draft.who, "누가 신청할 수 있는지"],
    [draft.applyMethod, "신청 방법"],
    [draft.deadline, "마감일"],
    [draft.link, "공식 링크"],
  ].filter(([v]) => !v).map(([, n]) => n);
  return {
    draft,
    notes: [
      "AI 없이 글에서 바로 뽑은 초안이에요. 말이 어색한 곳을 다듬어 주세요.",
      ...(empty.length ? [`원문에서 못 찾아서 비워 뒀어요: ${empty.join(", ")}`] : []),
    ],
  };
}
