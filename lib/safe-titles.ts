/**
 * 공고 이름을 그대로 보여도 되는지 — 허용 목록 (알림함 #122에서 시작, 2026-12-07 통합).
 *
 * 어디에 쓰나: 공고 상세 화면 밖에서 공고 이름이 나오는 곳 — 알림함(#122), 「내 신청」
 * 진행판(#124). 공고 상세 화면 자체의 제목은 그대로 둔다(학생이 직접 연 화면이다).
 *
 * 왜 허용 목록인가: "사정이 드러나는 말"을 정규식으로만 거르면 「가족돌봄」 「미혼모」
 * 「학교 밖」처럼 목록에 없는 말이 새어 나간다(#122 Codex P1). 이런 화면은 옆 사람이 볼 수
 * 있으니 **기본은 이름을 숨기고**, 사람이 하나씩 보고 괜찮다고 한 것만 이름을 보인다.
 *
 * 기준: 이름만 보고 옆 사람이 "저 집은 형편이…"·"쟤 무슨 일 있나" 하고 짐작할 수 있으면 숨긴다.
 *   숨김: 돈·급여·생활장학금, 집·쉼터, 자립·가족돌봄·학교 밖·위기, 마음 건강 상담, 급식카드 등
 *   보임: 공모전·대회, 문화 체험, 누구나 쓰는 진로 검사·체험
 *   이름이 중립이어도 운영기관이 대상을 보호·가정 밖·경제적 어려움으로 안내하면 숨긴다.
 *   2026-12-07: 판단이 갈리던 3개(청소년 방과후아카데미·삼성드림클래스·대학생청소년교육지원사업)는
 *   안전한 쪽으로 숨김으로 옮겼다(병준 판단, 로드 OK 작업).
 * 공고 id와 **이름이 둘 다 같을 때만** 보인다. 이름이 바뀌면 다시 보고 넣을 때까지 숨겨진다.
 * 새 공고도 여기 넣기 전에는 숨겨진다(안전한 쪽으로 틀린다).
 * 판정표: work/app-build/slice3-title-check.md
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */
export const SAFE_TITLES: Readonly<Record<string, string>> = {
  // 진로·취업
  "career-01": "꿈길 진로체험",
  "careernet-counsel-01": "커리어넷 진로상담",
  "careernet-test-01": "커리어넷 진로심리검사",
  "worknet-jobtest-01": "워크넷 직업심리검사",
  // 공모전·대회
  "contest-gangwon-volunteer-01": "2026년 강원 청소년자원봉사 및 우수활동대회",
  "contest-gyeonggi-volunteer-01": "2026년 제29회 경기도 청소년자원봉사대회",
  "contest-icm-comic-01": "2026 청소년 무예 만화 공모전",
  "contest-kosa-aisw-01": "대한민국 고등학생 AI·SW 개발 공모전",
  "contest-nammok-milal-01": "대한민국청소년밀알영상제",
  "contest-tk-enttech-01": "청소년 AI 영화·영상 공모전",
  "contest-ulsan-volunteer-01": "2026년 울산광역시 청소년자원봉사대회",
  "contest-youngsang-svm-01": "전국 중학생 작품 공모전",
  // 문화체험
  "arte-humancamp-01": "2026 청소년 인문캠프 <문문문>",
  "daegu-leathercraft-01": "꿈꿈가죽공예사 — 나만의 가죽지갑 만들기",
  "mmca-free-01": "국립현대미술관 만 24세 이하 무료 관람",
  "seoul-groupactivity-01": "서울시 청소년 그룹활동 지원사업",
  // 교육
  "eundtorak-mentor-01": "은뜨락멘토단 진로멘토링",
};

/** 허용 목록에서 일부러 뺀 것(판단이 갈려 숨김). 시험이 다시 들어오지 않았는지 본다. */
export const HIDDEN_BY_DECISION = ["living-01", "samsung-dreamclass-01", "edu-mentor-01"] as const;

/** 허용 목록에 있어도 이런 말이 들어 있으면 숨긴다(목록을 잘못 고쳤을 때의 두 번째 안전장치). */
export const REVEALING =
  /교육\s*급여|급여|소득|수급|차상위|취약|급식\s*카드|한부모|미혼|기초\s*생활|지원\s*대상|결손|보호\s*종료|자립|가족\s*돌봄|학교\s*밖|가정\s*밖|위기|쉼터|주거|학대|폭력|장애|정신|심리\s*상담|바우처|생활\s*장학/;

/** 이름을 숨길 때 붙여도 되는 분류. 주거·생활비·심리상담은 분류만으로도 짐작되니 안 붙인다. */
export const SAFE_CATEGORY_LABEL: Readonly<Record<string, string>> = {
  education: "교육",
  career: "진로·취업",
  culture: "문화체험",
  contest: "공모전·대회",
};

/** 보여도 되는 이름이면 그 이름, 아니면 null */
export function safeTitle(p: { id: string; title: string }): string | null {
  const title = (p.title ?? "").trim();
  // 시연용 예시(lib/pilot/demo.ts)는 실제 공고가 아니라서 드러날 사정이 없다
  if (p.id.startsWith("demo-") && title.startsWith("[예시]")) return title;
  if (!title || SAFE_TITLES[p.id] !== title || REVEALING.test(title)) return null;
  return title;
}

/** 왜 이 공고가 화면에 있나 — 신청했어요 / 저장 / 서류·단계만 챙기는 중 */
export type TitleReason = "applied" | "saved" | "tracking";

const REASON_WORD: Record<TitleReason, string> = {
  applied: "신청한",
  saved: "저장한",
  tracking: "챙기는",
};

/** 이름을 숨길 때 쓰는 말: 「저장한 공모전·대회 공고」「신청한 공고」 */
export function neutralTitle(reason: TitleReason, category?: string | null): string {
  const label = category ? SAFE_CATEGORY_LABEL[category] : undefined;
  return `${REASON_WORD[reason]} ${label ? `${label} ` : ""}공고`;
}

/** 공고 이름 자리에 쓸 글자: 보여도 되면 이름, 아니면 중립 문구 */
export function displayTitle(
  p: { id: string; title: string; category?: string | null },
  reason: TitleReason
): string {
  return safeTitle(p) ?? neutralTitle(reason, p.category);
}
