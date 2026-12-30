import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchProgram } from "@/lib/queries";
import TrackedLink from "@/app/_components/TrackedLink";
import BookmarkButton from "@/app/_components/BookmarkButton";
import EnrollmentBadge from "@/app/_components/EnrollmentBadge";
import CategoryChip from "@/app/_components/CategoryChip";
import PhoneLink from "@/app/_components/PhoneLink";
import { submitHelpRequest } from "./actions";
import ApplySteps from "./ApplySteps";
import HelpChatbot from "./HelpChatbot";
import Reviews from "./Reviews";
import CardReportButton from "./CardReportButton";
import NoticeFacts from "./NoticeFacts";
import { submitCardReport } from "./report-actions";
import TrackPageView from "@/app/_components/TrackPageView";
import { OG_IMAGE_PATH, OG_ALT } from "@/lib/og-card";
import { categories } from "@/lib/data";
import { deadlineSentence, isClosedNow, splitWhoCanApply, todayKST } from "@/lib/program-filter";
import AppliedButton from "./AppliedButton";
import DocChecklist from "./DocChecklist";
import InstallNudge from "@/app/_components/InstallNudge";
import DemoBadge from "@/app/_components/DemoBadge";
import HelpPanel from "./HelpPanel";
import { isDemoId } from "@/lib/pilot/demo";
import { pilotLive } from "@/lib/pilot/server";

/**
 * 이 카드를 카톡으로 보냈을 때 뜨는 정보.
 *
 * 없으면 어떤 프로그램 링크를 보내도 홈 카드가 뜬다 — 받는 청소년은 무엇에 대한
 * 링크인지 알 수 없다. 선생님이 "이거 봐봐" 하고 보내주는 게 주 경로라 이게 중요하다.
 * canonical도 여기서 자기 주소를 말해야 검색엔진이 홈의 복사본으로 보지 않는다.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ programId: string }>;
}): Promise<Metadata> {
  const { programId } = await params;
  const program = await fetchProgram(programId);
  if (!program) return {};

  const path = `/apply/${program.id}`;
  // 설명은 카드에 두 줄쯤 보이므로 앞부분만. 중간에서 끊기면 말이 이상해진다.
  const desc = program.description.length > 110
    ? program.description.slice(0, 108).trimEnd() + "…"
    : program.description;

  return {
    // 시연용 예시는 실제 공고가 아니라 검색에 잡히면 안 된다
    ...(isDemoId(program.id) ? { robots: { index: false, follow: false } } : {}),
    title: program.title,
    description: desc,
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      title: `${program.title} — ${program.org}`,
      description: desc,
      url: path,
      images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: OG_ALT }],
    },
    twitter: { card: "summary_large_image", title: program.title, description: desc },
  };
}

export default async function ApplyPage({
  params,
  searchParams,
}: {
  params: Promise<{ programId: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const { programId } = await params;
  const { from } = await searchParams;
  const program = await fetchProgram(programId);
  if (!program) return notFound();

  const demo = isDemoId(program.id);

  const submitHelp = submitHelpRequest.bind(null, programId);
  const reportCard = submitCardReport.bind(null, programId);

  // 번호로 시작하는 값만 실제 전화번호로 본다. "1544-3412", "120 (다산콜센터)"는
  // 걸리고, "학교 진로진학상담교사에게 문의" 같은 안내문은 걸리지 않는다.
  const phoneNumber = program.phone?.match(/^\d[\d-]{2,}/)?.[0];

  // 링크가 기관 대문이라 거기서 더 찾아야 하는 경우.
  const isInfoLink = program.link_kind === "info";

  // 「누가 신청할 수 있나요」는 기본 접힘으로 따로 보여준다(절대규칙 1).
  // apply_method 안에 "신청할 수 있는 사람: …" 문단이 있으면 그걸 떼어 와서 거기에 둔다.
  // who_text(쉬운 말로 따로 적은 칸)가 있으면 그걸 먼저 쓴다.
  const { how: howToApply, who: whoFromMethod } = splitWhoCanApply(program.apply_method);
  const who = program.who_text?.trim() || whoFromMethod;
  const today = todayKST(); // 한국 시간 기준 오늘
  const until = deadlineSentence(program, today);
  const categoryLabel = categories.find((c) => c.slug === program.category)?.label;
  // 공고 목록·나에게 맞는 공고에서 왔으면 거기로, 아니면 예전처럼 분야 목록으로 돌아간다.
  const backHref =
    from === "list" ? "/programs" : from === "mine" ? "/alerts" : `/category/${program.category}`;

  return (
    <div className="max-w-md mx-auto space-y-6">
      {/* 조회 기록은 브라우저에서 남긴다 — 봇·링크 미리보기까지 세지 않기 위해서 */}
      {!demo && <TrackPageView programId={program.id} category={program.category} />}
      {demo && (
        <p className="flex items-center gap-2 text-[12.5px] text-ink-60">
          <DemoBadge /> 실제 공고가 아니라 신청할 수 없어요.
        </p>
      )}
      <Link href={backHref} className="text-[13px] font-medium text-meta transition hover:text-ink">
        ← 뒤로
      </Link>

      {/* 2026-12 디자인 다듬기(이슈 #118): 위에 분야 칩·마감 배지, 아래 크고 굵은 제목.
          목록 카드와 같은 칩·배지를 써서 "아까 누른 그 공고"라는 게 바로 이어진다. */}
      <div className="relative space-y-3 rounded-card border border-sage-border bg-white p-5">
        <BookmarkButton
          programId={program.id}
          className="absolute top-4 right-4 text-meta hover:text-primary-deep"
        />
        <div className="flex flex-wrap items-center gap-1.5 pr-9">
          <CategoryChip slug={program.category} />
          <EnrollmentBadge program={program} />
          {program.org_type && (
            <span className="rounded-full bg-sage-line px-2 py-1 text-[11px] font-semibold leading-none text-body">
              {program.org_type === "public" ? "공공" : "비영리"}
            </span>
          )}
        </div>
        <h1 className="text-[23px] font-extrabold leading-[1.3] tracking-[-0.02em] text-ink">{program.title}</h1>
        <p className="text-[13px] text-meta">
          {program.org}
          {categoryLabel && ` · ${categoryLabel}`}
        </p>
        <p className="text-[15px] leading-relaxed text-body">{program.description}</p>

        {/* 학생이 공고에서 제일 먼저 찾는 두 가지 — 언제까지, 누가 (2026-12-06 학생 먼저 흐름) */}
        <div className="!mt-4 space-y-2.5">
          <p className="rounded-xl bg-sage px-4 py-3 text-[14px] leading-relaxed text-body">
            <b className="mr-1.5 font-bold text-ink">언제까지</b>
            {until}
          </p>
          <details className="rounded-xl border border-sage-border px-4 py-3">
            <summary className="cursor-pointer text-[14px] font-bold text-ink">
              신청 전 안내 — 누가 신청할 수 있나요?
            </summary>
            <div className="mt-2.5 space-y-1.5 border-t border-sage-line pt-2.5 text-[13.5px] leading-relaxed text-body">
              {who ? <p>{who}</p> : <p>자세한 조건은 공식 페이지의 공고에 적혀 있어요.</p>}
              <p className="text-ink-60">
                내가 되는지 헷갈리면 학교 선생님이나 청소년전화 1388에 물어보는 게 제일 정확해요.
                씨드온은 되는지 안 되는지 정해 주지 않아요.
              </p>
            </div>
          </details>
        </div>
      </div>

      <NoticeFacts program={program} />

      {program.apply_steps && <ApplySteps steps={program.apply_steps} />}

      <div className="space-y-2.5 rounded-card border border-sage-border bg-white p-5">
        <h2 className="text-[15px] font-bold text-ink">이렇게 신청해요</h2>
        {howToApply && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-body">{howToApply}</p>
        )}
        {/* 링크가 기관 대문일 때는 그렇다고 미리 말해준다. "신청하기"라고 해놓고
            재단 홈으로 보내면 청소년이 거기서 프로그램을 처음부터 다시 찾게 된다
            (2026-08-15 로드 지적). 기대를 먼저 맞춰주면 헛걸음이 줄어든다. */}
        {isInfoLink && (
          <p className="rounded-xl bg-sage px-3.5 py-2.5 text-[13px] leading-relaxed text-ink-60">
            아래 버튼은 기관 홈페이지로 가요. 이 프로그램만 따로 있는 신청
            페이지는 아직 못 찾았어요 — 위에 적힌 방법대로 하는 게 제일 빨라요.
          </p>
        )}
        <div className="flex flex-col gap-2 pt-1.5">
          {program.link && (
            <TrackedLink
              href={program.link}
              event="apply_link_click"
              programId={program.id}
              category={program.category}
              external
              // 이 화면에서 실제 신청으로 넘어가는 버튼은 여기 하나뿐이라, 가장 진한 꽉 찬
              // 초록 버튼은 여기에만 쓴다 (2026-12 디자인 다듬기, 이슈 #118 — 예전 주황 CTA 대신).
              className="block w-full rounded-2xl bg-primary-deep px-4 py-3.5 text-center text-[15px] font-bold text-white transition hover:brightness-110"
            >
              {isInfoLink
                ? "기관 홈페이지 열기 ↗"
                : program.apply_link_label || "공식 페이지 바로가기 ↗"}
            </TrackedLink>
          )}
          {/* phone 칸에는 실제 번호("1544-3412")도 있지만 안내문("학교 진로진학상담
              교사에게 문의")이 들어 있는 프로그램도 있다. 안내문에까지 전화 링크를
              걸면 눌러도 아무 일이 없어 청소년이 고장난 줄 안다. 번호로 시작하는
              것만 걸 수 있는 링크로 만들고, 나머지는 글로만 안내한다. */}
          {phoneNumber ? (
            <PhoneLink
              number={phoneNumber}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-primary-deep/40 bg-white px-4 py-3 text-[14px] font-semibold text-primary-deep transition hover:bg-mint"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
                aria-hidden
              >
                <path d="M6.3 4.5h3l1.5 3.7-1.9 1.1a10.4 10.4 0 0 0 4.8 4.8l1.1-1.9 3.7 1.5v3a1.8 1.8 0 0 1-2 1.8A14.6 14.6 0 0 1 4.5 6.5a1.8 1.8 0 0 1 1.8-2Z" />
              </svg>
              {program.phone}
            </PhoneLink>
          ) : (
            program.phone && (
              <p className="w-full text-[13px] leading-relaxed text-ink-60">
                문의: {program.phone}
              </p>
            )
          )}
        </div>
      </div>

      {/* 공고에 근거 있는 서류 목록이 있을 때만 그려진다 (lib/program-docs.ts) */}
      <DocChecklist programId={program.id} programLink={program.link ?? null} />

      {!isClosedNow(program, today) && (
        <HelpPanel
          programId={program.id}
          title={program.title}
          deadline={program.apply_deadline ?? null}
          today={today}
          live={pilotLive()}
        />
      )}

      {/* 이번 모집이 끝난 공고에는 「신청했어요」 대신 다음 모집 안내를 둔다 (검사 #130 남은 것) */}
      <AppliedButton
        programId={program.id}
        closed={isClosedNow(program, today)}
        hasReopenNote={Boolean(program.reopen_note)}
      />

      {/* 아래 셋은 DB에 글을 남기는 창구라, 실제 공고가 아닌 시연용 예시에는 두지 않는다 */}
      {!demo && (
        <>
          <HelpChatbot
            programTitle={program.title}
            description={program.description}
            applyMethod={program.apply_method ?? null}
            applySteps={program.apply_steps ?? null}
            submitHelp={submitHelp}
          />

          <Reviews programId={program.id} />

          {/* 카드마다 「정보가 틀렸어요」 (인계함 2026.10.16 제품 과업 6) */}
          <CardReportButton action={reportCard} />
        </>
      )}

      <InstallNudge />
    </div>
  );
}
