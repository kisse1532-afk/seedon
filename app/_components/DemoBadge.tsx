/** 실제 자료가 아니라는 표시. 예시를 보여 주는 화면에는 꼭 붙인다. */
export default function DemoBadge({ children = "시연용 예시" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-sos-tile px-2.5 py-1 text-[11.5px] font-bold leading-none text-sos-ink ring-1 ring-sos-line">
      {children}
    </span>
  );
}
