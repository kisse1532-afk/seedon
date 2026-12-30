import type { Metadata } from "next";
import DemoBadge from "@/app/_components/DemoBadge";
import Logo from "@/app/_components/Logo";
import { APP_GUIDE, GOV24_GUIDE, ecertView } from "@/lib/ecert-sources";
import { isDemoId } from "@/lib/pilot/demo";
import { readParentToken } from "@/lib/pilot/parent-link";
import { deadlineSentence, isClosedNow, todayKST } from "@/lib/program-filter";
import { docsFor } from "@/lib/program-docs";
import { fetchProgram } from "@/lib/queries";
import ParentChecklist, { type ParentDoc } from "./ParentChecklist";

/**
 * 부모님 도움 링크. 설치·가입 없이 열린다.
 * 보여 주는 것: 공고 이름·마감일·서류. 보여 주지 않는 것: 자녀 이름·학년·맞춤 설정·신청 조건.
 * 주민등록번호 칸과 파일 올리기 칸은 만들지 않는다(서류는 부모님이 앱·정부24에서 직접 떼서 직접 낸다).
 */
export const dynamic = "force-dynamic";

// 카톡 미리보기에 공고 이름이 뜨면 옆 사람이 볼 수 있어 늘 같은 말만 쓴다
export const metadata: Metadata = {
  title: "서류 준비 도와주기",
  description: "앱을 안 깔아도 바로 열려요.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: "씨드온 — 서류 준비를 같이 해주세요", description: "앱을 안 깔아도 바로 열려요." },
};

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-sage pb-12">
      <header className="bg-seed-950 px-4 py-3">
        <div className="mx-auto max-w-md">
          <Logo tone="dark" height={28} />
        </div>
      </header>
      <div className="mx-auto max-w-md space-y-5 px-4 pt-6">{children}</div>
    </div>
  );
}

export default async function ParentHelpPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const today = todayKST();
  const link = readParentToken(token, today);
  const program = link.state === "ok" ? await fetchProgram(link.programId) : undefined;

  if (link.state !== "ok" || !program) {
    const ended = link.state === "ended";
    return (
      <Frame>
        <div className="rounded-card bg-white px-5 py-10 text-center shadow-card">
          <h1 className="text-[18px] font-extrabold text-ink">{ended ? "기한이 지난 링크예요" : "링크를 열 수 없어요"}</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-body">
            {ended ? "자녀에게 링크를 다시 보내 달라고 해주세요." : "주소가 잘렸거나 공고가 내려갔을 수 있어요. 자녀에게 다시 물어봐 주세요."}
          </p>
        </div>
      </Frame>
    );
  }

  const docs = docsFor(program.id);
  const mine: ParentDoc[] = (docs?.items ?? [])
    .filter((i) => i.who.includes("parent"))
    .map((i) => {
      const v = i.cert ? ecertView(i.cert) : undefined;
      return {
        key: i.key,
        name: i.name,
        when: i.when ?? null,
        how: v ? null : i.how,
        issue: v && {
          apps: v.apps.map((a) => ({ name: APP_GUIDE[a].name, href: APP_GUIDE[a].href })),
          office: { name: v.office.name, href: v.office.href, search: v.office.searchName ?? null },
          fallback: v.fallback,
          caution: v.caution ?? null,
        },
      };
    });
  const others = (docs?.items ?? [])
    .filter((i) => !i.who.includes("parent"))
    .map((i) => `${i.name} (${i.who.includes("teacher") ? "선생님" : "자녀"})`);

  return (
    <Frame>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-[13px] font-bold text-primary-deep">자녀가 도움을 부탁했어요</p>
          {isDemoId(program.id) && <DemoBadge />}
        </div>
        <h1 className="text-[23px] font-extrabold leading-snug tracking-[-0.02em] text-ink">서류 준비를 같이 해주세요</h1>
        <div className="rounded-card bg-white px-4 py-3.5 shadow-card">
          <p className="text-[15.5px] font-bold text-ink">{program.title}</p>
          <p className="mt-0.5 text-[13px] text-meta">{program.org}</p>
          <p className="mt-2 text-[13.5px] font-semibold text-body">
            {isClosedNow(program, today) ? "이번 모집은 끝났어요." : deadlineSentence(program, today)}
          </p>
        </div>
      </div>

      <ParentChecklist
        token={token}
        docs={mine}
        others={others}
        programLink={program.link ?? null}
        appNames={[...Object.values(APP_GUIDE).map((a) => a.name), GOV24_GUIDE.name]}
      />

      <section className="space-y-1.5 rounded-card border border-sage-border px-4 py-3.5 text-[12.5px] leading-relaxed text-ink-60">
        <p className="font-bold text-ink">씨드온은 이렇게 해요</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>주민등록번호를 묻지 않아요. 서류 사진이나 파일도 받지 않아요. 뗀 서류는 신청하는 곳에 직접 내요.</li>
          <li>이 화면에는 공고와 서류만 나와요. 자녀의 다른 정보는 보이지 않아요.</li>
          <li>
            체크한 건 이 휴대폰에만 남아요. 링크는 {Number(link.until.slice(5, 7))}월 {Number(link.until.slice(8))}일까지 열려요.
          </li>
          <li>나라가 서류를 바로 보내주는 방식(공공 마이데이터)은 아직 안 돼요. 법인을 만들고 행정안전부 승인을 받은 뒤에 붙일 계획이에요.</li>
        </ul>
      </section>
    </Frame>
  );
}
