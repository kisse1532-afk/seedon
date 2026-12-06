import type { Metadata } from "next";
import Link from "next/link";
import { fetchPublishedPrograms } from "@/lib/queries";
import { todayKST } from "@/lib/program-filter";
import ProgramBrowser from "./ProgramBrowser";

/**
 * /programs — 공고 목록 (2026-12-06 로드 "학생들은 공고를 먼저 봐야지").
 *
 * 씨드온이 모아 둔 공개 공고 전부를 마감 가까운 순으로 보여 주고, 학년·지역·분야로
 * 거를 수 있게 한다. 로그인 없이 쓰고, 고른 조건은 이 기기에만 기억한다
 * (lib/program-filter.ts 설명 참고).
 */

// 리서치팀이 공고를 올리거나 마감이 지나면 바로 반영되도록 매번 새로 읽는다.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "공고 모아 보기",
  description: "장학금·멘토링·진로체험 같은 청소년 지원 공고를 마감 가까운 순으로 모았어요. 학년·지역·분야로 골라 볼 수 있어요.",
  alternates: { canonical: "/programs" },
};

export default async function ProgramsPage() {
  const programs = await fetchPublishedPrograms();
  // 한국 시간 기준 오늘 (서버는 세계 표준시라 밤 12시~아침 9시엔 하루 늦다)
  const today = todayKST();

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link href="/" className="text-[13px] font-medium text-meta transition hover:text-ink">
          ← 홈으로
        </Link>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight text-ink">공고 모아 보기</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-60">
          마감이 가까운 것부터 보여줘요. 공고를 누르면 쉬운 말 안내와 신청하는 곳이 나와요.
        </p>
      </div>
      <ProgramBrowser programs={programs} today={today} />
    </div>
  );
}
