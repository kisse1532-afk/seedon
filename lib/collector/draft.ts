/**
 * 모은 공고 → 운영자가 고칠 카드 초안(programs, status='pending').
 * 자동으로는 쉬운 설명을 쓰지 않는다. 기본 설명이 그대로면 「게시」를 막는다.
 */

export const PLACEHOLDER_MARK = "[자동 수집 초안]";
export const PLACEHOLDER_DESC = `${PLACEHOLDER_MARK} 게시 전에 쉬운 설명으로 바꿔주세요.`;

export const isPlaceholderCard = (p: { description: string | null | undefined }) =>
  !p.description?.trim() || p.description.includes(PLACEHOLDER_MARK);

export const autoProgramId = (source: string, externalId: string) =>
  `auto-${source}-${externalId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60)}`;

/** 제목만 보고 고르는 첫 분류. 운영자가 고치기에서 다시 본다(CLAUDE.md 콘텐츠 규칙 4). */
export function guessCategory(title: string): string {
  if (/공모|대회|콘테스트|경진/.test(title)) return "contest";
  if (/장학|학습|멘토링|교재|공부/.test(title)) return "education";
  if (/진로|직업|취업|인턴/.test(title)) return "career";
  if (/상담|마음/.test(title)) return "counseling";
  if (/주거|쉼터|임대/.test(title)) return "housing";
  return "culture";
}

export type CollectedRow = {
  id: string;
  source: string;
  external_id: string;
  title: string;
  org: string;
  url: string;
  period_end: string | null;
};

export function draftProgramRow(c: CollectedRow, today: string) {
  return {
    id: autoProgramId(c.source, c.external_id),
    title: c.title,
    org: c.org,
    description: PLACEHOLDER_DESC,
    category: guessCategory(c.title),
    tags: [],
    link: c.url,
    link_kind: "info",
    org_type: c.source === "shsf" ? "nonprofit" : "public",
    apply_method: "",
    apply_deadline: c.period_end && c.period_end >= today ? c.period_end : null,
    status: "pending",
    review_note: `${today} 자동 수집(${c.source}) — 근거 ${c.url}. 사업명·날짜는 목록 페이지 그대로. 금액·대상은 본문에서 직접 확인해 채울 것.`,
    last_verified_at: today,
  };
}

/** 절대규칙 1·3: 화면에 나가면 안 되는 말. 외부 공고 제목을 그대로 가져오므로 게시 전에 한 번 더 본다. */
const STIGMA = /저소득|지원\s*대상자|취약\s*계층|결손\s*가정|차상위|수급자|중위\s*소득|소득\s*인정액/g;

export const BLOCKED_WORDS_MESSAGE = "쓰면 안 되는 표현이 있어요. 이름·설명·대상·신청 방법을 다시 읽고 고쳐 주세요.";

export const hasBlockedWords = (text: string) => new RegExp(STIGMA.source).test(text);

/* ── 동시 처리 (관리자 탭 여러 개) ───────────────────────────────────
   자동 카드의 상태는 아래 길로만 바뀐다. 어긋나면 DB의 조건부 update가 0줄을 바꾸고, 그때 멈춘다. */

/** 고치기 화면에서 「게시」로 저장할 때, 지금 상태가 이 중 하나일 때만 바꾼다(버린 카드는 다시 게시 안 됨). */
export const EDIT_PUBLISH_FROM = ["pending", "published"] as const;

/**
 * 「고치기(카드 초안 만들기)」의 순서. DB 일은 store로 주입받아 시험에서 외래키·경합을 흉내 낸다.
 *
 * collected_notices.program_id는 programs(id)를 가리키는 외래키라, **카드가 먼저 있어야** 연결할 수 있다.
 *   1. claim      — 모은 줄을 new → drafted로 잡는다(program_id는 아직 비움). 못 잡으면 다른 탭이 먼저 처리한 것
 *   2. insertCard — programs에 pending 카드를 만든다. 실패하면 잡은 줄을 new로 되돌린다
 *   3. link       — 모은 줄이 아직 drafted일 때만 program_id를 연결한다.
 *                   0줄이면 그사이 다른 탭이 버린 것 → 만든 카드를 pending → rejected로 되돌린다(지우지 않음)
 */
export type DraftStore = {
  claim(): Promise<boolean>;
  insertCard(): Promise<void>;
  unclaim(): Promise<void>;
  link(): Promise<boolean>;
  rejectCard(): Promise<void>;
};

export type DraftResult = "ok" | "taken" | "discarded-meanwhile";

export async function runDraftFlow(store: DraftStore): Promise<DraftResult> {
  if (!(await store.claim())) return "taken";
  try {
    await store.insertCard();
  } catch (e) {
    await store.unclaim();
    throw e;
  }
  if (!(await store.link())) {
    await store.rejectCard();
    return "discarded-meanwhile";
  }
  return "ok";
}

export type PublishCard = {
  title?: string | null;
  org?: string | null;
  description?: string | null;
  who_text?: string | null;
  apply_method?: string | null;
};

/** 자동 수집 카드를 게시하기 전에 막아야 할 이유들. 빈 배열이면 게시할 수 있다. */
export function publishProblems(card: PublishCard): string[] {
  const problems: string[] = [];
  if (!card.title?.trim()) problems.push("이름이 비어 있어요.");
  if (!card.org?.trim()) problems.push("운영하는 곳이 비어 있어요.");
  if (isPlaceholderCard({ description: card.description })) {
    problems.push("설명이 비어 있거나 아직 자동 수집 기본 문구예요. 쉬운 설명으로 바꿔주세요.");
  }
  const text = [card.title, card.org, card.description, card.who_text, card.apply_method].filter(Boolean).join("\n");
  // 찾은 단어를 오류 문구에 다시 적지 않는다 — 관리자 화면도 「화면」이다(CLAUDE.md 절대규칙 1)
  if (hasBlockedWords(text)) problems.push(BLOCKED_WORDS_MESSAGE);
  return problems;
}
