import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchProgram } from "@/lib/queries";
import TrackedLink from "@/app/_components/TrackedLink";
import BookmarkButton from "@/app/_components/BookmarkButton";
import CategoryChip from "@/app/_components/CategoryChip";
import { Badge, ddayTone } from "@/app/_components/DdayBadge";
import PhoneLink from "@/app/_components/PhoneLink";
import TrackPageView from "@/app/_components/TrackPageView";
import { submitHelpRequest } from "./actions";
import { submitCardReport } from "./report-actions";
import AppliedButton from "./AppliedButton";
import ApplySteps from "./ApplySteps";
import CardReportButton from "./CardReportButton";
import DocChecklist from "./DocChecklist";
import Fold from "./Fold";
import HelpChatbot from "./HelpChatbot";
import Reviews from "./Reviews";
import { OG_IMAGE_PATH, OG_ALT } from "@/lib/og-card";
import { briefFor, mainButtonLabel, nextRoundText } from "@/lib/program-brief";
import { WHO_LABEL, docsFor } from "@/lib/program-docs";
import { daysUntil, deadlineSentence, isClosedNow, splitWhoCanApply, todayKST } from "@/lib/program-filter";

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

  const submitHelp = submitHelpRequest.bind(null, programId);
  const reportCard = submitCardReport.bind(null, programId);

  // 번호로 시작하는 값만 실제 전화번호로 본다. "1544-3412", "120 (다산콜센터)"는
  // 걸리고, "학교 진로진학상담교사에게 문의" 같은 안내문은 걸리지 않는다.
  // 안내문에까지 전화 링크를 걸면 눌러도 아무 일이 없어 고장난 줄 안다.
  const phoneNumber = program.phone?.match(/^\d[\d-]{2,}/)?.[0];

  // 링크가 기관 대문이라 거기서 더 찾아야 하는 경우.
  const isInfoLink = program.link_kind === "info";

  // 조건은 첫 화면에 펼치지 않고 「설명과 조건」에 접어 둔다(절대규칙 1).
  // apply_method 안에 "신청할 수 있는 사람: …" 문단이 있으면 떼어 와서 거기에 둔다.
  // who_text(쉬운 말로 따로 적은 칸)가 있으면 그걸 먼저 쓴다.
  const { how: howToApply, who: whoFromMethod } = splitWhoCanApply(program.apply_method);
  const who = program.who_text?.trim() || whoFromMethod;

  const today = todayKST(); // 한국 시간 기준 오늘
  const closed = isClosedNow(program, today);
  const brief = briefFor(program);
  const docs = docsFor(program.id);
  const steps = program.apply_steps ?? [];
  const daysLeft = program.apply_deadline ? daysUntil(program.apply_deadline, today) : null;

  // 신청 절차 없이 그냥 쓰는 것(1388, 앱, 검사 등). 「신청을 마쳤어요」가 말이 안 되므로 안 보인다.
  const justUse = program.enrollment_status === "언제든 이용";

  // 준비할 것: 서류 이름과 누가 준비하는지만. 서류 목록이 없어도 어른 추천이 필요하면 그 한 줄은 보여 준다.
  // 끝난 공고는 지금 할 일이 아니므로 여기 펼치지 않는다(「준비하는 방법」에 접혀 있다).
  const toPrepare = closed ? [] : [
    ...(docs?.items.map((d) => ({ name: d.name, who: d.who.map((w) => WHO_LABEL[w]).join(" · ") })) ?? []),
    ...(program.needs_recommendation && !docs ? [{ name: "추천", who: "선생님이" }] : []),
  ];

  const facts: { label: string; text: string; cond?: string | null; note?: string }[] = [
    ...(brief.what ? [{ label: "무엇을", text: brief.what }] : []),
    {
      label: "누가",
      text: brief.who ?? "「설명과 조건」이나 공식 페이지에서 확인해요",
      cond: brief.cond,
      note: "씨드온은 되는지 안 되는지 정해 주지 않아요.",
    },
    closed
      ? {
          label: "다음 모집",
          text: nextRoundText(program.reopen_note),
          note: "위쪽 책갈피로 저장해 두면 「내 신청」에서 다시 찾기 쉬워요.",
        }
      : { label: "언제까지", text: deadlineSentence(program, today) },
  ];

  // 공고 목록·나에게 맞는 공고에서 왔으면 거기로, 아니면 예전처럼 분야 목록으로 돌아간다.
  const backHref =
    from === "list" ? "/programs" : from === "mine" ? "/alerts" : `/category/${program.category}`;

  const officialLink = (className: string) =>
    program.link && (
      <TrackedLink
        href={program.link}
        event="apply_link_click"
        programId={program.id}
        category={program.category}
        external
        className={className}
      >
        {mainButtonLabel(program, closed)} ↗
      </TrackedLink>
    );
  const mainButton =
    "block w-full rounded-2xl bg-cta px-4 py-3.5 text-center text-[17px] font-bold text-ink transition hover:brightness-95";
  const textLink = "font-semibold text-primary-deep underline underline-offset-4";

  return (
    // 2026-12-16 안내문 정리: 최대 10덩어리로 쌓이던 화면을 흰 판 하나 안의 세 구역
    // (핵심 요약 · 준비할 것 · 더 알아보기)과 주 버튼 하나로 줄였다. 상자 안에 상자를 넣지 않고
    // 얇은 줄로만 나눈다. 글자 크기는 22·17·15·13 네 가지만 쓴다.
    <div className="mx-auto max-w-lg">
      {/* 조회 기록은 브라우저에서 남긴다 — 봇·링크 미리보기까지 세지 않기 위해서 */}
      <TrackPageView programId={program.id} category={program.category} />
      <Link href={backHref} className="mb-3 inline-block text-[13px] font-medium text-meta transition hover:text-ink">
        ← 뒤로
      </Link>

      <article className="divide-y divide-sage-border rounded-card border border-sage-border bg-white px-5">
        <section className="relative py-5">
          <BookmarkButton
            programId={program.id}
            className="absolute -right-2 top-3 p-2 text-meta hover:text-primary-deep"
          />
          {/* 끝난 공고는 그 말부터 한다. 한 번만 말하고, 아래에서는 다음 모집만 알려 준다 */}
          {closed && <p className="mb-3 pr-9 text-[17px] font-bold text-sos-num">이번 모집은 끝났어요</p>}
          <div className="flex items-center gap-1.5 pr-9">
            <CategoryChip slug={program.category} className="!text-[13px]" />
            {!closed &&
              (daysLeft !== null ? (
                <Badge tone={ddayTone(daysLeft)} className="!text-[13px]">
                  {daysLeft === 0 ? "오늘 마감" : `D-${daysLeft}`}
                </Badge>
              ) : (
                program.enrollment_status && (
                  <Badge tone="quiet" className="!text-[13px]">
                    {program.enrollment_status}
                  </Badge>
                )
              ))}
          </div>
          <h1 className="mt-3 text-[22px] font-extrabold leading-[1.3] tracking-[-0.02em] text-ink">{program.title}</h1>
          <p className="mt-0.5 text-[13px] text-meta">{program.org}</p>
          <p className="mt-2.5 text-[15px] leading-relaxed text-body">{brief.line}</p>

          <dl className="mt-4 space-y-2.5 text-[15px] leading-normal">
            {facts.map((f) => (
              <div key={f.label} className="flex gap-3">
                <dt className="w-[60px] shrink-0 font-bold text-primary-deep">{f.label}</dt>
                <dd className="min-w-0 text-ink">
                  {f.text}
                  {f.cond && <span className="block">{f.cond}</span>}
                  {f.note && <span className="block text-[13px] text-meta">{f.note}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {toPrepare.length > 0 && (
          <section className="py-5">
            <h2 className="text-[17px] font-bold text-ink">준비할 것 {toPrepare.length}개</h2>
            <ul className="mt-2.5 space-y-2 text-[15px]">
              {toPrepare.map((d) => (
                <li key={d.name} className="flex justify-between gap-3">
                  <span className="text-ink">{d.name}</span>
                  <span className="shrink-0 text-meta">{d.who}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* 주 버튼은 「더 알아보기」 위에 그냥 놓는다. 아래에 붙여 두면 펼친 글을 가린다 (검사 #141 P1) */}
        <div className="pb-2 pt-5">
          {closed ? (
            <Link href="/programs" className={mainButton}>
              지금 열린 공고 보기
            </Link>
          ) : (
            officialLink(mainButton)
          )}
          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 text-[13px]">
            {closed && officialLink("py-2 text-ink-60 underline underline-offset-4 hover:text-ink")}
            {justUse && phoneNumber && (
              <PhoneLink number={phoneNumber} className="py-2 font-bold text-sos-num underline underline-offset-4">
                {phoneNumber} 전화하기
              </PhoneLink>
            )}
            <AppliedButton programId={program.id} canMark={!closed && !justUse} />
            <HelpChatbot
              programTitle={program.title}
              description={program.description}
              applyMethod={program.apply_method ?? null}
              applySteps={program.apply_steps ?? null}
              submitHelp={submitHelp}
            />
          </div>
        </div>

        <section className="pb-1 pt-5">
          <h2 className="text-[17px] font-bold text-ink">더 알아보기</h2>
          <div className="mt-1">
            <Fold title="설명과 조건">
              <p>{program.description}</p>
              <p>{who || "더 자세한 조건은 공식 페이지에 적혀 있어요."}</p>
              <p className="text-[13px] text-ink-60">
                내가 되는지 헷갈리면 학교 선생님이나 청소년전화 1388에 물어보는 게 제일 정확해요.
              </p>
            </Fold>

            {(steps.length > 0 || howToApply || isInfoLink) && (
              <Fold title="신청 순서와 방법">
                <ApplySteps steps={steps} />
                {howToApply && <p className="whitespace-pre-line">{howToApply}</p>}
                {/* 링크가 기관 대문일 때는 그렇다고 미리 말해준다. 기대를 먼저 맞춰주면
                    헛걸음이 줄어든다 (2026-08-15 로드 지적). */}
                {isInfoLink && (
                  <p className="text-[13px] text-ink-60">
                    「기관 홈페이지 열기」는 기관 홈페이지로 가요. 이 프로그램만 따로 있는 신청 페이지는 아직 못
                    찾았어요.
                  </p>
                )}
              </Fold>
            )}

            {(docs || program.needs_recommendation) && (
              <Fold title="준비하는 방법">
                {program.needs_recommendation && (
                  <p>
                    나를 아는 선생님께 &ldquo;이거 신청하고 싶은데 추천해주실 수 있어요?&rdquo;라고 말해보세요.
                  </p>
                )}
                <DocChecklist programId={program.id} programLink={program.link ?? null} />
              </Fold>
            )}

            <Reviews programId={program.id} />

            <Fold title="문의와 오류 신고" aside={phoneNumber}>
              {phoneNumber ? (
                <p>
                  <PhoneLink number={phoneNumber} className={textLink}>
                    {program.phone}
                  </PhoneLink>
                </p>
              ) : (
                <p>{program.phone || "잘 모르겠으면 청소년전화 1388에 물어봐도 돼요."}</p>
              )}
              {/* 카드마다 「정보가 틀렸어요」 (인계함 2026.10.16 제품 과업 6) */}
              <CardReportButton action={reportCard} />
            </Fold>
          </div>
        </section>
      </article>
    </div>
  );
}
