import { getDeadlineStamp, type Program } from "@/lib/data";

/**
 * 카드 오른쪽 위 마감 배지 (2026-12 디자인 다듬기, 이슈 #118).
 *
 * 색은 지금 사이트 토큰을 그대로 쓴다(로드 2026-12-06). 급할수록 따뜻하게:
 *   D-3까지   주황 CTA 색(#FFAE6B) 바탕 + 짙은 숲 초록 글자 (6.1:1)
 *   D-7까지   연한 주황(sos-tile) 바탕 + 진한 주황 글자 #B84000 (5.1:1)
 *   그 뒤     민트 바탕 + 에메랄드 글자 (4.9:1)
 *   상시·끝남 베이지 바탕 + 회색 글자
 * 시안의 #F05100 바탕에 흰 글자는 3.6:1이라 작은 글씨 기준(4.5:1)에 못 미쳐서,
 * 그 주황은 글자색 쪽(#B84000, 같은 계열을 진하게)으로만 가져왔다.
 * 마감 날짜만 말하고, 받는 사람에 대한 말은 붙이지 않는다.
 *
 * 날짜 계산은 기존 getDeadlineStamp(lib/data.ts)를 그대로 쓴다 — 화면 모양만 바꾼다.
 */
const TONE = {
  urgent: "bg-cta text-ink",
  week: "bg-sos-tile text-[#b84000] ring-1 ring-sos-line",
  later: "bg-mint text-primary-deep",
  quiet: "bg-sage-line text-body",
} as const;

export function daysLeftFromLabel(label: string): number | null {
  if (label === "오늘") return 0;
  const m = label.match(/^D-(\d+)$/);
  return m ? Number(m[1]) : null;
}

export function ddayTone(days: number | null): keyof typeof TONE {
  if (days === null) return "quiet";
  if (days <= 3) return "urgent";
  if (days <= 7) return "week";
  return "later";
}

export function Badge({ tone, children, className = "" }: { tone: keyof typeof TONE; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[12px] font-extrabold leading-none tabular-nums whitespace-nowrap ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export default function DdayBadge({
  program,
  className = "",
}: {
  program: Pick<Program, "apply_deadline" | "enrollment_status">;
  className?: string;
}) {
  const stamp = getDeadlineStamp(program);
  if (stamp.tone === "always") return null;
  const days = daysLeftFromLabel(stamp.label);
  return (
    <Badge tone={ddayTone(days)} className={className}>
      {stamp.label === "오늘" ? "오늘 마감" : stamp.label}
    </Badge>
  );
}
