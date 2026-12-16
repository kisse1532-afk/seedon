import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { hasAdminKey } from "@/lib/supabase-admin";
import { fetchMetricRows, fetchPilotSchools } from "@/lib/queries-metrics";
import {
  SCHOOL_STATUSES,
  SCHOOL_STATUS_LABEL,
  SMALL_COUNT,
  maskCountWithUnit,
  metricFormats,
  perProgramTotals,
  ratioText,
  suspiciousDays,
  weeklyTotals,
  type CountFormat,
} from "@/lib/metrics";
import { addPilotSchool, deletePilotSchool, setPilotSchoolStatus } from "./actions";

/**
 * /admin/metrics — 시범 지표 3종 (조각 6, 이슈 #117). 운영자(로드)만.
 *
 * 숫자는 전부 metric_daily(하루 합계, 사람 칸 없음)에서 온다.
 * 5보다 작은 숫자는 「5 미만」으로, 그런 숫자가 들어간 비율은 안 보여준다.
 * 가린 칸이 하나라도 있는 지표는 합계·주별·공고별을 모두 10 단위로 어림한다
 * (빼기로 가린 칸을 되살리지 못하게 — lib/metrics.ts metricFormats).
 */
export const dynamic = "force-dynamic";

function md(day: string) {
  const [, m, d] = day.split("-");
  return `${Number(m)}/${Number(d)}`;
}

export default async function AdminMetricsPage({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const { msg } = await searchParams;
  const [{ ready, today, rows, programTitles }, { ready: schoolsReady, schools }] = await Promise.all([
    fetchMetricRows(28),
    fetchPilotSchools(),
  ]);

  const weeks = weeklyTotals(rows, today, 4);
  const sum = weeks.reduce(
    (a, w) => ({
      program_view: a.program_view + w.program_view,
      applied: a.applied + w.applied,
      alert_shown: a.alert_shown + w.alert_shown,
      alert_opened: a.alert_opened + w.alert_opened,
      result_passed: a.result_passed + w.result_passed,
    }),
    { program_view: 0, applied: 0, alert_shown: 0, alert_opened: 0, result_passed: 0 },
  );
  const programs = perProgramTotals(rows).slice(0, 20);
  const f = metricFormats(rows, weeks);
  const anyRounded = Object.values(f).some((x) => x.rounded);
  // 합격 기록은 주별 표에 없으므로 표 아래 안내에 섞지 않고 합격 기록 칸에서 따로 알린다
  const flagged = suspiciousDays(rows.filter((r) => r.metric !== "result_passed"));
  const passedFlagged = suspiciousDays(rows.filter((r) => r.metric === "result_passed"));
  const continuing = schools.filter((s) => s.status === "continue").length;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/admin" className="text-sm text-neutral-400 hover:text-neutral-600">
          ← 관리자 대시보드
        </Link>
        <h1 className="mt-1 text-lg font-bold">시범 지표</h1>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          최근 4주({md(weeks[0].start)} ~ {md(today)}) · 로그인한 학생만, 이름 없이 하루 합계만 모아요. {SMALL_COUNT}보다 작은 숫자는
          「5 미만」으로 가려요.
        </p>
      </div>

      {!hasAdminKey && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          서버 키(SUPABASE_SERVICE_ROLE_KEY)가 없어서 숫자를 못 읽어요.
        </p>
      )}
      {hasAdminKey && !ready && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
          아직 숫자 표가 없어요. 로드 OK 뒤 Supabase에 <code>20261209_pilot_metrics.sql</code>을 적용하면 이 화면이
          채워져요.
        </p>
      )}

      {/* ── 지표 3개 ── */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat
          n="①"
          title="알림 열람 비율"
          big={ratioText(sum.alert_opened, sum.alert_shown, f.alert_opened.rounded || f.alert_shown.rounded)}
          sub={`연 알림 ${f.alert_opened.count(sum.alert_opened)} ÷ 생긴 알림 ${f.alert_shown.count(sum.alert_shown)}`}
          note="마감 전에 알림함에 새로 뜬 알림 중 학생이 마감 전에 눌러 본 것(둘 다 같은 기준, 같은 알림은 한 번)"
        />
        <Stat
          n="②"
          title="신청 자기보고 비율"
          big={ratioText(sum.applied, sum.program_view, f.applied.rounded || f.program_view.rounded)}
          sub={`「신청했어요」 ${f.applied.count(sum.applied)} ÷ 공고 열어 봄 ${f.program_view.count(sum.program_view)}`}
          note="공고 상세를 연 횟수(한 폰·한 공고는 하루 한 번) 중 「신청했어요」를 누른 것"
        />
        <Stat
          n="③"
          title="계속 쓰겠다는 학교"
          big={schoolsReady ? `${continuing}곳` : "—"}
          sub={schoolsReady ? `적어 둔 학교 ${schools.length}곳 중` : "표가 아직 없어요"}
          note="로드가 아래 칸에 직접 적어요"
        />
      </section>

      {/* 합격 기록 수 (2026-12-11, 기능 지도 I). 공고·사람 없이 날짜별 합계만 — 어느 공고에 붙었는지는 모은 적이 없다. */}
      <p className="rounded-2xl border border-neutral-200 bg-white p-4 text-xs leading-relaxed text-neutral-600">
        <b className="text-neutral-800">합격 기록</b> 최근 4주 {maskCountWithUnit(sum.result_passed, "건")} — 학생이 「내 신청」에서
        결과를 「붙었어요」로 고른 수예요. 어느 공고인지·누구인지는 남기지 않아요. 「아쉽게 안 됐어요」는 세지 않아요.
        <span className="mt-1 block text-neutral-400">
          누가 눌렀는지 알 수 있는 값을 서버에 두지 않아서, 같은 학생이 두 번 누른 건 학생 폰만 막아요. 폰을 바꾸거나 기록을 지우고
          다시 고르면 또 세어져서 실제보다 큰 숫자일 수 있어요.
        </span>
        {passedFlagged.length > 0 && (
          <span className="mt-1 block text-amber-800">
            부풀리기 의심: {passedFlagged.map(md).join(", ")} — 합격 기록이 하루 상한에 닿았어요.
          </span>
        )}
      </p>

      {/* ── 4주 추이 ── */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold">주별 추이</h2>
        <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
          <table className="w-full min-w-[560px] text-right text-xs">
            <thead className="bg-neutral-50 text-neutral-500">
              <tr>
                <th className="p-2.5 text-left font-medium">주</th>
                <th className="p-2.5 font-medium">생긴 알림</th>
                <th className="p-2.5 font-medium">연 알림</th>
                <th className="p-2.5 font-medium text-emerald-700">①</th>
                <th className="p-2.5 font-medium">공고 열어 봄</th>
                <th className="p-2.5 font-medium">신청했어요</th>
                <th className="p-2.5 font-medium text-emerald-700">②</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 tabular-nums">
              {weeks.map((w) => (
                <tr key={w.start}>
                  <td className="p-2.5 text-left text-neutral-600">
                    {md(w.start)} ~ {md(w.end)}
                  </td>
                  <td className="p-2.5">{f.alert_shown.count(w.alert_shown)}</td>
                  <td className="p-2.5">{f.alert_opened.count(w.alert_opened)}</td>
                  <td className="p-2.5 font-semibold text-emerald-700">
                    {ratioOrDash(w.alert_opened, w.alert_shown, f.alert_opened, f.alert_shown)}
                  </td>
                  <td className="p-2.5">{f.program_view.count(w.program_view)}</td>
                  <td className="p-2.5">{f.applied.count(w.applied)}</td>
                  <td className="p-2.5 font-semibold text-emerald-700">
                    {ratioOrDash(w.applied, w.program_view, f.applied, f.program_view)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-neutral-400">
          「—」는 숫자가 적어서 비율을 가린 칸이에요.
          {anyRounded && " 「약」이 붙은 숫자는 「5 미만」 칸을 빼기로 되살리지 못하게 10 단위로 어림한 거예요."}
        </p>
        {flagged.length > 0 && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
            부풀리기 의심: {flagged.map(md).join(", ")} — 하루 상한에 닿은 숫자가 있어요. 시범 학교 규모로는 나오기 힘든
            숫자라, 이 날은 빼고 보는 게 좋아요.
          </p>
        )}
      </section>

      {/* ── 공고별 ── */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold">공고별 「신청했어요」 (최근 4주, 많은 순 20개)</h2>
        {programs.length === 0 ? (
          <p className="rounded-2xl border border-neutral-200 bg-white p-5 text-center text-xs text-neutral-400">
            아직 숫자가 없어요.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white text-xs">
            {programs.map((p) => (
              <li key={p.program_id} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 truncate text-neutral-700">{programTitles[p.program_id] ?? p.program_id}</span>
                <span className="shrink-0 tabular-nums text-neutral-500">
                  신청 <b className="text-neutral-800">{f.applied.count(p.applied)}</b> · 열어 봄 {f.program_view.count(p.program_view)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* ── ③ 학교 ── */}
      <section id="schools" className="space-y-3">
        <div>
          <h2 className="text-sm font-bold">③ 시범 학교</h2>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-neutral-500">
            학교 이름은 적지 마세요. 「학교 A」 「학교 B」처럼 별칭만 적고, 어느 학교인지는 로드만 따로 알고 있어요.
          </p>
        </div>
        {msg && <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{msg}</p>}

        {schools.length > 0 && (
          <ul className="divide-y divide-neutral-100 rounded-2xl border border-neutral-200 bg-white text-sm">
            {schools.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="font-semibold">{s.alias}</span>
                <div className="flex items-center gap-2">
                  <form action={setPilotSchoolStatus.bind(null, s.id)} className="flex items-center gap-1.5">
                    <select
                      name="status"
                      defaultValue={s.status}
                      aria-label={`${s.alias} 상태`}
                      className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs"
                    >
                      {SCHOOL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {SCHOOL_STATUS_LABEL[st]}
                        </option>
                      ))}
                    </select>
                    <button className="rounded-lg bg-neutral-800 px-2.5 py-1 text-xs text-white">바꾸기</button>
                  </form>
                  <form action={deletePilotSchool.bind(null, s.id)}>
                    <button className="text-xs text-neutral-400 hover:text-red-600">지우기</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form action={addPilotSchool} className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-neutral-300 p-3">
          <input
            name="alias"
            required
            maxLength={12}
            placeholder="학교 A"
            aria-label="학교 별칭"
            className="w-28 rounded-lg border border-neutral-200 px-2.5 py-1.5 text-sm"
          />
          <select name="status" defaultValue="trying" aria-label="상태" className="rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-sm">
            {SCHOOL_STATUSES.map((st) => (
              <option key={st} value={st}>
                {SCHOOL_STATUS_LABEL[st]}
              </option>
            ))}
          </select>
          <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">
            + 학교 더하기
          </button>
        </form>
      </section>

      <section className="space-y-1.5 rounded-2xl bg-neutral-50 p-4 text-[11.5px] leading-relaxed text-neutral-500">
        <p className="font-semibold text-neutral-600">이 숫자는 이렇게 세요</p>
        <p>· 서버에는 「날짜 · 무엇 · 공고 · 몇 번」만 있어요. 학생 계정·기기·접속 주소는 저장하지 않아요.</p>
        <p>· 같은 학생이 여러 번 눌러도 한 번만 세는 건 학생 폰이 해요. 폰을 바꾸거나 두 폰을 쓰면 두 번 셀 수 있어요.</p>
        <p>· 로그인한 학생만 세요(2026.12.07부터). 같은 학생·같은 공고는 하루 한 번만 세고(합격 기록만 빼고), 운영자 계정은 빼요. 학생이 「숫자 보태기」를 끄면 그 폰 숫자는 빠지고, 로컬·미리보기 주소에서 연 화면도 빠져요.</p>
        <p>· 숫자는 씨드온 서버가 로그인을 확인한 뒤에만 올라가요. 한 계정이 1분에 너무 많이 보내면 멈추고, 하루 상한에 닿으면 더 안 올라가요.</p>
        <p>· 학생이 스스로 누른 숫자라 실제 신청 수와 다를 수 있어요.</p>
      </section>
    </div>
  );
}

function ratioOrDash(num: number, den: number, a: CountFormat, b: CountFormat) {
  const t = ratioText(num, den, a.rounded || b.rounded);
  return t.endsWith("%") ? t : "—";
}

function Stat({ n, title, big, sub, note }: { n: string; title: string; big: string; sub: string; note: string }) {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4">
      <p className="text-xs font-semibold text-neutral-500">
        <span className="text-emerald-700">{n}</span> {title}
      </p>
      <p className={`mt-1.5 font-bold tabular-nums text-neutral-900 ${big.endsWith("%") || big.endsWith("곳") ? "text-2xl" : "text-sm"}`}>
        {big}
      </p>
      <p className="mt-1 text-[11.5px] tabular-nums text-neutral-600">{sub}</p>
      <p className="mt-2 text-[11px] leading-relaxed text-neutral-400">{note}</p>
    </div>
  );
}
