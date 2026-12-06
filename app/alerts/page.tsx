import type { Metadata } from "next";
import { fetchPublishedPrograms } from "@/lib/queries";
import { todayKST } from "@/lib/program-filter";
import MyOpportunities from "./MyOpportunities";

/**
 * /alerts — 나에게 맞는 공고.
 *
 * 공고 목록(/programs)과 같은 공고를 읽고, 계정에 저장한 맞춤 설정(학년·시도·관심 분야)으로
 * 거른다. 거르는 규칙은 /programs와 같다(lib/program-filter.ts — 확실히 안 맞는 것만 뺀다).
 * 그래서 공고의 대상 칸이 아직 비어 있어도 목록이 텅 비지 않는다.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "나에게 맞는 공고",
  robots: { index: false, follow: false },
};

export default async function AlertsPage() {
  const programs = await fetchPublishedPrograms();
  return <MyOpportunities programs={programs} today={todayKST()} />;
}
