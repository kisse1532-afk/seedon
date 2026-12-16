"use client";

export default function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-full bg-primary-deep px-5 py-2.5 text-[14px] font-bold text-white hover:brightness-110">
      인쇄 · PDF로 저장
    </button>
  );
}
