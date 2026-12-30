/**
 * 시연판의 내용은 이 파일 하나뿐이다 — 전부 **시연용 가상 제도**이고 실제 기관·공고·학생이 아니다.
 *
 * 근거: 실제 제도 6건의 공통 구조를 본떠 만들었다(조사 문서 career-program-spec.md).
 * 지킬 것 (scripts/test-demo.mjs가 막는다)
 *  - 절대규칙 1의 말과 개인정보 모양이 한 글자도 없다. 일부러 어렵게 쓴 원문 공고문도 마찬가지다.
 *  - 수입 조건은 실제 금액으로 쓰고 물어볼 곳을 붙인다(절대규칙 3). 2026년 4인 가구 기준 649만 4,738원의 80% = 약 519만원.
 *  - 되는지 안 되는지 정해 주지 않는다(절대규칙 2).
 * 부모님 서류를 뗄 수 있는 앱 이름은 여기 적지 않는다. 확인된 자료(lib/ecert-sources.ts)에서 서류마다 가져온다.
 */
import type { CertKind } from "@/lib/ecert-sources";

export const DEMO_LABEL = "시연용 가상 제도";

export const PROGRAM = {
  title: "2026 청소년 진로·자격증 도약 바우처 지원사업",
  nickname: "내일드림 진로바우처",
  org: "미래청소년진로진흥원 (가상 기관)",
  oneLine: "자격증 시험비, 진로 체험, 직업 강의에 쓰는 이용권이에요.",
  amount: "최대 50만원",
  amountNote: "현금이 아니라 6개월 동안 쓰는 이용권이에요",
  age: "만 14~18세 중·고등학생",
  ageNote: "중2부터 고3까지, 모두 300명을 뽑아요",
} as const;

/** 가상 학생. 화면에는 늘 (가상 학생)을 붙인다. */
export const STUDENT = { name: "이서연", grade: "고등학교 2학년" } as const;

/* ── 날짜: 시연하는 날을 기준으로 만든다. 언제 열어도 마감 7일 전이다 ── */
const DAY = "일월화수목금토";
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const koDate = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${DAY[d.getUTCDay()]})`;
};
export const koYearDate = (day: string) => `${day.slice(0, 4)}년 ${koDate(day)}`;
export const DAYS_LEFT = 7;
export function programDates(today: string) {
  return {
    open: shift(today, -7),
    deadline: shift(today, DAYS_LEFT),
    fixUntil: shift(today, 12),
    announce: shift(today, 23),
    useUntil: shift(today, 210),
  };
}

/* ── 쉬운 말 안내 ── */
export const SUMMARY = [
  "자격증 시험비, 교재, 진로 체험, 직업 강의에 쓰는 50만원 이용권이에요.",
  "서류는 6개예요. 나, 선생님, 부모님이 2개씩 나눠서 준비해요.",
  "학교 공부 학원비나 옷, 밥값에는 쓸 수 없어요.",
] as const;

/** 「신청 전 안내」 — 기본 접힘 */
export const WHO = {
  intro: "아래 둘 중 하나이고, 담임이나 진로 선생님이 추천해 주면 신청해볼 수 있어요.",
  items: [
    "집에서 교육급여나 한부모가족 지원을 받고 있어요. 교육급여는 학교 다니는 데 드는 돈을 나라가 도와주는 제도예요.",
    "온 가족의 한 달 수입이 적은 편이에요. 4명이 사는 집이면 519만원쯤보다 적을 때예요.",
  ],
  ask: "집이나 차 같은 재산도 같이 봐서, 수입만으로는 알 수 없어요. 헷갈리면 담임 선생님이나 사는 곳 주민센터에 물어보는 게 제일 정확해요.",
} as const;

/** 「나도 신청해볼 수 있을까?」 네 가지. 답을 묻지 않고, 확인했는지만 이 화면에서 표시한다(저장하지 않는다). */
export const SELF_CHECK = [
  { title: "나이와 학년", body: "만 14세부터 18세까지, 중2부터 고3까지예요." },
  { title: "신청 전 안내", body: "바로 위의 「누가 신청할 수 있나요?」를 열어서 읽어봐요. 잘 모르겠으면 부모님이나 선생님께 물어봐도 돼요." },
  { title: "선생님 추천", body: "담임이나 진로 선생님의 추천서가 필요해요. 부탁하는 말은 씨드온이 대신 정리해 줘요." },
  { title: "겹치는 지원", body: "올해 다른 곳에서 똑같은 진로·자격증 이용권을 받고 있지 않아야 해요." },
] as const;

/** 원문 공고문 — 일부러 딱딱하게 쓴 비교용 글 */
export function originalNotice(today: string): string[] {
  const d = programDates(today);
  return [
    "[시연용 가상 공고] 미래청소년진로진흥원 공고 제2026-412호",
    "「2026년도 청소년 진로·자격증 도약 바우처 지원사업」 참여자 모집 공고",
    "1. 사업 목적: 중등교육과정 재학생의 진로 탐색 기회 형평성을 제고하고 직업기초역량 함양 및 자격 취득을 지원하고자 본 사업의 참여자를 다음과 같이 공고함.",
    "2. 신청 자격: 공고일 현재 대한민국에 주민등록을 둔 만 14세 이상 만 18세 이하 중·고등학교 재학자 중, 가구 소득이 관계 부처가 고시한 기준 이하에 해당하고 소속 학교 교원의 추천을 득한 자.",
    "3. 지원 내용: 1인당 금 오십만 원(₩500,000) 한도의 목적형 이용권을 교부하며, 교부일로부터 6개월 도과 시 미집행 잔액은 자동 소멸함.",
    "4. 사용 제한: 지정 가맹점 외 결제, 교과 보습학원 수강, 현금화 및 타인 양도 등 목적 외 사용 적발 시 지원금 전액을 환수 조치함.",
    `5. 선발 규모 및 일정: 총 300명을 서류 심사로 선발하며, 접수 기간은 ${koYearDate(d.open)} 09:00부터 ${koYearDate(d.deadline)} 18:00까지로 기한 경과 후 제출분은 일체 불인정함.`,
    "6. 제출 서류: 참여 신청서 및 개인정보 수집·이용 동의서, 진로활동계획서, 소속 학교 교원 추천서, 재학 및 추천 확인서, 가족관계증명서(일반), 보호자 건강보험료 납부확인서(최근 3개월) 각 1부.",
    "7. 유의 사항: 공적 증빙서류는 공고일 이후 발급분에 한하여 인정하며, 주민등록번호 뒷자리는 비공개 처리하여 제출할 것.",
    "8. 중복 수혜 제한: 동일 회계연도 내 동일 목적의 이용권을 교부받은 자는 선정에서 제외함.",
    `9. 결과 통보: 최종 선정 결과는 ${koYearDate(d.announce)} 14:00 개별 통지하며, 서류 미비 시 ${koYearDate(d.fixUntil)} 18:00까지 보완하여야 함.`,
  ];
}

/* ── 서류 6개: 나 2 · 선생님 2 · 부모님 2 ── */
export type DocKey = "applyForm" | "careerPlan" | "recommendation" | "schoolCheck" | "family" | "health";
export type DocWho = "student" | "teacher" | "parent";
export type DemoDoc = { key: DocKey; who: DocWho; name: string; short: string; how: string; cert?: CertKind; extra?: string };

export const DOCS: readonly DemoDoc[] = [
  { key: "applyForm", who: "student", name: "참여 신청서와 개인정보 동의서", short: "참여 신청서", how: "이름과 연락처를 적고, 개인정보를 어디에 쓰는지 읽은 다음 내가 직접 동의해요." },
  { key: "careerPlan", who: "student", name: "3줄 진로계획서", short: "3줄 진로계획서", how: "질문 세 개에 한 줄씩만 답하면 돼요." },
  { key: "recommendation", who: "teacher", name: "담임·진로 선생님 추천서", short: "추천서", how: "선생님이 초안을 고쳐서 완성해요." },
  { key: "schoolCheck", who: "teacher", name: "재학 및 추천 확인서", short: "재학·추천 확인서", how: "학교에 다니고 있다는 것과 학교가 추천한다는 것을 확인하는 종이예요." },
  {
    key: "family",
    who: "parent",
    name: "가족관계증명서 (일반)",
    short: "가족관계증명서",
    how: "떼는 화면에서 「일반」을 고르고, 주민등록번호 뒷자리는 안 보이게 골라요.",
    cert: "family-relation",
  },
  {
    key: "health",
    who: "parent",
    name: "건강보험료 납부확인서 (최근 3개월)",
    short: "건강보험료 납부확인서",
    how: "최근 3개월 동안 낸 건강보험료가 나오는 서류예요.",
    cert: "nhis-payment",
    extra: "교육급여나 한부모가족 지원을 받고 있으면, 그 확인서로 대신 낼 수 있어요. 둘 중 하나만 있으면 돼요.",
  },
];

/* ── 3줄 진로계획서 ── */
export type Plan = readonly [string, string, string];
export const PLAN_MAX = 120;
export const PLAN_QUESTIONS = ["해보고 싶은 일이나 따고 싶은 자격증은 뭐예요?", "50만원으로 무엇을 배우거나 해보고 싶어요?", "그게 나에게 왜 중요해요?"] as const;
export const PLAN_EXAMPLE: Plan = [
  "제과기능사 자격증을 따서 파티시에 일을 직접 경험해 보고 싶어요.",
  "시험 교재와 응시료, 방학에 하는 제과 실습 체험에 쓰고 싶어요.",
  "실습을 해보면서 나에게 맞는 일인지 확인하고, 고3 진로를 정하고 싶어요.",
];

/* ── 선생님 ── */
export const TEACHER_MEMO = "요리 동아리에 매주 빠지지 않고 나와요. 만든 과정을 스스로 공책에 정리해요.";

/** 시연용 추천서 초안. 학생이 쓴 계획서와 선생님 메모에 있는 사실만 쓴다 — AI를 부르지 않는다. */
export function letterDraft(plan: Plan): string {
  return [
    "추천서",
    "",
    `${STUDENT.grade} ${STUDENT.name} 학생을 「${PROGRAM.title}」에 추천합니다.`,
    "",
    "이 학생은 요리 동아리 활동에 매주 빠지지 않고 참여하고, 만든 과정을 스스로 공책에 정리합니다.",
    "",
    "진로계획서에는 이렇게 적었습니다.",
    ...plan.map((line) => `- ${line.trim()}`),
    "",
    "스스로 세운 계획이 뚜렷한 만큼, 이번 기회가 진로를 정하는 데 좋은 경험이 되리라 생각해 추천합니다.",
    "",
    "[날짜]  [학교 이름]  [선생님 성함]",
  ].join("\n");
}

/* ── 부모님 ── */
export const PARENT_MESSAGE = "서류 2개만 같이 준비해 주세요. 씨드온 앱을 깔거나 가입하지 않아도 이 안내를 볼 수 있어요.";
export const PARENT_STEPS = ["쓰던 앱을 하나 골라 열어요", "간편인증으로 본인 확인을 해요", "서류를 받아 신청하는 곳에 바로 내요"] as const;

/* ── AI 도우미: 질문 8개와 준비된 답 ── */
export type Qa = { q: string; a: string; keys: readonly string[] };
export const QAS: readonly Qa[] = [
  {
    q: "나도 신청할 수 있어요?",
    a: "만 14~18세 중·고등학생이고 선생님이 추천해 주면 신청해볼 수 있어요. 집 조건은 「누가 신청할 수 있나요?」에 적혀 있어요. 4명이 사는 집이면 한 달 수입이 519만원쯤보다 적을 때예요. 재산도 같이 봐서 제가 정해 줄 수는 없어요. 담임 선생님이나 주민센터에 물어보는 게 제일 정확해요.",
    keys: ["나도", "대상", "조건", "될까", "되나", "자격이", "소득", "수입", "학년", "나이", "몇살", "누가"],
  },
  {
    q: "선생님께 뭐라고 부탁해요?",
    a: "이렇게 말해봐요. \"선생님, 진로 이용권을 신청하고 싶은데 추천서를 부탁드려도 될까요?\" 말 꺼내기 어려우면 「도움 요청하기」를 눌러요. 내가 쓴 3줄 계획서가 선생님께 같이 가서 길게 설명하지 않아도 돼요.",
    keys: ["선생님", "추천서", "부탁", "어색"],
  },
  {
    q: "부모님 서류가 꼭 필요해요?",
    a: "네, 가족관계증명서와 건강보험료 납부확인서 2개가 필요해요. 부모님께 링크를 보내면 휴대폰으로 떼는 순서가 나와요. 부모님께 말하기 어려운 사정이 있으면 담임 선생님이나 학교 상담 선생님께 먼저 이야기해 봐요.",
    keys: ["부모", "엄마", "아빠", "보호자", "가족관계", "건강보험"],
  },
  {
    q: "50만원은 어디에 써요?",
    a: "자격증 시험비와 교재, 진로 체험, 코딩·디자인·제과 같은 직업 강의, 실습 재료에 써요. 학교 공부 학원비와 문제집, 옷, 밥, 게임에는 쓸 수 없어요.",
    keys: ["어디에", "사용", "학원", "문제집", "50만", "현금", "쓸수", "써요"],
  },
  {
    q: "계획서에 뭘 써야 해요?",
    a: "잘 쓰지 않아도 돼요. 해보고 싶은 일, 배우고 싶은 것, 그 이유를 한 줄씩만 적어요. 「예시로 채우기」를 누르면 예시가 나와요. 내 이야기로 바꿔 쓰면 돼요.",
    keys: ["계획서", "글쓰기", "뭘써", "세줄", "3줄"],
  },
  {
    q: "서류 사진을 올려야 해요?",
    a: "아니요. 씨드온은 주민등록번호도, 서류 사진이나 파일도 받지 않아요. 뗀 서류는 신청하는 곳에 직접 내고, 씨드온에는 준비했다는 표시만 남겨요.",
    keys: ["사진", "올려", "개인정보", "유출", "주민등록", "파일", "안전"],
  },
  {
    q: "떨어지면 어떡해요?",
    a: "씨드온은 누가 떨어졌는지 학교에 알리지 않아요. 이번에 쓴 3줄 계획서는 다음에 다른 공고에 신청할 때 다시 쓸 수 있어요. 해보고 싶은 게 생겼다는 것만으로도 다음 준비가 쉬워져요.",
    keys: ["떨어", "탈락", "불이익", "안되면", "미선정"],
  },
  {
    q: "친구들이 알게 되나요?",
    a: "아니요. 휴대폰 알림에는 「새 기회가 있어요」만 떠요. 선생님께는 내가 요청한 이 신청 한 건만 보이고, 다른 설정은 안 보여요.",
    keys: ["친구", "알게", "비밀", "잠금화면", "소문", "들킬"],
  },
];
export const NO_ANSWER = "그건 이 안내에 안 적혀 있어요. 지어내지 않을게요. 담임 선생님이나 공고를 낸 곳에 물어봐 주세요.";
export const CRISIS_ANSWER = "말해줘서 고마워요. 지금은 공고보다 사람과 이야기하는 게 먼저예요. 청소년전화 1388은 24시간 열려 있고, 이름을 안 밝혀도 돼요.";

/** 질문에 맞는 준비된 답. 걸리는 낱말이 가장 많은 것, 없으면 null */
export function findAnswer(question: string): Qa | null {
  const exact = QAS.find((x) => x.q === question.trim());
  if (exact) return exact;
  const flat = question.replace(/\s+/g, "");
  let best: Qa | null = null;
  let top = 0;
  for (const qa of QAS) {
    const hit = qa.keys.filter((k) => flat.includes(k)).length;
    if (hit > top) [best, top] = [qa, hit];
  }
  return best;
}

/* ── 결과 ── */
export const RESULT_TEXT = {
  selected: {
    title: "축하해요, 선정됐어요!",
    body: "서류 6개를 선생님, 부모님과 함께 끝까지 준비했어요.",
    todo: ["이용권은 {useUntil}까지 써요. 그 뒤에는 남은 금액이 사라져요.", "계획서 두 번째 줄에 적은 것부터 시작해 봐요.", "도와주신 선생님과 부모님께 소식을 전해요."],
  },
  missed: {
    title: "이번엔 안 됐어요. 그래도 끝까지 해냈어요.",
    body: "지원한 사람이 많으면 준비를 잘해도 안 될 수 있어요. 씨드온은 누가 안 됐는지 학교에 알리지 않아요. 보고서에는 이름 없이 숫자만 들어가요.",
    todo: ["내가 쓴 3줄 계획서는 다음 신청 때 다시 쓸 수 있어요.", "왜 안 됐는지 궁금하면 공고를 낸 곳에 물어봐도 돼요.", "다른 진로 공고가 있는지 선생님께 같이 물어봐요."],
  },
} as const;
