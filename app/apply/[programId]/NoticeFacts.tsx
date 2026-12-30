import type { Program } from "@/lib/data";

/**
 * 선생님이 올린 안내문에서 만든 카드에만 붙는 칸 — 어른의 추천이 필요한지.
 *
 * 마감·누가 신청할 수 있나는 상세 화면 위쪽(언제까지 / 신청 전 안내)이 이미 보여준다.
 * 여기서는 거기 없는 것만 더한다.
 */
export default function NoticeFacts({ program }: { program: Program }) {
  if (!program.needs_recommendation) return null;
  return (
    <p className="rounded-card border border-sage-border bg-mint px-5 py-4 text-sm leading-relaxed text-body">
      <b className="text-ink">어른의 추천이 필요해요.</b>{" "}
      나를 아는 선생님께 &ldquo;이거 신청하고 싶은데 추천해주실 수
      있어요?&rdquo;라고 말해보세요.
    </p>
  );
}
