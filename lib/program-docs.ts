/**
 * 공고별 「필요한 서류」 초안 (2026-12-06, 로드 OK 2026-12-07 [가설]).
 *
 * 왜 DB 칸이 아니라 코드 안 표인가
 * -------------------------------
 * 서류 목록을 DB에 넣으려면 programs 표에 칸을 새로 만들어야 하고, 그건 로드 OK가 필요한
 * 빨간 구역(supabase/migrations)이다. 화면이 쓸 만한지 먼저 보려고 지금 공고 문구
 * (apply_method·apply_steps·description·review_note)에 **이미 적혀 있는 서류만** 뽑아
 * 고정 표로 시작한다. 근거 문장은 work/app-build/program-docs-draft.md 에 공고별로 있다.
 *
 * 지킬 것
 * - 공고 문구에 이름이 나온 서류만 넣는다. "보통 이런 서류가 필요하다"는 추측으로 더하지 않는다.
 *   근거가 없는 공고는 표에 없고, 그러면 상세 화면에 서류 칸 자체가 안 나온다.
 * - 서류 이름은 공고에 적힌 이름 그대로.
 * - 씨드온은 서류 파일을 받거나 보관하지 않는다. 업로드 칸을 만들지 않는다 — 서류는
 *   학생·부모님이 장학기관에 직접 낸다(주민등록번호가 든 서류를 우리 서버에 두지 않기 위해).
 * - 문구에 집안 사정이 드러나는 말을 쓰지 않는다(CLAUDE.md 절대규칙 1). 시험이 막는다.
 *
 * node --test로 바로 시험하려고 다른 파일을 불러오지 않는다(타입만 가져온다 — 실행할 땐 지워진다).
 */

import type { CertKind } from "./ecert-sources";

/** 누가 준비하나 — 나(학생)·부모님·선생님 */
export type DocWho = "me" | "parent" | "teacher";

export const WHO_LABEL: Record<DocWho, string> = {
  me: "내가",
  parent: "부모님",
  teacher: "선생님",
};

export type DocLink = { label: string; href: string };

export type DocItem = {
  /** 공고 안에서 겹치지 않는 짧은 영문 키. 「준비했어요」 체크를 이 키로 기억한다 */
  key: string;
  /** 공고에 적힌 서류 이름 그대로 */
  name: string;
  who: DocWho[];
  /** 어디서 어떻게 준비하나 — 「~해요」체 */
  how: string;
  /** 내는 때가 신청 때가 아니면 적는다 (예: "상을 받으면") */
  when?: string;
  links?: DocLink[];
  /** 공고 페이지(프로그램 link)에서 받는 양식이면 true — 상세 화면이 그 링크를 붙인다 */
  formOnProgramPage?: boolean;
  /** 정부24·민간 앱 전자증명서로 뗄 수 있는 증명서면 그 종류 — 「어디서 뗄 수 있나요」를 붙인다
   *  (앱별 안내와 근거는 lib/ecert-sources.ts) */
  cert?: CertKind;
};

export type ProgramDocs = {
  items: DocItem[];
  /** 서류는 아니지만 같이 챙겨야 하는 것 (공고 문구에 근거가 있을 때만) */
  note?: string;
};

export const PROGRAM_DOCS: Record<string, ProgramDocs> = {
  "gg-youth-scholar-01": {
    items: [
      {
        key: "form",
        name: "신청서",
        who: ["me", "parent"],
        how: "경기민원24에서 온라인으로 쓰거나, 사는 곳 주민센터에 가서 써요. 부모님이 대신 써도 돼요.",
        links: [{ label: "경기민원24 열기", href: "https://gg24.gg.go.kr" }],
      },
      {
        key: "bankbook",
        name: "통장 사본",
        who: ["me"],
        // 공고문 붙임2 유의사항: 대상자 본인 명의 원칙, 만들기 어려운 사정이 있으면 법정대리인 명의 허용 (2026-12-07 read-hwpx)
        how: "내 이름으로 된 통장이어야 해요. 통장 첫 장을 사진으로 찍거나, 은행 앱에서 통장 사본을 내려받으면 돼요. 내 이름 통장을 만들기 어려운 사정이 있으면 부모님 이름 통장도 돼요.",
      },
      {
        key: "school",
        name: "재학증명서나 학생증 사본",
        who: ["me"],
        how: "학교에 다니고 있으면 둘 중 하나가 있어야 해요. 학생증이 있으면 사진으로 찍으면 되고, 재학증명서는 학교 행정실이나 정부24에서 떼요.",
        cert: "school-enrollment",
      },
      // 공고문(고시 2026-566) 붙임1 구비서류: 경기민원24 온라인은 「지원 청소년 주민등록 등·초본」을 행정정보 공동이용으로
      // 자동 확인, 행정복지센터 방문 신청은 신청인이 「지원 청소년 주민등록 등·초본」을 필수로 낸다
      // (https://www.gg.go.kr/bbs/boardView.do?bIdx=225463142&bsIdx=469&menuId=1547 첨부 hwpx, 2026-12-07 read-hwpx로 확인).
      // 등본 하나가 아니라 등본과 초본 둘 다다 — 광명시 안내 「청소년 기준 주민등록 등본 및 초본」
      // (https://www.gm.go.kr/dong/user/bbs/BD_selectBbs.do?q_bbsCode=2316&q_bbscttSn=20260316153705705&q_clCode=6), 용인시 안내도 같음
      // (PR #128 Codex 재검토). 그래서 두 칸으로 나눈다.
      {
        key: "resident",
        name: "주민등록 등본",
        who: ["parent"],
        when: "주민센터에 가서 신청하면",
        how: "주민센터에 가서 신청할 때는 등본과 초본을 둘 다 내요. 경기민원24로 온라인 신청하면 경기도가 직접 확인해서 둘 다 안 내도 돼요. 등본은 내 이름이 같이 나오는 것이어야 해요.",
        cert: "resident-register",
      },
      {
        key: "resident-abstract",
        name: "주민등록 초본",
        who: ["parent"],
        when: "주민센터에 가서 신청하면",
        how: "등본과 따로 하나 더 내요. 부모님 것이 아니라 내 이름으로 된 초본이어야 해요.",
        cert: "resident-abstract",
      },
    ],
  },
  "contest-tk-enttech-01": {
    items: [
      {
        key: "entry",
        name: "출품신청서",
        who: ["me"],
        how: "대경대학교 엔터테크과 공지 페이지에서 받아서 써요. SNS에 올린 영상 링크를 같이 적어요.",
        formOnProgramPage: true,
      },
    ],
  },
  "dream-01": {
    items: [
      {
        key: "recommend",
        name: "추천서",
        who: ["teacher"],
        how: "다니는 학교·지역아동센터·복지관 선생님한테 \"자립 청소년 꿈지원 신청하고 싶어요\"라고 말하면 선생님이 추천해 줘요.",
      },
    ],
  },
  "seoul-groupactivity-01": {
    items: [
      {
        key: "plan",
        name: "계획서(활동계획·예산계획)",
        who: ["me", "teacher"],
        how: "동아리가 1년 동안 무슨 활동을 할지, 활동비를 어디에 쓸지 적어요. 센터 선생님(청소년지도자)과 같이 써요.",
      },
      {
        key: "form",
        name: "신청서",
        who: ["teacher"],
        how: "센터 선생님이 광진·마포·보라매·서대문·성북청소년센터 중 한 곳으로 메일로 보내 줘요.",
      },
    ],
  },
  // 근거: 재단 「2026년 고교 상상장학생 신규 모집 공고」(공고일 2026-10-23) 첨부 PDF 2~6쪽, 2026-12-30 열람
  // https://scholarship.ktngtogether.com/sclr/view.do?key=2309040008&sn=79
  // 자격 증명서는 종류별 이름에 집안 사정이 드러나서, 공고 붙임1이 쓴 묶음 이름 「복지자격 증빙」으로만 적는다.
  "ktng-sangsang-01": {
    items: [
      {
        key: "form",
        name: "학생 지원서",
        who: ["me"],
        how: "재단 홈페이지에 내 이름으로 가입하고 내가 직접 써요. 부모님이나 선생님이 대신 쓰면 안 돼요. 영문과 숫자를 섞어 「멘토 매칭 비밀번호」 6자리를 정하고, 지원서를 낸 다음 선생님한테 알려 줘요.",
        links: [
          {
            label: "2026년 공고 보기",
            href: "https://scholarship.ktngtogether.com/sclr/view.do?key=2309040008&sn=79",
          },
        ],
      },
      {
        key: "recommend",
        name: "멘토교사 추천서",
        who: ["teacher"],
        how: "가족이나 친척이 아닌 우리 학교 선생님 한 분한테 \"상상장학 멘토 선생님이 되어 주세요\"라고 부탁해요. 처음 가입하는 선생님은 재직증명서와 통장사본을 올리고 재단 승인을 받아야 해서 일찍 부탁하는 게 좋아요. 선생님이 추천서를 내야 신청이 끝나요.",
      },
      {
        key: "school",
        name: "재학증명서",
        who: ["me"],
        how: "지금 다니는 학교 것으로 떼서 지원서에 붙여요.",
        cert: "school-enrollment",
      },
      {
        key: "family",
        name: "가족관계증명서(상세)",
        who: ["parent"],
        how: "내가 아니라 아버지나 어머니 한 분 기준으로 떼요. 종류를 고를 때 「상세」를 골라요.",
        cert: "family-relation",
      },
      {
        key: "welfare",
        name: "복지자격 증빙",
        who: ["parent"],
        how: "집마다 내는 증명서가 달라요. 공고 첨부 파일 3쪽 표에서 우리 집에 맞는 것을 찾아요. 집 상황에 따라 더 내는 서류도 같은 쪽에 있어요. 잘 모르겠으면 부모님이 주민센터에 물어보는 게 제일 정확해요.",
      },
    ],
    note: "2026년 공고에 적힌 서류예요. 증명서는 공고가 올라온 날 이후에 떼고, 주민등록번호 뒷자리는 가리고 내요. 다음 모집 때는 달라질 수 있으니 새 공고를 꼭 확인해요.",
  },
  "contest-ulsan-volunteer-01": {
    items: [
      {
        key: "entry",
        name: "참가신청서",
        who: ["me"],
        how: "공고 글 아래 「붙임2 참가신청서」 파일을 내려받아 「청소년 개인」 양식을 써요(동아리로 나가면 「청소년 단체」 양식). 다 쓰면 uywc@yesulsan.kr 로 메일을 보내요.",
        formOnProgramPage: true,
      },
    ],
  },
  "contest-gangwon-volunteer-01": {
    items: [
      {
        key: "entry",
        name: "참가신청서(청소년부문)",
        who: ["me"],
        how: "공고 글 아래 「붙임2 참가신청서_청소년부문」 파일을 내려받아 써요. gwysc@gwysc.or.kr 로 메일을 보낸 다음, 033-732-6704로 꼭 전화해서 잘 들어갔는지 물어봐요.",
        formOnProgramPage: true,
      },
    ],
  },
  "contest-icm-comic-01": {
    items: [
      {
        key: "intro",
        name: "작품소개서",
        who: ["me"],
        how: "작품이랑 같이 공모전 홈페이지에서 내요. 작품과 작품소개서에는 이름·학교·나이를 적으면 안 돼요.",
        formOnProgramPage: true,
      },
      {
        key: "studentid",
        name: "학생증",
        who: ["me"],
        when: "상을 받으면",
        how: "상을 받게 되면 그때 따로 내요. 미리 사진으로 찍어 두면 편해요.",
      },
      {
        key: "account",
        name: "계좌",
        who: ["me"],
        when: "상을 받으면",
        how: "상금을 받을 계좌를 상을 받게 되면 그때 따로 알려줘요.",
      },
      {
        key: "guardian",
        name: "보호자 동의서",
        who: ["parent"],
        when: "상을 받으면",
        how: "아직 만 19세가 안 됐으면 부모님(보호자)이 써 주는 동의서도 같이 내야 해요.",
      },
    ],
  },
  "mindcare-voucher-01": {
    items: [
      {
        key: "referral",
        name: "의뢰서",
        who: ["teacher"],
        how: "청소년상담복지센터나 학교 Wee센터에 가서 상담 선생님한테 받아요. 어디로 가야 할지 모르겠으면 청소년전화 1388에 전화하면 가까운 곳으로 이어줘요. 받은 지 3개월 안에 신청해야 해요.",
      },
    ],
    note: "아직 만 19세가 안 됐으면 부모님이나 보호자 한 분의 동의도 있어야 해요.",
  },
  "housing-02": {
    items: [
      {
        key: "plan",
        name: "사용계획서",
        who: ["me", "teacher"],
        how: "그 돈을 어디에 쓸지 적는 종이예요. 지내던 시설 선생님이나 가정위탁지원센터와 같이 써서, 사는 곳 주민센터에 내요.",
      },
    ],
  },
  "contest-kosa-aisw-01": {
    items: [
      {
        key: "entry",
        name: "참가신청서",
        who: ["me"],
        how: "협회 공지 페이지에서 서식을 받아서 써요.",
        formOnProgramPage: true,
      },
    ],
  },
  // 시연용 예시 공고(lib/pilot/demo.ts). 실제 공고의 서류가 아니다
  "demo-textbook": {
    items: [
      { key: "form", name: "신청서", who: ["me"], how: "재단에서 주는 신청서에 이름과 사고 싶은 교재를 적어요." },
      {
        key: "school",
        name: "재학증명서",
        who: ["me"],
        how: "학교 행정실이나 정부24에서 떼요.",
        cert: "school-enrollment",
      },
      {
        key: "resident",
        name: "주민등록 등본",
        who: ["parent"],
        how: "부모님이 휴대폰 앱이나 주민센터에서 떼요.",
        cert: "resident-register",
      },
      { key: "letter", name: "추천서", who: ["teacher"], how: "담임 선생님께 \"추천서 부탁드려도 될까요?\"라고 말해봐요." },
    ],
  },
};

export function docsFor(programId: string): ProgramDocs | undefined {
  const d = PROGRAM_DOCS[programId];
  return d && d.items.length > 0 ? d : undefined;
}

/** 진행판에 「서류 2/3」처럼 쓰는 수. 이 공고 표에 없는 키(옛 기록)는 세지 않는다. */
export function countChecked(programId: string, checked: readonly string[]): { done: number; total: number } {
  const d = docsFor(programId);
  if (!d) return { done: 0, total: 0 };
  const keys = new Set(d.items.map((i) => i.key));
  const done = new Set(checked.filter((k) => keys.has(k))).size;
  return { done, total: d.items.length };
}
