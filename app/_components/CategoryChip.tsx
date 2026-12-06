import { categories, type Category } from "@/lib/data";

/**
 * 분야 칩 — 카드 왼쪽 위에 붙는 작은 이름표 (2026-12 디자인 다듬기, 이슈 #118).
 *
 * 색은 새로 만들지 않고 브랜드 에메랄드(primary-deep) 한 가지로 칠한다(로드 2026-12-06
 * "기존 디자인의 색감만 가져와서"). 흰 글자 5.4:1.
 * 분야 이름만 쓴다. 대상 조건(소득 등)은 절대 칩으로 만들지 않는다(절대규칙 1).
 */
export function categoryLabel(slug: Category) {
  return categories.find((c) => c.slug === slug)?.label ?? "";
}

export default function CategoryChip({ slug, className = "" }: { slug: Category; className?: string }) {
  const label = categoryLabel(slug);
  if (!label) return null;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11.5px] font-bold leading-none bg-primary-deep text-white ${className}`}
    >
      {label}
    </span>
  );
}
