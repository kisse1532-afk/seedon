/**
 * 시연용 예시 자료 — **실제 공고·학생·학교가 아니다.**
 *
 * 왜: 로컬·미리보기처럼 DB 표가 아직 없거나 연결이 안 될 때도 핵심 화면이 비지 않아야 한다.
 * 지킬 것
 *  - 공고 이름은 모두 「[예시]」로 시작하고, 실제 기관 이름·금액·전화번호·링크를 쓰지 않는다.
 *  - DB에서 실제 공고를 하나라도 읽었으면 목록에 섞지 않는다(lib/pilot/programs.ts).
 *  - 화면은 예시일 때 「시연용 예시」 배지를 꼭 붙인다.
 *
 * node --test로 바로 시험하려고 타입만 불러온다.
 */
import type { Program } from "@/lib/data";
import type { HelpKind, RequestStatus, TeacherRole } from "@/lib/pilot/rules";

export const DEMO_PREFIX = "demo-";
export const isDemoId = (id: string) => id.startsWith(DEMO_PREFIX);

/** 시연용 학교 초대 코드. 이 코드로는 예시 자료만 열린다(실제 요청은 절대 안 나온다). */
export const DEMO_SCHOOL_CODE = "DEMO-2026";

const plus = (today: string, days: number) =>
  new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10);

/** 마감일은 오늘 기준으로 만든다 — 시연하는 날마다 「끝난 공고」가 되지 않게. */
export function demoPrograms(today: string): Program[] {
  const base = { tags: [], status: "published" as const, target_regions: null };
  return [
    {
      ...base,
      id: "demo-textbook",
      title: "[예시] 새 학기 교재비 지원",
      org: "예시 장학재단",
      description: "새 학기에 쓸 문제집이나 교재를 살 돈을 도와줘요. 신청서와 서류를 같이 내면 돼요.",
      category: "education",
      apply_deadline: plus(today, 9),
      apply_method:
        "먼저 담임 선생님께 \"교재비 지원 신청하고 싶어요\"라고 말해보세요. 신청서를 쓰고 서류를 모아서 재단에 내요.",
      apply_steps: [
        { icon: "1", title: "선생님께 말하기", subtitle: "추천서를 부탁해요" },
        { icon: "2", title: "서류 모으기", subtitle: "부모님과 나눠서 준비해요" },
        { icon: "3", title: "재단에 내기", subtitle: "마감 전에 직접 내요" },
      ],
      who_text: "중학생·고등학생이면 신청해볼 수 있어요. 해당될 것 같으면 신청해보세요.",
      target_grades: ["m1", "m2", "m3", "h1", "h2", "h3"],
      needs_recommendation: true,
    },
    {
      ...base,
      id: "demo-career",
      title: "[예시] 겨울방학 직업 체험 캠프",
      org: "예시 진로체험센터",
      description: "방학 이틀 동안 궁금한 직업을 직접 해봐요. 참가비는 없어요.",
      category: "career",
      apply_deadline: plus(today, 16),
      apply_method: "센터 누리집에서 신청서를 쓰면 돼요. 헷갈리면 진로 선생님께 물어보세요.",
      who_text: "중학교 3학년부터 고등학생까지 신청할 수 있어요.",
      target_grades: ["m3", "h1", "h2", "h3"],
    },
    {
      ...base,
      id: "demo-video",
      title: "[예시] 청소년 짧은 영상 공모전",
      org: "예시 문화재단",
      description: "우리 동네 이야기를 3분 안쪽 영상으로 만들어서 내요. 혼자 해도 되고 친구와 같이 해도 돼요.",
      category: "contest",
      apply_deadline: plus(today, 23),
      apply_method: "영상을 만들고, 참가 신청서와 같이 내요.",
      who_text: "만 14세부터 18세까지 참가할 수 있어요.",
      target_grades: ["m2", "m3", "h1", "h2", "h3", "out"],
    },
    {
      ...base,
      id: "demo-talk",
      title: "[예시] 온라인 진로 상담",
      org: "예시 진로체험센터",
      description: "진로가 고민될 때 글로 물어보면 상담 선생님이 답해줘요.",
      category: "career",
      enrollment_status: "상시 신청",
      apply_method: "하고 싶은 이야기를 적어서 보내면 돼요.",
      who_text: "청소년이면 누구나 쓸 수 있어요.",
    },
  ];
}

export function demoProgram(id: string, today: string): Program | undefined {
  return demoPrograms(today).find((p) => p.id === id);
}

/** 시연에서 쓰는 선생님 번호. 역할마다 달라서 다른 역할의 요청은 안 보인다. */
export const DEMO_TEACHER_NO: Record<TeacherRole, string> = {
  homeroom: "DEMO-01",
  wee: "DEMO-02",
  welfare: "DEMO-03",
  career: "DEMO-04",
  other: "DEMO-05",
};

export type TeacherRequest = {
  id: string;
  /** 학생이 직접 적은 이름표(별명). 실명을 적으라고 하지 않는다 */
  nameTag: string;
  programId: string;
  programTitle: string;
  deadline: string | null;
  kinds: HelpKind[];
  status: RequestStatus;
  createdAt: string;
};

/** 예시 요청. 이름표는 실제 학생이 아니라 「예시 학생」이다. */
export function demoRequests(role: TeacherRole, today: string): TeacherRequest[] {
  const [textbook, career, video] = demoPrograms(today);
  const row = (
    id: string,
    nameTag: string,
    p: Program,
    kinds: HelpKind[],
    status: RequestStatus,
    daysAgo: number,
  ): TeacherRequest => ({
    id: `demo-${role}-${id}`,
    nameTag,
    programId: p.id,
    programTitle: p.title,
    deadline: p.apply_deadline ?? null,
    kinds,
    status,
    createdAt: plus(today, -daysAgo),
  });
  switch (role) {
    case "homeroom":
      return [
        row("1", "예시 학생 A", textbook, ["recommend", "school-doc"], "new", 0),
        row("2", "예시 학생 B", video, ["ask"], "new", 1),
        row("3", "예시 학생 C", textbook, ["recommend"], "done", 4),
      ];
    case "career":
      return [row("1", "예시 학생 D", career, ["ask"], "new", 0)];
    case "wee":
      return [row("1", "예시 학생 E", textbook, ["ask"], "doing", 2)];
    case "welfare":
      return [row("1", "예시 학생 F", textbook, ["school-doc"], "new", 1)];
    case "other":
      return [];
  }
}

/** 안내문 올리기 시연에 쓰는 예시 글. 일부러 딱딱한 말이 섞여 있다. */
export function demoNoticeText(today: string): string {
  const d = plus(today, 14);
  const [y, m, day] = d.split("-").map(Number);
  return `2학기 청소년 진로체험 프로그램 참가자 모집
주관: 예시 진로체험센터
지원내용: 직업인과의 만남 및 1일 현장체험을 제공합니다.
참가대상: 관내 중학교 3학년 및 고등학생
신청기간: ${y}년 ${m}월 ${day}일까지
신청방법: 센터 누리집에서 신청서를 작성하여 제출하시기 바랍니다.
안내: https://example.com/notice
문의: 02-000-0000`;
}
