import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "씨드온 시연판 (시연용 가상 제도)",
  description: "학생, 선생님, 부모님이 신청 한 건을 함께 준비하는 과정을 가상 제도로 보여줘요.",
  // 가상 제도가 검색에 나와 진짜 공고로 오해받으면 안 된다
  robots: { index: false, follow: false },
};

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-cream text-[15px] leading-relaxed text-body print:min-h-0 print:bg-white">{children}</div>;
}
