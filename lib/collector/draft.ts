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
