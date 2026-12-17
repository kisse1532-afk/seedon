import { getDeadlineStamp, type Program } from "@/lib/data";
import TrackedLink from "@/app/_components/TrackedLink";
import CategoryChip from "@/app/_components/CategoryChip";
import { briefFor } from "@/lib/program-brief";
import DdayBadge, { Badge } from "@/app/_components/DdayBadge";

/* 공고 한 장.
   "신청 기간이 있어요"와 "아무 때나 돼요" 두 목록이 같은 생김새를 써야 해서
   부품으로 뺐다.

   2026-12 디자인 다듬기(이슈 #118): 예전엔 한 상자 안에 줄을 긋고 왼쪽에 날짜
   도장을 세웠는데, 로드가 "AI가 만든 티가 난다"고 해서 생활 앱처럼 바꿨다 —
   공고마다 흰 카드 한 장, 왼쪽 위 분야 칩, 오른쪽 위 마감 배지, 굵은 제목,
   아래 회색 한 줄(기관 · 마감일). 목록 쪽은 카드 사이에 간격(space-y-3)만 둔다. */

/**
 * 상시 목록에서 배지에 찍을 문구.
 * "아무 때나 돼요" 섹션 안에서 배지까지 "상시"라고 하면 같은 말이 두 번이라
 * 자리만 먹는다. 대신 "그래서 내가 뭘 하면 되는지"를 넣는다.
 */
const ALWAYS_ACTION: Record<string, string> = {
  "상시 신청": "바로 신청",
  "언제든 이용": "바로 이용",
  "기관 통해 신청": "기관 통해",
};

export default function ProgramRow({
  program,
  variant = "deadline",
  applied = false,
  from,
  simple = false,
}: {
  program: Program;
  /**
   * "always"면 D-day 대신 "무엇을 하면 되는지"를 도장에 찍는다.
   * "closed"는 이번 모집이 끝난 것 — 도장에 "끝남"을 찍어 지금 신청할 수 있는 것처럼 보이지 않게 한다.
   */
  variant?: "deadline" | "always" | "closed";
  /** 이 기기에서 「신청했어요」를 눌러 둔 공고면 제목 옆에 표시한다 (공고 목록 화면) */
  applied?: boolean;
  /** 상세 화면의 「← 뒤로」가 돌아올 곳. "list"면 공고 목록(/programs), "mine"이면 나에게 맞는 공고(/alerts) */
  from?: "list" | "mine";
  /** 홈의 대표 공고용. 알약은 분야·마감 두 개만, 요약은 짧은 한 줄(lib/program-brief.ts)로 폰에서도 보인다 */
  simple?: boolean;
}) {
  const stamp = getDeadlineStamp(program);
  const quietLabel =
    variant === "closed"
      ? "이번엔 끝남"
      : variant === "always" || stamp.tone === "always"
        ? (ALWAYS_ACTION[program.enrollment_status ?? ""] ?? "상시")
        : undefined;

  // 아래 회색 줄: 기관 · (마감일 또는 다음 모집 안내)
  const meta =
    variant === "closed" && program.reopen_note
      ? `${program.org} · ${program.reopen_note}`
      : !quietLabel && stamp.caption
        ? `${program.org} · ${stamp.caption}`
        : program.org;

  return (
    <TrackedLink
      href={from ? `/apply/${program.id}?from=${from}` : `/apply/${program.id}`}
      event="category_card_click"
      programId={program.id}
      category={program.category}
      className="group block rounded-card bg-white px-4 py-4 shadow-card ring-1 ring-brand-border transition hover:-translate-y-0.5 hover:ring-primary-deep/50 sm:px-5"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <CategoryChip slug={program.category} className={simple ? "!text-[13px]" : ""} />
          {!simple && program.org_type && (
            <span className="rounded-full bg-sage-line px-2 py-1 text-[11px] font-semibold leading-none text-body">
              {program.org_type === "public" ? "공공" : "비영리"}
            </span>
          )}
          {applied && (
            <span className="rounded-full bg-mint px-2 py-1 text-[11px] font-bold leading-none text-primary-deep">
              ✓ 신청했어요
            </span>
          )}
        </span>
        {quietLabel ? (
          <Badge tone="quiet" className={simple ? "!text-[13px]" : ""}>
            {quietLabel}
          </Badge>
        ) : (
          <DdayBadge program={program} className={simple ? "!text-[13px]" : ""} />
        )}
      </span>

      <span
        className={`mt-2.5 block font-bold leading-snug tracking-[-0.01em] text-ink sm:text-[17px] ${simple ? "text-[17px]" : "text-[16px]"}`}
      >
        {program.title}
      </span>
      <span className="mt-1 block truncate text-[13px] text-meta">{meta}</span>
      {/* 넓은 화면에서는 한 줄 요약까지 — 제목만으로는 뭔지 모를 때 판단을 돕는다. */}
      <span className={`mt-1.5 truncate text-[13px] leading-relaxed text-ink-60 ${simple ? "block" : "hidden sm:block"}`}>
        {simple ? briefFor(program).line : program.description}
      </span>
    </TrackedLink>
  );
}
