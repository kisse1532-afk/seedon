/**
 * 서류마다 「어디서 뗄 수 있나요」 안내 (2026-12-07 확인).
 *
 * 근거 문서: work/docs-auto-issue/ecert-research-claude.md (조사),
 *            ecert-crosscheck-codex.md · ecert-crosscheck-gemini.md (교차 확인)
 *
 * 넣는 기준 — 서류 × 앱 조합마다
 *   - 교차 확인 두 곳 중 적어도 한 곳이 공식 근거 URL로 「됨」을 확인했고,
 *   - 다른 한 곳이 「안 됨(목록에 없음)」이라고 하지 않은 것만 넣는다.
 *   - 애매하면 빼고 정부24만 안내한다. 확인된 앱이 없으면 앱 이야기를 꺼내지 않는다.
 *
 * 일부러 넣지 않은 서류: 집안 사정이 드러나는 증명서 이름(수급자·한부모·차상위·교육급여)은
 *   CLAUDE.md 절대규칙 1 때문에 화면에 그대로 쓸 수 없어서, 지금 공고 체크리스트에 쓸 일이
 *   생기기 전까지 여기 두지 않는다. 필요해지면 이름을 어떻게 보여 줄지 로드와 먼저 정한다.
 *
 * 지킬 것
 *   - 링크는 각 회사·정부의 공식 웹 주소만. 앱 안쪽으로 바로 들어가는 내부 주소(supertoss:// 같은 것)는
 *     쓰지 않는다 — 토스는 외부에 그런 주소를 주지 않는다고 공식 답변했다(Gemini 교차 확인).
 *   - 간편인증·로그인을 씨드온이 붙이지 않는다. 앱이나 정부24로 넘기기만 한다.
 *   - 「1회 열람」이나 앱의 「저장하기」(열람용 PDF)를 내는 방법으로 안내하지 않는다 — 기관이 받아 주지
 *     않을 수 있다(Gemini 교차 확인, dpaper FAQ·카카오 고객센터).
 *   - 줄마다 근거 URL(appEvidence·publicEvidence·evidence)과 확인 날짜(checkedOn)를 둔다. 빠지면 scripts/test-ecert-sources.mjs가 깨진다.
 *
 * 누가 떼나 (로드 정정 2026-12-07: 「서류는 학생이 아니라 부모님이 뗀다」)
 *   - 부모님 이름으로 나오는 서류(주민등록등본·가족관계증명서·건강보험 두 가지)는 issuer: "parent".
 *     안내는 「부모님이 (앱)에서 떼서 신청하는 곳에 내요」, 주의도 부모님 기준(부모님 이름 휴대폰·간편인증).
 *   - 학생 본인 서류(재학증명서·학교생활기록부)는 issuer: "me". 정부24 온라인은 본인만 신청할 수 있다
 *     (정부24 민원 안내 13410000017·13410000019, Gemini 교차 확인 (c)).
 *   - 만 14~16세 토스 신분증 주의(ECERT_APP_CAUTION)는 학생이 직접 떼는 서류에만 붙는다. 시험이 막는다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export type EcertApp = "toss" | "kakao" | "naver";

/** 체크리스트 서류가 가리키는 증명서 종류 */
export type CertKind =
  | "school-enrollment" // 초·중·고 재학증명서
  | "resident-register" // 주민등록등본
  | "resident-abstract" // 주민등록초본 (학생 기준)
  | "family-relation" // 가족관계증명서
  | "nhis-status" // 건강보험 자격득실확인서
  | "nhis-payment" // 건강보험료 납부확인서
  | "school-record"; // 학교생활기록부(초·중·고)

export type AppGuide = {
  /** 화면에 보이는 앱 이름 */
  name: string;
  /** 공식 웹 주소 (https만) */
  href: string;
  /** 앱 안에서 찾아가는 길. 공식 근거가 2026년 화면이 아니면 비워 둔다 */
  path?: string;
  /** 이 주소·경로의 근거 */
  evidence: string[];
  checkedOn: string;
};

export const APP_GUIDE: Record<EcertApp, AppGuide> = {
  // 공식 웹 「토스 주민센터」. 앱 메뉴 이름은 2022년 자료뿐이라 경로는 적지 않는다 (2026-12-07)
  toss: {
    name: "토스",
    href: "https://paper.toss.im/",
    evidence: ["https://paper.toss.im/", "https://toss.im/service/public-civil"],
    checkedOn: "2026-12-07",
  },
  // 카카오 공식 전자증명서 페이지 + dpaper 메뉴 안내 (2026-12-07)
  kakao: {
    name: "카카오톡",
    href: "https://digitaldocs.kakao.com/",
    path: "카카오톡 > 더보기 > 지갑 > 발급 > 전자증명서",
    evidence: ["https://digitaldocs.kakao.com/", "https://dpaper.kr/ewp/smm/qualfVrifyInfo.do"],
    checkedOn: "2026-12-07",
  },
  // 네이버 공식 전자증명서 페이지 + 네이버 고객센터 메뉴 안내 (2026-12-07)
  naver: {
    name: "네이버",
    href: "https://certificate.nid.naver.com/info/landing",
    path: "네이버 앱 > 마이 > 신분증·인증 > 전자증명서",
    evidence: [
      "https://certificate.nid.naver.com/info/landing",
      "https://help.naver.com/service/22027/contents/15573?lang=ko",
    ],
    checkedOn: "2026-12-07",
  },
};

/** 정부24 (2026년부터 plus.gov.kr로 넘어가는데, 옛 주소도 그리로 보내 준다).
 *  앱의 「전자증명서」 메뉴는 이미 뗀 서류를 모아 두는 지갑 화면이라 새로 떼는 길이 아니다
 *  (PR #127 Codex 검토). 그래서 정부24는 「민원 이름으로 검색해서 신청」으로 안내한다. */
export const GOV24_GUIDE = {
  name: "정부24",
  // 정부24 민원 안내 페이지들(아래 서류별 publicEvidence)이 「검색 → 신청」 흐름 (2026-12-07)
  evidence: ["https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13410000017"],
  checkedOn: "2026-12-07",
};

export const gov24SearchHref = (q: string) => `https://www.gov.kr/search?srhQuery=${encodeURIComponent(q)}`;

/** 정부24 안내 한 줄 (「찾을 이름」 바로 아래에 붙는다). 「~해요」체 */
export const GOV24_HOW_TO = "정부24 검색창에 이 이름을 치고, 나오는 민원에서 신청해요.";
export const GOV24_HOW_TO_PARENT = "부모님이 정부24에 부모님 이름으로 로그인해서, 검색창에 이 이름을 치고 신청해요.";

/** 누가 떼나 — 나(학생 본인)·부모님 */
export type CertIssuer = "me" | "parent";

export type CertSource = {
  /** 정부24에서 찾을 때 쓰는 민원 이름 */
  searchName: string;
  /** 앱에서 뗄 수 있다고 확인된 것만. 비어 있으면 앱 이야기를 꺼내지 않는다 */
  apps: EcertApp[];
  /** 앱마다 그 서류가 그 앱 목록에 있다는 근거 (apps에 든 앱은 빠짐없이) */
  appEvidence: Partial<Record<EcertApp, string>>;
  /** 정부24·대법원·건강보험공단 같은 공공 발급 근거. 앱이 있든 없든 있어야 한다 */
  publicEvidence: string[];
  checkedOn: string;
  /** 정부24 줄에 붙일 조건 — 「~해요」체 */
  gov24Note?: string;
  /** 앱으로 뗄 때 이 서류에만 해당하는 말 — 「~해요」체 */
  appNote?: string;
  /** 앱이 어려울 때 갈 곳 — 「~해요」체. 학교 서류만 학교 행정실 */
  fallback: string;
  /** 누가 떼나. "parent"면 안내·주의 문구가 전부 부모님 기준이 된다 */
  issuer: CertIssuer;
  /** 부모님 서류의 맨 위 「부모님이 떼는 서류예요.」 다음 한 줄 — 누구 기준으로 나오는 서류인지. 「~해요」체 */
  parentLead?: string;
  /** 부모님 서류 부탁 화면(/parent/…)에서 쓰는 말 — 학생 말(「내 이름」)을 부모님께 하는 말(「아이 이름」)로.
   *  없으면 학생 화면 문장에서 「부모님이 」만 빼서 쓴다(ecertParentView). 2026-12-10 */
  forParent?: { lead?: string; gov24Note?: string; fallback?: string };
  /** 정부24가 아니라 다른 공공 사이트가 실제 발급처면 그곳 (예: 가족관계증명서 → 대법원) */
  office?: OfficeGuide;
  /** 종이로 내야 하는 공고일 때 떼서 인쇄할 곳 (화면에 「~에서 떼서 인쇄해요」로 붙는다) */
  printVia?: string;
};

/** 정부24 대신 안내할 공공 발급처 */
export type OfficeGuide = {
  name: string;
  /** 짧은 이름 — 맨 위 안내 「카카오톡·네이버나 ○○」에 들어간다 */
  shortName: string;
  href: string;
  linkLabel: string;
  howTo: string;
  evidence: string[];
};

const TOSS_LIST = "https://paper.toss.im/issue?type=SWITCH";
const KAKAO_LIST = "https://digitaldocs.kakao.com/";
const NAVER_LIST = "https://certificate.nid.naver.com/info/landing";

export const CERT_SOURCES: Record<CertKind, CertSource> = {
  // 앱: 토스 X(Codex·Gemini 둘 다 목록에 없음), 네이버 X(Gemini), 카카오 확인 못 함 → 정부24만.
  // 정부24 민원 이름 「유치원 및 초중등학교 재학증명」, 온라인은 학생 본인만 신청 (2026-12-07)
  "school-enrollment": {
    searchName: "유치원 및 초중등학교 재학증명",
    apps: [],
    appEvidence: {},
    publicEvidence: ["https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13410000017"],
    checkedOn: "2026-12-07",
    gov24Note: "정부24에서는 내가 직접 신청해야 해요. 부모님이 대신 온라인으로 신청할 수는 없어요.",
    fallback: "학교 행정실에 가서 \"재학증명서 떼고 싶어요\"라고 해도 돼요.",
    issuer: "me",
  },
  // 카카오톡·네이버·토스: Codex·Gemini 둘 다 「됨」 (2026-12-07)
  // 부모님이 떼면 같은 집에 사는 학생도 같이 나온다(Codex 교차 확인 ②, Gemini (c) ②: 같은 세대원이면 부모·학생 모두 가능)
  "resident-register": {
    searchName: "주민등록표 등본",
    apps: ["kakao", "naver", "toss"],
    appEvidence: { toss: TOSS_LIST, kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: ["https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000015"],
    checkedOn: "2026-12-07",
    fallback: "앱이 어려우면 부모님이 주민센터에 가서 떼요.",
    issuer: "parent",
    // 등본은 떼는 사람의 세대가 나온다 — 학생이 다른 세대면 안 나온다 (PR #128 Codex 검토 P2, Codex 교차 확인 2절)
    // 기준은 주소가 아니라 주민등록상 같은 세대인지 (PR #128 Codex 재검토)
    parentLead:
      "부모님이 떼면 주민등록에 한 세대로 묶여 있는 가족이 같이 나와요. 내가 다른 세대로 돼 있으면 내 이름은 안 나와요.",
    forParent: {
      lead: "부모님이 떼면 주민등록에 한 세대로 묶여 있는 가족이 같이 나와요. 아이가 다른 세대로 돼 있으면 아이 이름은 안 나와요.",
    },
    printVia: "정부24",
  },
  // 학생 기준 초본: 같은 세대 부모님은 정부24에서 미성년 자녀의 등·초본을 온라인으로 뗄 수 있다
  // (crosscheck-gemini.md 1번 「동일 세대 미성년 자녀의 등·초본은 부모(동일 세대원)가 온라인 발급 가능」, 정부24 13100000015).
  // 앱: 카카오톡·네이버·토스 공식 페이지에 「주민등록초본」이 있다(paper.toss.im/issue, digitaldocs.kakao.com,
  //   certificate.nid.naver.com/info/landing — 2026-12-07 열람). 하지만 부모님이 앱에서 「자녀 것」을 고를 수 있다는 근거는 없다
  //   (앱은 로그인한 사람 기준으로 뗀다는 근거만 있다: Codex 교차 확인 「온라인은 신청인 본인 기준」) → 앱 줄은 넣지 않는다.
  "resident-abstract": {
    searchName: "주민등록표 초본",
    apps: [],
    appEvidence: {},
    publicEvidence: ["https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000015"],
    checkedOn: "2026-12-07",
    gov24Note: "부모님과 내가 주민등록에 한 세대로 묶여 있으면 부모님이 정부24에서 내 초본을 뗄 수 있어요.",
    fallback: "세대가 따로 돼 있거나 정부24가 어려우면, 부모님이 주민센터에 가서 내 초본을 뗄 수 있는지 물어봐요.",
    issuer: "parent",
    parentLead: "내 이름으로 나오는 초본이 필요해요. 부모님 초본이 아니에요.",
    forParent: {
      lead: "아이 이름으로 나오는 초본이 필요해요. 부모님 초본이 아니에요.",
      gov24Note: "아이와 주민등록에 한 세대로 묶여 있으면 정부24에서 아이 초본을 뗄 수 있어요.",
      fallback: "세대가 따로 돼 있거나 정부24가 어려우면, 주민센터에 가서 아이 초본을 뗄 수 있는지 물어봐요.",
    },
  },
  // 카카오톡·네이버: Codex·Gemini 둘 다 「됨」. 토스: 둘 다 목록에 없음 → 뺌.
  // 카카오톡·네이버로 뗄 때도 정부24 가입 필요 (dpaper FAQ #95, Gemini) (2026-12-07)
  // 부모님이 본인 인증 후 「발급 대상자」에서 자녀를 고를 수 있다 (dpaper FAQ #32, Gemini (c) ③ · Codex 교차 확인)
  "family-relation": {
    searchName: "가족관계증명서",
    apps: ["kakao", "naver"],
    appEvidence: { kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: [
      "https://efamily.scourt.go.kr/",
      "https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=97400000004",
    ],
    checkedOn: "2026-12-07",
    appNote: "카카오톡·네이버로 뗄 때도 부모님이 정부24에 가입돼 있어야 해요.",
    fallback: "앱이 어려우면 부모님이 주민센터에 가서 떼요.",
    issuer: "parent",
    // 떼는 사람(부모님)과 증명서에 나오는 사람(발급 대상자)이 다를 수 있다 — 공고가 학생 기준이면 학생을 고른다
    // (dpaper FAQ #32, Codex 교차 확인 2절 「학생 또는 부모가 자신을 인증하고 대상자를 선택」, PR #128 Codex·Gemini 검토 P1)
    parentLead: "떼는 화면에 누구 것을 뗄지(나 또는 부모님) 고르는 칸이 있어요. 공고가 말한 사람을 골라요.",
    forParent: { lead: "떼는 화면에 누구 것을 뗄지(부모님 또는 아이) 고르는 칸이 있어요. 공고가 말한 사람을 골라요." },
    // 정부24 민원 안내(97400000004)가 「대법원 전자가족관계등록시스템(efamily.scourt.go.kr)에서 발급」이라고 적어 둠 (2026-12-07 열람)
    office: {
      name: "대법원 전자가족관계등록시스템",
      shortName: "대법원 사이트",
      href: "https://efamily.scourt.go.kr/",
      linkLabel: "대법원 사이트 열기",
      howTo: "부모님이 이 사이트에서 부모님 이름으로 인증하고, 가족관계증명서를 골라 떼요.",
      evidence: [
        "https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=97400000004&HighCtgCD=A01008&tp_seq=01",
        "https://efamily.scourt.go.kr/",
      ],
    },
    printVia: "대법원 사이트",
  },
  // 카카오톡·네이버·토스: Codex·Gemini 둘 다 「됨」 (2026-12-07)
  // 공고가 달라는 사람이 자기 이름으로 뗀다 — 보통 부모님(Codex 교차 확인, Gemini 「보호자 자격 증명이면 부모 앱」)
  "nhis-status": {
    searchName: "건강보험 자격득실확인서",
    apps: ["kakao", "naver", "toss"],
    appEvidence: { toss: TOSS_LIST, kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: ["https://www.nhis.or.kr/static/html/wbmh/b/wbmhb0401.html"],
    checkedOn: "2026-12-07",
    fallback: "앱이 어려우면 부모님이 가까운 국민건강보험공단 지사에 가서 떼요.",
    issuer: "parent",
    // 공고가 지정한 사람의 자격 이력 (Codex 교차 확인, PR #128 검토 P2)
    parentLead: "공고가 말한 사람(보통 부모님) 것을 떼요.",
    printVia: "국민건강보험공단 홈페이지",
  },
  // 카카오톡·네이버·토스: Codex·Gemini 둘 다 「됨」. 보험료를 내는 사람 것이라 대개 부모님 것.
  // 토스 목록 이름은 「건강·장기요양 보험료 납부확인서」 (2026-12-07)
  "nhis-payment": {
    searchName: "건강보험료 납부확인서",
    apps: ["kakao", "naver", "toss"],
    appEvidence: { toss: TOSS_LIST, kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: ["https://www.nhis.or.kr/static/html/wbmh/b/wbmhb0411.html"],
    checkedOn: "2026-12-07",
    appNote: "토스에서는 「건강·장기요양 보험료 납부확인서」라는 이름으로 나와요.",
    fallback: "앱이 어려우면 부모님이 가까운 국민건강보험공단 지사에 가서 떼요.",
    issuer: "parent",
    // 공고가 지정한 가입자·기간의 내역 (Codex 교차 확인, PR #128 검토 P2). 공단 홈페이지 「프린트 발급」 (wbmhb0411)
    parentLead: "보험료를 내는 사람(보통 부모님) 이름으로 나와요. 공고가 말한 기간 것을 떼요.",
    printVia: "국민건강보험공단 홈페이지",
  },
  // 앱 목록(토스·카카오톡·네이버)에는 있지만, 정부24 안내가 「2003년 1월 이후 고등학교 졸업자」 기준이라
  // 지금 학교에 다니는 학생이 앱에서 뗄 수 있다는 근거가 없다(Codex·Gemini PR #127 검토) → 앱 줄을 빼고
  // 학교 행정실로 안내한다. 앱 목록 근거: paper.toss.im/issue, digitaldocs.kakao.com, certificate.nid.naver.com (2026-12-07)
  "school-record": {
    searchName: "학교생활기록부",
    apps: [],
    appEvidence: {},
    publicEvidence: ["https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13410000019"],
    checkedOn: "2026-12-07",
    gov24Note: "정부24에서는 고등학교를 졸업한 사람이 떼는 서류예요. 지금 학교에 다니면 안 될 수 있어요.",
    fallback: "지금 학교에 다니면 학교 행정실에 가서 \"학교생활기록부 떼고 싶어요\"라고 해요.",
    issuer: "me",
  },
};

/** 학생이 직접 앱으로 뗄 때의 주의 (dpaper FAQ #16·#17, 네이버·카카오 고객센터, 토스 고객센터 FAQ 5205 —
 *  토스인증서는 신분증 촬영: 주민등록증 만 17세~, 운전면허증 만 16세~ / Gemini 교차 확인, 2026-12-07).
 *  issuer: "me" 서류에만 붙는다 — 부모님이 떼는 서류에 붙으면 시험이 깨진다.
 *  토스 문장은 그 서류에 토스가 있을 때만 붙는다 (PR #128 검토 P3). */
export const ECERT_APP_CAUTION_BASE = "앱으로 떼려면 만 14세 이상이고, 내 이름으로 된 휴대폰과 은행 계좌가 있어야 해요.";
export const ECERT_APP_CAUTION_TOSS =
  "토스는 신분증 사진도 찍어야 해서, 주민등록증이 아직 없는 만 14~16세는 토스에서 막힐 수 있어요. 그럴 땐 다른 앱으로 해 봐요.";
export const ECERT_APP_CAUTION = `${ECERT_APP_CAUTION_BASE} ${ECERT_APP_CAUTION_TOSS}`;

/** 부모님이 앱으로 뗄 때의 주의 — 앱 인증서는 본인 명의 휴대폰과 본인 명의 계좌 인증이 있어야 하고, 토스는 신분증 촬영도
 *  (dpaper FAQ #17, 네이버 고객센터 10267, 카카오 고객센터, 토스 고객센터 FAQ 5205 / Gemini 교차 확인 (c), 2026-12-07) */
export const ECERT_PARENT_APP_CAUTION = "부모님 이름으로 된 휴대폰과 은행 계좌로, 부모님이 간편인증을 해야 뗄 수 있어요.";
export const ECERT_PARENT_APP_CAUTION_TOSS = "토스는 부모님 신분증 사진도 찍어야 해요.";

const joinNames = (names: string[]) => names.join("·");

/** 「A나 B」/「A이나 B」 — 마지막 글자 받침으로 고른다 (카카오톡이나, 토스나) */
export const orJosa = (word: string) => {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return c >= 0 && c < 11172 && c % 28 !== 0 ? "이나" : "나";
};

/** 화면의 공공 발급처 한 줄 (정부24, 또는 가족관계증명서면 대법원) */
export type OfficeRow = {
  name: string;
  href: string;
  linkLabel: string;
  /** 「찾을 이름」 — 검색해서 찾는 곳일 때만 */
  searchName?: string;
  howTo: string;
  note?: string;
};

/** 화면에 보일 문장을 한 곳에서 만든다 (EcertSources.tsx가 이것만 읽는다 — 시험도 이걸 본다) */
export type EcertView = {
  issuer: CertIssuer;
  apps: EcertApp[];
  /** 맨 위 안내 — 부모님 서류일 때만. 두 문장 줄: [누가·누구 기준, 어디서 떼서 내나] */
  lead?: string[];
  office: OfficeRow;
  fallback: string;
  appNote?: string;
  /** 앱 주의 — 앱이 없으면 없다 */
  caution?: string;
  /** 종이로 내야 하는 공고일 때 — 앱이 있을 때만 (앱 대신 어디서 떼나) */
  paper?: string;
};

export function ecertView(kind: CertKind): EcertView | undefined {
  const src = CERT_SOURCES[kind];
  if (!src) return undefined;
  const apps = src.apps.filter((a) => APP_GUIDE[a]);
  const parent = src.issuer === "parent";
  const hasToss = apps.includes("toss");
  const office: OfficeRow = src.office
    ? { name: src.office.name, href: src.office.href, linkLabel: src.office.linkLabel, howTo: src.office.howTo, note: src.gov24Note }
    : {
        name: GOV24_GUIDE.name,
        href: gov24SearchHref(src.searchName),
        linkLabel: "정부24에서 찾기",
        searchName: src.searchName,
        howTo: parent ? GOV24_HOW_TO_PARENT : GOV24_HOW_TO,
        note: src.gov24Note,
      };
  const officeShort = src.office?.shortName ?? GOV24_GUIDE.name;
  const appNames = joinNames(apps.map((a) => APP_GUIDE[a].name));
  const where = apps.length > 0 ? `${appNames}${orJosa(appNames)} ${officeShort}` : officeShort;
  const caution =
    apps.length === 0
      ? undefined
      : parent
        ? [ECERT_PARENT_APP_CAUTION, hasToss ? ECERT_PARENT_APP_CAUTION_TOSS : ""].filter(Boolean).join(" ")
        : hasToss
          ? ECERT_APP_CAUTION
          : ECERT_APP_CAUTION_BASE;
  return {
    issuer: src.issuer,
    apps,
    lead: parent
      ? [`부모님이 떼는 서류예요. ${src.parentLead ?? ""}`.trim(), `부모님이 ${where}에서 떼서 신청하는 곳에 내요.`]
      : undefined,
    office,
    fallback: src.fallback,
    appNote: apps.length > 0 ? src.appNote : undefined,
    caution,
    paper:
      apps.length > 0 && src.printVia
        ? `종이로 내라는 공고면 앱 말고 ${src.printVia}에서 떼서 인쇄해요.`
        : undefined,
  };
}

/** 부모님께 하는 말로 바꾼다 — 학생 화면 문장의 「부모님이 」를 뺀다 (lib/parent-request.ts toParentVoice와 같은 규칙) */
const parentVoice = (s: string) => s.replace(/부모님이\s+/g, "");

/**
 * 부모님 서류 부탁 화면(/parent/…)용 「어디서 떼나요」 (2026-12-10).
 * 부모님이 떼는 서류(issuer: "parent")만 — 학생이 직접 떼는 서류는 부모님 화면에 싣지 않는다.
 * 맨 위 안내는 「(앱)이나 정부24에서 떼서 신청하는 곳에 내요」 + 누구 기준 서류인지(forParent.lead).
 */
export function ecertParentView(kind: CertKind): EcertView | undefined {
  const src = CERT_SOURCES[kind];
  const v = ecertView(kind);
  if (!src || !v || src.issuer !== "parent") return undefined;
  const fp = src.forParent ?? {};
  const where = (v.lead?.[1] ?? "").replace(/^부모님이\s+/, "");
  const lead = [where, fp.lead ?? (src.parentLead ? parentVoice(src.parentLead) : "")].filter(Boolean);
  return {
    ...v,
    lead,
    office: {
      ...v.office,
      howTo: parentVoice(v.office.howTo),
      note: fp.gov24Note ?? (v.office.note ? parentVoice(v.office.note) : undefined),
    },
    fallback: fp.fallback ?? parentVoice(v.fallback),
    appNote: v.appNote ? parentVoice(v.appNote) : undefined,
    caution: v.caution ? parentVoice(v.caution) : undefined,
  };
}

/** 씨드온은 서류를 받지 않는다 */
export const ECERT_NO_UPLOAD = "뗀 서류는 신청하는 곳에 바로 내요. 씨드온에는 올리지 않아요.";

/** 앱에서 뗐을 때 내는 방법은 공고를 따른다 */
export const ECERT_HOW_TO_SEND = "어떻게 내는지는 공고마다 달라요. 공고에 적힌 방법대로 내요.";
