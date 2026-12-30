import "server-only";
import { fetchPublishedPrograms } from "@/lib/queries";
import { todayKST } from "@/lib/program-filter";
import type { Program } from "@/lib/data";
import { demoPrograms } from "@/lib/pilot/demo";

/** 실제 공고가 하나라도 있으면 실제 것만. 하나도 못 읽었을 때만 「시연용 예시」로 채운다. */
export async function programsOrDemo(): Promise<{ programs: Program[]; demo: boolean; today: string }> {
  const today = todayKST();
  const programs = await fetchPublishedPrograms();
  return programs.length > 0 ? { programs, demo: false, today } : { programs: demoPrograms(today), demo: true, today };
}
