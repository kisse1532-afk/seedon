import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { kstDay, shiftDay, type MetricRow, type SchoolStatus } from "@/lib/metrics";

/**
 * /admin/metrics 에서 읽는 것 (조각 6). 서버 전용 키로만 읽는다.
 * metric_daily 에는 사람 칸이 없어서, 여기서 읽는 것은 처음부터 숫자뿐이다.
 * 표가 아직 없으면(SQL 적용 전) ready=false 를 돌려 화면이 안내를 띄운다.
 */

export type MetricsData = {
  ready: boolean;
  today: string;
  rows: MetricRow[];
  programTitles: Record<string, string>;
};

export async function fetchMetricRows(days = 28): Promise<MetricsData> {
  const today = kstDay();
  if (!supabaseAdmin) return { ready: false, today, rows: [], programTitles: {} };
  const since = shiftDay(today, -(days - 1));
  const { data, error } = await supabaseAdmin
    .from("metric_daily")
    .select("day, metric, program_id, count")
    .gte("day", since)
    .lte("day", today)
    .limit(20000);
  if (error || !data) return { ready: false, today, rows: [], programTitles: {} };
  const rows = data as MetricRow[];

  const ids = [...new Set(rows.map((r) => r.program_id).filter((x): x is string => Boolean(x)))];
  const programTitles: Record<string, string> = {};
  if (ids.length > 0) {
    const { data: progs } = await supabaseAdmin.from("programs").select("id, title").in("id", ids);
    for (const p of (progs ?? []) as { id: string; title: string }[]) programTitles[p.id] = p.title;
  }
  return { ready: true, today, rows, programTitles };
}

export type PilotSchool = { id: string; alias: string; status: SchoolStatus; updated_at: string };

export async function fetchPilotSchools(): Promise<{ ready: boolean; schools: PilotSchool[] }> {
  if (!supabaseAdmin) return { ready: false, schools: [] };
  const { data, error } = await supabaseAdmin
    .from("pilot_schools")
    .select("id, alias, status, updated_at")
    .order("alias", { ascending: true });
  if (error || !data) return { ready: false, schools: [] };
  return { ready: true, schools: data as PilotSchool[] };
}
