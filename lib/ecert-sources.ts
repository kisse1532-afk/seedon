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
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다.
 */

export type EcertApp = "toss" | "kakao" | "naver";

/** 체크리스트 서류가 가리키는 증명서 종류 */
export type CertKind =
  | "school-enrollment" // 초·중·고 재학증명서
  | "resident-register" // 주민등록등본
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
  /** 부모님 것을 내야 할 때가 많아서 「부모님 휴대폰에서」 안내를 붙일 서류 */
  parentPhone?: "often" | "maybe";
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
  },
  // 카카오톡·네이버·토스: Codex·Gemini 둘 다 「됨」 (2026-12-07)
  "resident-register": {
    searchName: "주민등록표 등본",
    apps: ["kakao", "naver", "toss"],
    appEvidence: { toss: TOSS_LIST, kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: ["https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000015"],
    checkedOn: "2026-12-07",
    fallback: "앱이 어려우면 주민센터에 가서 떼요.",
    parentPhone: "maybe",
  },
  // 카카오톡·네이버: Codex·Gemini 둘 다 「됨」. 토스: 둘 다 목록에 없음 → 뺌.
  // 카카오톡·네이버로 뗄 때도 정부24 가입 필요 (dpaper FAQ #95, Gemini) (2026-12-07)
  "family-relation": {
    searchName: "가족관계증명서",
    apps: ["kakao", "naver"],
    appEvidence: { kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: [
      "https://efamily.scourt.go.kr/",
      "https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=97400000004",
    ],
    checkedOn: "2026-12-07",
    appNote: "카카오톡·네이버로 뗄 때도 정부24에 가입돼 있어야 해요.",
    fallback: "앱이 어려우면 주민센터에 가서 떼요.",
    parentPhone: "maybe",
  },
  // 카카오톡·네이버·토스: Codex·Gemini 둘 다 「됨」 (2026-12-07)
  "nhis-status": {
    searchName: "건강보험 자격득실확인서",
    apps: ["kakao", "naver", "toss"],
    appEvidence: { toss: TOSS_LIST, kakao: KAKAO_LIST, naver: NAVER_LIST },
    publicEvidence: ["https://www.nhis.or.kr/static/html/wbmh/b/wbmhb0401.html"],
    checkedOn: "2026-12-07",
    fallback: "앱이 어려우면 가까운 국민건강보험공단 지사에 가서 떼요.",
    parentPhone: "maybe",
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
    fallback: "앱이 어려우면 가까운 국민건강보험공단 지사에 가서 떼요.",
    parentPhone: "often",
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
  },
};

/** 앱으로 뗄 때의 주의 (dpaper FAQ #16·#17, 네이버·카카오 고객센터, 토스 고객센터 FAQ 5205 —
 *  토스인증서는 신분증 촬영: 주민등록증 만 17세~, 운전면허증 만 16세~ / Gemini 교차 확인, 2026-12-07) */
export const ECERT_APP_CAUTION =
  "앱으로 떼려면 만 14세 이상이고, 내 이름으로 된 휴대폰과 은행 계좌가 있어야 해요. 토스는 신분증 사진도 찍어야 해서, 주민등록증이 아직 없는 만 14~16세는 토스에서 막힐 수 있어요. 그럴 땐 카카오톡이나 네이버로 해 봐요.";

export const ECERT_PARENT_NOTE: Record<NonNullable<CertSource["parentPhone"]> | "only", string> = {
  only: "부모님 것을 내는 서류예요. 부모님 휴대폰에서 떼요.",
  often: "보통 부모님 것을 내요. 그러면 부모님 휴대폰에서 떼요.",
  maybe: "공고가 부모님 것을 달라고 하면 부모님 휴대폰에서 떼요.",
};

/** 씨드온은 서류를 받지 않는다 */
export const ECERT_NO_UPLOAD = "뗀 서류는 신청하는 곳에 바로 내요. 씨드온에는 올리지 않아요.";

/** 앱에서 뗐을 때 내는 방법은 공고를 따른다 */
export const ECERT_HOW_TO_SEND = "어떻게 내는지는 공고마다 달라요. 공고에 적힌 방법대로 내요.";
