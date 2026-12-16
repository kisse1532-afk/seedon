import type { Metadata } from "next";
import Link from "next/link";
import DemoBadge from "@/app/_components/DemoBadge";
import Logo from "@/app/_components/Logo";
import { shiftDay } from "@/lib/metrics";
import { HIDDEN, buildReport, showCount } from "@/lib/pilot/report";
import { REPORT_DAYS, loadReport } from "@/lib/pilot/report-data";
import { todayKST } from "@/lib/program-filter";
import PrintButton from "./PrintButton";

/** 교육청·학교에 내는 A4 한 장. 이름·학교·사정은 한 글자도 없고, 5명 미만은 자동으로 가린다(lib/pilot/report.ts). */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "시범 운영 보고서", robots: { index: false, follow: false } };

const ko = (d: string) => `${d.slice(0, 4)}년 ${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`;
const PRINT_CSS = `@page { size: A4 portrait; margin: 12mm; }
@media print { html, body { background: #fff !important; } .sheet * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }`;

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-sage-border px-3.5 py-3">
      <p className="text-[12px] font-bold text-ink-60">{label}</p>
      <p className={`mt-1 font-extrabold tabular-nums text-ink ${value.length > 7 ? "text-[15px] leading-[33px]" : "text-[26px] leading-tight"}`}>{value}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-meta">{note}</p>
    </div>
  );
}

export default async function ReportPage() {
  const today = todayKST();
  const { raw, demo } = await loadReport(today);
  const r = buildReport(raw);
  const top = r.reasons[0]?.value ? r.reasons[0].label : null;
  return (
    <div className="min-h-screen bg-sage py-6 print:min-h-0 print:bg-white print:py-0">
      <style>{PRINT_CSS}</style>

      <div className="mx-auto mb-4 flex max-w-[794px] flex-wrap items-center justify-between gap-3 px-4 print:hidden">
        <p className="text-[12.5px] text-ink-60">
          틀린 정보를 알려주러 왔나요?{" "}
          <Link href="/tip" className="font-semibold text-primary-deep underline underline-offset-2">
            제보하기로 가기
          </Link>
        </p>
        <PrintButton />
      </div>

      <article className="sheet mx-auto flex max-w-[794px] flex-col gap-6 bg-white px-6 py-8 shadow-card sm:min-h-[1123px] sm:px-12 sm:py-11 print:min-h-0 print:max-w-none print:p-0 print:shadow-none">
        <header className="border-b-2 border-ink pb-4">
          <div className="flex items-center justify-between gap-3">
            <Logo height={30} />
            {demo && <DemoBadge>시연용 예시 수치</DemoBadge>}
          </div>
          <h1 className="mt-4 text-[25px] font-extrabold tracking-[-0.02em] text-ink">청소년 지원 정보 시범 운영 보고서</h1>
          <p className="mt-1 text-[13px] text-ink-60">
            {ko(shiftDay(today, -(REPORT_DAYS - 1)))} ~ {ko(today)} ({REPORT_DAYS}일)
          </p>
          {demo && (
            <p className="mt-2.5 rounded-lg bg-sos-tile px-3 py-2 text-[12.5px] font-semibold text-sos-ink">
              이 장의 숫자는 모두 화면을 보여드리려고 넣은 예시예요. 실제 운영 결과가 아니에요.
            </p>
          )}
        </header>

        <section aria-labelledby="s1">
          <h2 id="s1" className="mb-2.5 text-[15.5px] font-extrabold text-ink">
            1. 얼마나 닿았나요
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 print:grid-cols-4">
            <Stat label="지금 안내 중인 공고" value={r.programs} note="쉬운 말로 바꿔 올린 것" />
            <Stat label="알림 열람률" value={r.openRate} note={`보인 알림 ${r.alertShown} 중 ${r.alertOpened}`} />
            <Stat label="신청했어요" value={r.applied} note="학생이 직접 누른 수" />
            <Stat label="붙었어요" value={showCount(r.results[0].value)} note="학생이 직접 누른 수" />
          </div>
        </section>

        <section aria-labelledby="s2">
          <h2 id="s2" className="text-[15.5px] font-extrabold text-ink">
            2. 어디서 멈췄나요 — 신청하지 못한 이유 상위 3
          </h2>
          <p className="mb-3 text-[12px] text-meta">「아직 못 했어요」를 누른 학생이 고른 이유</p>
          <ol className="space-y-3">
            {r.reasons.map((x, i) => (
              <li key={x.label} className="grid grid-cols-[1.25rem_minmax(0,1fr)_5rem] items-center gap-2 text-[13.5px]">
                <b className="text-primary-deep">{i + 1}</b>
                <span>
                  <span className="font-semibold text-ink">{x.label}</span>
                  <span aria-hidden className="mt-1 block h-2.5 rounded-full bg-sage-line">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${Math.round(x.share * 100)}%` }} />
                  </span>
                </span>
                <b className="text-right tabular-nums text-ink">{showCount(x.value)}</b>
              </li>
            ))}
            {r.reasons.length === 0 && <li className="text-[13px] text-ink-60">아직 모인 이유가 없어요.</li>}
          </ol>
        </section>

        <section aria-labelledby="s3">
          <h2 id="s3" className="mb-2.5 text-[15.5px] font-extrabold text-ink">
            3. 신청한 뒤에는 어떻게 됐나요
          </h2>
          <table className="w-full border-collapse text-[13.5px]">
            <thead>
              <tr className="border-y border-sage-border bg-sage text-left text-[12px] text-ink-60">
                <th scope="col" className="px-3 py-2 font-bold">
                  결과
                </th>
                <th scope="col" className="px-3 py-2 text-right font-bold">
                  건수
                </th>
              </tr>
            </thead>
            <tbody>
              {r.results.map((x) => (
                <tr key={x.label} className="border-b border-sage-line">
                  <th scope="row" className="px-3 py-2.5 text-left font-semibold text-ink">
                    {x.label}
                  </th>
                  <td className="px-3 py-2.5 text-right font-bold tabular-nums text-ink">{showCount(x.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="s4" className="rounded-xl bg-mint px-4 py-3.5">
          <h2 id="s4" className="text-[15.5px] font-extrabold text-ink">
            4. 다음에 해볼 일
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-body">
            {top ? `가장 많이 고른 이유는 「${top}」예요. 이 단계의 안내부터 고쳐요.` : "숫자가 더 모이면 어느 단계부터 고칠지 정해요."}
          </p>
        </section>

        <footer className="mt-auto border-t border-sage-border pt-3 text-[11.5px] leading-relaxed text-ink-60">
          <p className="font-bold text-ink">이 숫자를 읽는 법</p>
          <ul className="list-disc pl-4">
            <li>학생 이름·학교·가정 사정은 싣지 않아요. 날짜별 합계만 써요.</li>
            <li>5건 미만은 「{HIDDEN}」로 가려요. 하나만 가리면 빼서 알 수 있을 때는 옆 칸도 같이 가려요.</li>
            <li>신청과 결과는 학생이 스스로 누른 기록이라 실제 접수·합격 수와 다를 수 있어요. 로그인한 학생만 세요.</li>
          </ul>
        </footer>
      </article>
    </div>
  );
}
