import type { Program } from "./data";

/**
 * 안내문 첫머리의 「한 줄 요약」과 「무엇을 · 누가」 (2026-12-16 안내문 정리).
 *
 * 왜 코드 안 표인가: 공고 설명은 한 문단(최대 350자)이라 첫 화면에 다 놓으면 읽히지 않는다.
 * 짧은 글을 DB에 넣으려면 칸을 새로 만들어야 하는데 그건 로드 OK가 필요하다. 그래서
 * lib/program-docs.ts처럼 고정 표로 시작한다.
 *
 * 지킬 것
 * - 지금 공고 설명에 **이미 적혀 있는 것만** 줄여 쓴다. 새 사실·새 숫자를 더하지 않는다.
 * - who만 읽고 "나도 되네"라고 오해할 조건이 남아 있으면 cond에 적는다. 집 수입·집마다 다른
 *   조건은 설명에서 자동으로 찾는다(householdCond). 금액은 「설명과 조건」에 접어 둔다(CLAUDE.md 절대규칙 1).
 * - 민감한 사정이 곧 대상인 공고는 who를 비운다. 그러면 화면이 「설명과 조건」을 보라고 말한다.
 * - basis는 줄일 때 본 설명의 지문이다. 누가 DB에서 설명을 고치면 지문이 달라지고, 그때는
 *   이 표를 안 쓰고 설명의 첫 문장을 그대로 보여 준다 — 옛 금액이 화면에 남지 않게.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다(타입만 가져온다).
 */
type Brief = { basis: string; line: string; what: string; who?: string; cond?: string };

export const PROGRAM_BRIEFS: Record<string, Brief> = {
  "arte-humancamp-01": {
    basis: "1m36sm",
    line: "책 읽고, 글 쓰고, 이야기 나누는 1박 2일 캠프예요.",
    what: "나이에 맞는 캠프 한 곳에 참가해요",
    who: "14~19살",
  },
  "daegu-leathercraft-01": {
    basis: "1jj6kpj",
    line: "나만의 가죽지갑을 직접 만들어 보는 체험이에요.",
    what: "가죽공예 체험 · 참가비 무료",
    who: "만 13~24세 청소년 10명",
  },
  "beautifulfund-swimmap-01": {
    basis: "154868c",
    line: "팀으로 하고 싶은 문화·교육 활동을 도와줘요.",
    what: "활동비와 먼저 자립한 선배의 도움",
    cond: "지금 지내는 곳에 대한 조건도 있어요",
  },
  "career-01": {
    basis: "102kwj4",
    line: "궁금했던 직업을 진짜로 체험해 볼 수 있어요.",
    what: "하루 견학부터 캠프까지 · 무료",
  },
  "gn-01": {
    basis: "w14c09",
    line: "배우고 싶은 게 있거나 마음이 힘들 때 도와줘요.",
    what: "공부 · 문화 활동 · 마음 상담",
  },
  "contest-nammok-milal-01": {
    basis: "1ewnh28",
    line: "청소년이 직접 만든 영상을 받는 영상제예요.",
    what: "내가 만든 영상을 내요",
    who: "청소년",
  },
  "contest-tk-enttech-01": {
    basis: "1s3kl2i",
    line: "영상 만드는 거 좋아하면 도전해볼 만해요.",
    what: "대상 50만원, 그 아래로도 상금이 있어요",
    who: "2008~2010년에 태어난 청소년",
  },
  "dream-01": {
    basis: "jsgi3m",
    line: "하고 싶은 걸 해볼 수 있게 어른이 짝이 되어 도와줘요.",
    what: "전문가 멘토링과 활동비",
    who: "만 13세부터",
  },
  "puum-01": {
    basis: "14s9rzx",
    line: "임신했거나 아이를 키우고 있을 때 맞는 지원을 찾아줘요.",
    what: "의료비 · 생활비 · 주거 · 상담 정보",
  },
  "jump-mentor-01": {
    basis: "10011lg",
    line: "멘토와 짝이 되어 공부와 진로 고민을 함께 풀어요.",
    what: "대학생·사회인 멘토와 온라인 공부",
  },
  "cf-living-01": {
    basis: "17gqvzc",
    line: "아픈 가족을 돌보고 있다면 도와줘요.",
    what: "생계비 · 간병비 · 돌봄비",
  },
  "eundtorak-mentor-01": {
    basis: "1e55ufb",
    line: "대학생 멘토와 일주일에 한 번 만나요.",
    what: "한 번에 3시간씩 24번 · 공부와 진로 이야기",
    who: "중2 · 중3 · 고1",
    cond: "은평구에 살거나 학교를 다니면 먼저 뽑아요",
  },
  "seoul-miraekkumteo-01": {
    basis: "1sg7ciu",
    line: "스스로 앞길을 준비할 수 있게 주는 장학금이에요.",
    what: "학업장려금 · 금액은 그해 공고에서 확인해요",
  },
  "careernet-counsel-01": {
    basis: "1adrjew",
    line: "진로 고민을 온라인으로 물어볼 수 있어요.",
    what: "온라인 진로상담",
  },
  "worldvision-crisischild-01": {
    basis: "1w14omv",
    line: "갑자기 집에 큰일이 생겼을 때 도와줘요.",
    what: "생활비·월세·병원비 · 50만원~최대 1,000만원",
    who: "집에 갑자기 큰일이 생긴 만 24세 이하",
  },
  "gg-youth-scholar-01": {
    basis: "g7n4qz",
    line: "경기도에 사는 청소년에게 주는 장학금이에요.",
    what: "중학생 100만원 · 고등학생 150만원",
    who: "경기도에 사는 중·고등학생과 학교 밖 청소년",
    cond: "이미 나라에서 생활비 도움을 받는 집이어야 해요",
  },
  "chorogusan-mindup-01": {
    basis: "cnsv3u",
    line: "상담 선생님이 학교로 직접 찾아와 상담해줘요.",
    what: "마음 상담 · 돈은 안 내요",
  },
  "edu-mentor-01": {
    basis: "4969ae",
    line: "대학생 멘토가 짝이 되어 공부를 도와줘요.",
    what: "정기적으로 만나는 무료 멘토링",
  },
  "shinhan-jarip-01": {
    basis: "1686a9u",
    line: "홀로서기를 준비하는 학생에게 주는 장학금이에요.",
    what: "학업 지원금과 진로 멘토링",
    who: "홀로서기를 준비하는 중3~대학생",
  },
  "seoul-groupactivity-01": {
    basis: "18u2hjp",
    line: "동아리가 직접 짠 활동에 서울시가 활동비를 줘요.",
    what: "동아리 하나당 125만원",
    who: "9~24세 · 청소년센터·문화의집 동아리",
    cond: "학교 동아리나 학원 동아리는 안 돼요",
  },
  "contest-ulsan-volunteer-01": {
    basis: "13hhhbk",
    line: "울산에서 봉사활동을 해온 청소년에게 상을 줘요.",
    what: "장관상·시장상 같은 상 21개쯤",
    who: "울산에서 봉사활동을 한 청소년",
    cond: "2025년 8월~2026년 8월에 한 활동만 돼요",
  },
  "samsung-dreamclass-01": {
    basis: "1e55l7f",
    line: "온라인 학습과 진로 멘토링을 해줘요.",
    what: "온라인 공부 · 진로 멘토링 · 겨울 캠프",
    who: "공부할 데가 마땅치 않은 지역에 사는 중학생",
  },
  "counsel-01": {
    basis: "rdnmos",
    line: "힘들 때 누구나 무료로 상담받을 수 있어요.",
    what: "전화·문자·방문 상담 · 12번까지 무료",
    who: "누구나",
  },
  "naviyam-01": {
    basis: "1mejqud",
    line: "급식카드를 앱에 담아 편하게 쓸 수 있어요.",
    what: "온라인 결제와 동네 가게 쿠폰",
  },
  "ktng-sangsang-01": {
    basis: "1iefftp",
    line: "담임 선생님과 함께 신청하는 장학금이에요.",
    what: "매년 200만원 · 최대 3년",
    who: "고등학교 1학년",
  },
  "lh-youth-housing-01": {
    basis: "1lmq2gz",
    line: "주변보다 훨씬 싼 값에 살 집을 연결해줘요.",
    what: "주변 시세의 30~90% 값 · 최대 20년",
  },
  "mcst-culture-trip-01": {
    basis: "e2e1ls",
    line: "경주, 부여, 파주, 여수 같은 데로 떠나는 여행이에요.",
    what: "당일 7만원 · 자고 오면 20만원어치",
  },
  "worknet-jobtest-01": {
    basis: "1cvqc4u",
    line: "어떤 일에 흥미가 있고 뭘 잘하는지 알아봐요.",
    what: "20분쯤 걸리는 온라인 검사 · 가입 안 해도 돼요",
  },
  "housing-01": {
    basis: "8hidgm",
    line: "집에 있기 힘들 때 안전하게 지낼 곳을 연결해줘요.",
    what: "지낼 곳 · 밥 · 상담",
  },
  "contest-gyeonggi-volunteer-01": {
    basis: "2y7y8r",
    line: "경기도에서 봉사활동을 해온 청소년에게 상을 줘요.",
    what: "어떤 상인지는 전화로 물어봐야 해요",
    who: "경기도에서 봉사활동을 한 청소년",
    cond: "자세한 조건은 전화로 물어봐야 해요",
  },
  "crisis-youth-01": {
    basis: "wvpdek",
    line: "보호자의 도움을 받기 어려울 때 필요한 돈을 도와줘요.",
    what: "생활비(한 달 최대 65만원)·병원비·학원비",
    who: "보호자의 도움을 받기 어려운 만 9~24세",
  },
  "culture-01": {
    basis: "s44rck",
    line: "영화, 공연, 책, 여행에 쓸 수 있는 카드예요.",
    what: "1년에 15만원",
  },
  "contest-icm-comic-01": {
    basis: "1fblxtw",
    line: "무예를 주제로 만화를 그려서 내는 대회예요.",
    what: "중학생 최대 60만원 · 고등학생 최대 100만원",
  },
  "living-01": {
    basis: "1p3gfrb",
    line: "학교 끝나고 저녁까지 공부도 밥도 챙겨줘요.",
    what: "공부 · 활동 · 저녁밥 · 거의 무료",
    who: "학교 끝나고 혼자 있어야 하는 초4~중3",
  },
  "mindcare-voucher-01": {
    basis: "vlbcqp",
    line: "마음이 힘들 때 1:1 심리상담을 받을 수 있어요.",
    what: "상담 8번 · 상담료 대부분을 나라가 내줘요",
  },
  "housing-02": {
    basis: "jhb578",
    line: "홀로서기를 시작할 때 두 가지 돈을 줘요.",
    what: "매달 50만원 · 처음 한 번 1,000만원 이상",
  },
  "beautifulfund-housing-01": {
    basis: "1i1w26a",
    line: "지낼 곳이 마땅치 않은 청년을 도와줘요.",
    what: "임시로 지낼 곳 · 보증금 · 월세",
    who: "지낼 곳이 마땅치 않은 만 19~34세",
    cond: "서울에서 혼자 살 수 있어야 해요",
  },
  "mmca-free-01": {
    basis: "u9if4g",
    line: "나라에서 운영하는 미술관을 무료로 볼 수 있어요.",
    what: "전시 무료 · 서울관·과천관·청주관",
    who: "만 24세 이하",
    cond: "나이를 확인할 신분증이나 증명서가 있어야 해요",
  },
  "youth-jarip-center-01": {
    basis: "150ksmn",
    line: "지낼 곳을 주면서 혼자 설 준비를 도와줘요.",
    what: "보통 1년 · 6개월씩 두 번 더 지낼 수 있어요",
  },
  "careernet-test-01": {
    basis: "19wddz1",
    line: "뭘 좋아하고 뭘 잘하는지 온라인으로 알아봐요.",
    what: "직업흥미 · 적성 · 가치관 · 진로성숙도 검사",
  },
  "contest-gangwon-volunteer-01": {
    basis: "o0fiv2",
    line: "강원도에서 좋은 활동을 해온 청소년에게 상을 줘요.",
    what: "장관상·도지사상 같은 상 25개",
    who: "강원도에서 활동한 청소년",
    cond: "2025년 9월~2026년 8월에 한 활동만 돼요",
  },
  "contest-kosa-aisw-01": {
    basis: "qect2i",
    line: "웹이나 앱을 직접 만들어서 내는 대회예요.",
    what: "주제는 자유 · 혼자 또는 최대 4명까지",
  },
  "contest-youngsang-svm-01": {
    basis: "1huiohe",
    line: "중학생이면 전국 어디 살든 낼 수 있는 공모전이에요.",
    what: "내 작품을 내요 · 부문은 공고에서 확인해요",
  },
  "edu-01": {
    basis: "r4svjr",
    line: "학용품비, 체험학습비로 쓸 돈을 1년에 한 번 줘요.",
    what: "중학생 69만 9천원 · 고등학생 86만원",
    who: "초·중·고 학생",
  },
  "hana-outschool-scholar-01": {
    basis: "1ow4bxy",
    line: "학교에 다니지 않는 청소년에게 주는 장학금이에요.",
    what: "학원비·교재비·자격증 응시료에 써요",
    cond: "꿈드림센터를 통해 신청해요",
  },
  "seoul-selfcare-01": {
    basis: "12oa0h6",
    line: "가족을 돌보는 나를 위해 쓰라고 매달 돈을 줘요.",
    what: "운동 · 병원 · 상담 · 문화생활에 써요",
    who: "서울에서 가족을 돌보는 청소년·청년",
  },
  "youth-savings-01": {
    basis: "13a7us7",
    line: "매달 10만원을 모으면 정부가 30만원을 더 보태줘요.",
    what: "3년 모으면 1,440만원",
    who: "일하고 있는 만 15~39세",
  },
};

/** 설명 글의 지문. 글자가 하나라도 바뀌면 달라진다 */
export function basisOf(text: string): string {
  let h = 5381;
  for (const c of text) h = (h * 33 + c.codePointAt(0)!) >>> 0;
  return h.toString(36);
}

/** 설명을 문장으로 나눈다. 「의사, 요리사...」 같은 말줄임표에서는 끊지 않는다 */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[^.][.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 대상 학년·지역 칸을 쉬운 말로. 칸이 비어 있으면 null(= 모른다) */
export function whoFromTargets(p: Pick<Program, "target_grades" | "target_regions">): string | null {
  const g = p.target_grades ?? [];
  const groups = [
    g.some((x) => x.startsWith("m")) && "중학생",
    g.some((x) => x.startsWith("h")) && "고등학생",
    g.includes("out") && "학교 밖 청소년",
  ].filter(Boolean);
  if (groups.length === 0) return null;
  const region = p.target_regions?.length ? `${p.target_regions.join("·")}에 사는 ` : "";
  return region + groups.join(" · ");
}

/**
 * 설명에 집 수입이나 「우리 집이 되는지」가 적혀 있으면, 나이·학년만 보고 되는 줄 알지 않게 알려 준다.
 * 표에 없는 새 공고와 설명이 바뀐 공고에도 똑같이 붙는다.
 */
export function householdCond(description: string): string | null {
  if (/수입/.test(description)) return "집 수입 조건도 있어요. 「설명과 조건」에서 확인해요";
  if (/우리 집이 되는지/.test(description)) return "집마다 되는지 달라서 먼저 물어봐야 해요";
  return null;
}

export type BriefView = { line: string; what: string | null; who: string | null; cond: string | null };

/** 안내문 첫머리에 쓸 글. 표가 없거나 설명이 바뀌었으면 설명의 첫 두 문장으로 대신한다 */
export function briefFor(
  p: Pick<Program, "id" | "description" | "target_grades" | "target_regions">
): BriefView {
  const b = PROGRAM_BRIEFS[p.id];
  const fromTargets = whoFromTargets(p);
  const household = householdCond(p.description);
  if (b && b.basis === basisOf(p.description)) {
    return { line: b.line, what: b.what, who: b.who ?? fromTargets, cond: b.cond ?? household };
  }
  const [first, second] = sentences(p.description);
  return { line: first ?? p.description, what: second ?? null, who: fromTargets, cond: household };
}

/**
 * 끝난 공고의 다음 모집 안내에서 「끝났다」는 말을 뺀 나머지.
 * 「끝났어요」는 화면 맨 위에서 이미 말했으므로 여기서 또 말하지 않는다.
 */
export function nextRoundText(reopenNote: string | undefined): string {
  const rest = (reopenNote ?? "")
    .split("·")
    .map((s) => s.trim())
    .filter((s) => s && !/마감|종료|완료|끝/.test(s) && s !== "다음 모집 공고 확인");
  return rest.join(" · ") || "날짜는 아직 몰라요. 공식 페이지에서 확인해요";
}

/**
 * 주 버튼에 쓸 말. 공고마다 제각각이던 버튼 글을 몇 가지로 맞춘다.
 * 신청을 바로 못 하는 공고에 「신청하기」라고 쓰지 않는다(CLAUDE.md 콘텐츠 규칙 5).
 */
export function mainButtonLabel(p: Pick<Program, "link_kind" | "enrollment_status">, closed = false): string {
  if (p.link_kind === "info") return "기관 홈페이지 열기";
  if (closed) return "지난 공고 보기";
  if (p.enrollment_status === "언제든 이용") return "공식 사이트 열기";
  if (p.enrollment_status === "기관 통해 신청") return "공식 안내 보기";
  return "공식 신청 페이지 열기";
}
