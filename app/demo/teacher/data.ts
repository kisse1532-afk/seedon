import type { ApplyStep } from "@/lib/data";

/**
 * 선생님용 시연(/demo/teacher)에 쓰는 고정 예시.
 *
 * 로그인·DB·AI 호출 없이 돌아가야 해서 코드 안에 둔다. 내용은 이미 게시된
 * 카드(programs 표)의 공식 공고 원문에서 가져왔고, 숫자는 원문에 적힌 그대로다
 * (CLAUDE.md 콘텐츠 규칙 1). 출처 주소와 작성일은 화면 아래에 작게 보인다.
 *
 * 학생은 실제 학생이 아니라 가상의 예시다. 알림도 실제로 보내지 않는다.
 * 맞춤 기준은 나이·학년·사는 곳·관심 분야뿐이다 — 집안 형편은 묻지 않는다(절대규칙 2).
 */

export type DemoAlert = {
  /** 언제 오는 알림인지 (선생님에게 보여 주는 설명) */
  when: string;
  /** 알림 제목 — 잠금화면에 떠도 괜찮은 말만 */
  title: string;
};

export type DemoNotice = {
  id: string;
  /** 공식 공고 제목 그대로 */
  sourceTitle: string;
  org: string;
  /** 공고 작성일 (YYYY-MM-DD) */
  postedAt: string;
  sourceUrl: string;
  /** 출처 설명 — 본문인지 첨부 파일인지 */
  sourceNote: string;
  /** 공문 원문에서 옮긴 문장 (선생님 화면에서 "원래 이렇게 생겼어요"로 보여줌) */
  excerpt: string[];
  /** 청소년에게 보이는 카드 이름 */
  title: string;
  categoryLabel: string;
  /** 무엇 */
  what: string;
  /** 누가 — 기본으로 접어 둔다(절대규칙 1) */
  who: string;
  /** 언제까지 (화면에 보이는 말) */
  until: string;
  /** 마감일 YYYY-MM-DD */
  deadline: string;
  /** 어떻게 */
  how: string;
  /** 알림을 받는 가상 학생 */
  student: { label: string; matched: string[] };
  alerts: [DemoAlert, DemoAlert];
  /** 신청 순서 */
  steps: ApplyStep[];
  /** 씨드온 안내 나이(14살 이상)와 공고 나이가 다를 때 덧붙이는 말 */
  ageNote?: string;
  /** 신청 전에 확인할 것 */
  prepare: string[];
  applyLabel: string;
  applyUrl: string;
  phone?: { label: string; tel: string };
};

export const DEMO_NOTICES: DemoNotice[] = [
  {
    id: "humancamp",
    sourceTitle: "2026 청소년 인문캠프 <문문문> 참여 안내",
    org: "한국문화예술교육진흥원",
    postedAt: "2026-10-02",
    sourceUrl: "https://arte.or.kr/information/notice/Notice_BoardView.do?board_id=BRD_ID0083824",
    sourceNote: "진흥원 공지 본문의 안내 그림과 첨부 「2026 청소년 인문캠프 개요」",
    excerpt: [
      "추진기간: 2026.10.17~11.22 중 5회차",
      "대화클럽: 14~16세(2011~2013년생) 50명, 11.14(토)~15(일), 강원 춘천시 <춘천숲자연휴양림>, 모집 ~2026.11.4(수) 17:00",
      "밤의 낭독극장: 17~19세(2008~2010년생) 50명, 11.21(토)~22(일), 충남 태안군, 모집 ~2026.11.11(수) 17:00",
      "본 캠프는 별도의 참가비 없이 진행됩니다.",
    ],
    title: "2026 청소년 인문캠프 <문문문>",
    categoryLabel: "문화체험 🎨",
    what: "책을 읽고, 글을 쓰고, 같이 이야기를 나누는 1박 2일 캠프예요. 17~19살은 '밤의 낭독극장'이에요. 11월 21~22일에 충남 태안에서 밤에 다 같이 문학을 소리 내어 읽어요.",
    who: "나이에 따라 캠프가 달라요. 14~16살(2011~2013년생)은 '대화클럽'(11월 14~15일, 강원 춘천), 17~19살(2008~2010년생)은 '밤의 낭독극장'(11월 21~22일, 충남 태안)이에요. 캠프마다 50명을 뽑아요.",
    until: "11월 11일(수) 오후 5시까지 (17~19살 기준)",
    deadline: "2026-11-11",
    how: "진흥원 공지 페이지에서 내 나이에 맞는 '캠프 신청하기' 링크를 눌러 신청서를 써요. 참가비는 따로 없어요.",
    student: { label: "가상 학생 · 고2 · 17살", matched: ["나이 17살", "관심 분야 문화체험"] },
    alerts: [
      { when: "안내가 올라올 때", title: "새 기회가 있어요" },
      { when: "마감 3일 전 · 11월 8일", title: "마감 3일 남았어요" },
    ],
    steps: [
      { icon: "", title: "진흥원 공지 페이지 열기", subtitle: "아래 버튼을 누르면 바로 가요" },
      { icon: "", title: "내 나이 '캠프 신청하기' 누르기", subtitle: "17~19살은 '밤의 낭독극장'이에요" },
      { icon: "", title: "신청서 쓰기", subtitle: "신청서에 적으라는 칸을 채워요" },
      { icon: "", title: "결과 기다리기", subtitle: "모집이 끝난 다음 날 참가가 정해졌는지 따로 알려줘요" },
    ],
    prepare: ["내가 태어난 해 — 어느 캠프인지 정해져요", "가는 방법(교통편) — 공고에 없어서 운영사무국에 물어봐요"],
    applyLabel: "진흥원 모집 공지 열기 ↗",
    applyUrl: "https://arte.or.kr/information/notice/Notice_BoardView.do?board_id=BRD_ID0083824",
    phone: { label: "캠프 운영사무국 070-7537-1361 (평일 9:30~17:30)", tel: "07075371361" },
  },
  {
    id: "gangwon-volunteer",
    sourceTitle: "2026년 강원 청소년자원봉사 및 우수활동대회 모집 공고",
    org: "강원특별자치도청소년활동진흥센터",
    postedAt: "2026-08-12",
    sourceUrl: "https://www.gwysc.or.kr/notice300",
    sourceNote: "센터 공지 본문",
    excerpt: [
      "가. 참가부문 1) 청소년부문: 도 내 청소년 개인, 청소년이 포함된 동아리‧가족‧단체‧학교 등",
      "다. 시상내역: 성평등가족부장관상, 강원특별자치도지사상 등 6개 훈격 25점",
      "마. 접수기한: 2026.09.01.(화) ~ 2026.09.23.(수) 18:00까지",
      "바. 제출방법: 신청서 작성 후 이메일(gwysc@gwysc.or.kr)제출 / 제출 후 전화 확인 필수",
    ],
    title: "2026년 강원 청소년자원봉사 및 우수활동대회",
    categoryLabel: "공모전·대회 🏆",
    what: "강원도에서 봉사활동이나 지역에 도움이 되는 활동을 해온 청소년에게 상을 주는 대회예요. 봉사뿐 아니라 문화, 환경 지키기, 직업체험 같은 활동도 인정해줘요. 상은 6종류로 모두 25개예요.",
    who: "강원도에 사는 청소년이면 혼자 나가도 되고, 동아리·가족·학교랑 같이 나가도 돼요. 2025년 9월부터 2026년 8월 사이에 한 활동을 내요.",
    until: "9월 23일(수) 저녁 6시까지",
    deadline: "2026-09-23",
    how: "공고 아래 '붙임2 참가신청서_청소년부문' 파일을 받아서 쓰고, gwysc@gwysc.or.kr 로 메일을 보내요. 보낸 다음에 꼭 전화로 잘 받았는지 물어봐요.",
    student: { label: "가상 학생 · 고1 · 강원 원주", matched: ["사는 곳 강원", "관심 분야 공모전·대회"] },
    alerts: [
      { when: "안내가 올라올 때", title: "새 기회가 있어요" },
      { when: "마감 3일 전 · 9월 20일", title: "마감 3일 남았어요" },
    ],
    steps: [
      { icon: "", title: "공고에서 신청서 받기", subtitle: "'붙임2 참가신청서_청소년부문' 파일" },
      { icon: "", title: "신청서 쓰기", subtitle: "1년 동안 한 활동을 적어요" },
      { icon: "", title: "메일로 보내기", subtitle: "gwysc@gwysc.or.kr" },
      { icon: "", title: "전화로 받았는지 확인하기", subtitle: "033-732-6704 — 안 하면 접수가 빠질 수 있어요" },
    ],
    prepare: ["2025년 9월~2026년 8월에 한 활동 기록", "메일을 보낼 수 있는 계정"],
    applyLabel: "센터 공고 보고 신청서 받기 ↗",
    applyUrl: "https://www.gwysc.or.kr/notice300",
    phone: { label: "센터 활동협력팀 033-732-6704", tel: "0337326704" },
  },
  {
    id: "daegu-leather",
    sourceTitle: "[청소년수련활동인증제] 꿈꿈가죽공예사 참가자 모집",
    org: "대구청소년창의센터 꿈&꿈",
    postedAt: "2026-10-12",
    sourceUrl: "https://www.daeguyouth.net/Program/view.asp?board=dybd03&gubun=0&no=250",
    sourceNote: "대구청소년넷 「현재 모집중인 프로그램」",
    excerpt: [
      "모집대상: 만 13~24세 청소년 / 모집인원: 10명",
      "모집기간: 2026-10-12 ~ 2026-11-12",
      "일시: 2026. 11. 13.(금) 15:00~17:30 / 참가비: 0원",
      "신청방법: 네이버폼 선착순 접수",
    ],
    title: "꿈꿈가죽공예사 — 나만의 가죽지갑 만들기",
    categoryLabel: "문화체험 🎨",
    what: "가죽공예가와 함께 가죽공예를 배우고 나만의 가죽지갑을 직접 만들어 보는 체험이에요. 11월 13일(금) 오후 3시부터 5시 30분까지 대구청소년창의센터에서 해요. 참가비는 무료예요.",
    who: "공고에는 만 13~24살 청소년이라고 적혀 있어요. 10명을 먼저 신청한 순서대로 받아요. 대구에서 하는 체험이에요.",
    ageNote: "씨드온은 만 14살 이상에게만 안내해요. 공고에는 13살도 적혀 있지만, 씨드온에서는 14~24살에게만 이 알림이 가요.",
    until: "11월 12일(목)까지 · 먼저 신청한 10명",
    deadline: "2026-11-12",
    how: "대구청소년넷 모집 페이지의 '접수링크'를 눌러 네이버폼으로 신청해요. 선착순이라 빨리 하는 게 좋아요.",
    student: { label: "가상 학생 · 중3 · 대구 남구", matched: ["사는 곳 대구", "관심 분야 문화체험"] },
    alerts: [
      { when: "안내가 올라올 때", title: "새 기회가 있어요" },
      { when: "마감 3일 전 · 11월 9일", title: "마감 3일 남았어요" },
    ],
    steps: [
      { icon: "", title: "모집 페이지 열기", subtitle: "아래 버튼을 누르면 바로 가요" },
      { icon: "", title: "'접수링크' 누르기", subtitle: "네이버폼이 열려요" },
      { icon: "", title: "신청서 쓰기", subtitle: "먼저 낸 10명까지 받아요" },
      { icon: "", title: "11월 13일 체험 가기", subtitle: "대구 남구 봉덕로 45, 2층" },
    ],
    prepare: ["11월 13일(금) 오후 3시~5시 30분에 갈 수 있는지", "먼저 신청한 10명까지라 모집이 아직 열려 있는지"],
    applyLabel: "대구청소년넷 모집 페이지 열기 ↗",
    applyUrl: "https://www.daeguyouth.net/Program/view.asp?board=dybd03&gubun=0&no=250",
    phone: { label: "대구청소년창의센터 070-5165-0155", tel: "07051650155" },
  },
];

export const STEPS = [
  { n: 1, label: "공문 고르기" },
  { n: 2, label: "쉬운 안내" },
  { n: 3, label: "학생 알림함" },
  { n: 4, label: "신청 안내" },
] as const;

export function findNotice(id: string | undefined): DemoNotice {
  return DEMO_NOTICES.find((n) => n.id === id) ?? DEMO_NOTICES[0];
}

export function dateKo(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
