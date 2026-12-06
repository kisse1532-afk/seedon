import { getEnrollmentBadgeLabel, type Program } from "@/lib/data";
import { Badge, ddayTone } from "@/app/_components/DdayBadge";

type BadgeSource = Pick<Program, "apply_deadline" | "enrollment_status" | "reopen_note">;

/**
 * 접수 상태 배지 — 문구는 getEnrollmentBadgeLabel(lib/data.ts)이 정한 그대로 쓴다.
 *
 * 2026-12 디자인 다듬기(이슈 #118): 각진 작은 도장 대신 카드의 마감 배지(DdayBadge)와
 * 같은 둥근 모양·같은 색 규칙을 쓴다. 마감이 7일 안이면 급한 정도에 따라 빨강→주황→
 * 연한 주황, 이번 회차가 끝났거나 상시인 건 회색으로 눌러서 "지금 움직여야 하는" 것만
 * 따뜻한 색이 나게 한다.
 */
export default function EnrollmentBadge({ program, className = "" }: { program: BadgeSource; className?: string }) {
  const label = getEnrollmentBadgeLabel(program);
  if (!label) return null;

  let tone: Parameters<typeof Badge>[0]["tone"] = "quiet";
  if (!program.reopen_note) {
    if (label === "오늘 마감") tone = ddayTone(0);
    const m = label.match(/^마감 D-(\d+)$/);
    if (m) tone = ddayTone(Number(m[1]));
  }

  return (
    <Badge tone={tone} className={className}>
      {label}
    </Badge>
  );
}
