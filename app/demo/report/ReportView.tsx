"use client";

import Logo from "@/app/_components/Logo";
import { Btn, Card, DemoBadge, H1, H2 } from "@/app/demo/_components/ui";
import { koYearDate } from "@/lib/demo/program";
import { MIN_CELL, STOP_REASONS, demoDelta, maskGroup, reportNumbers } from "@/lib/demo/state";
import { useDemo } from "@/lib/demo/store";

const show = (n: number | null) => (n === null ? "비공개" : `${n}건`);

export default function ReportView() {
  const s = useDemo();
  const d = demoDelta(s);
  const r = reportNumbers(s);
  const live = [
    { label: "안내를 열었어요", n: d.opened },
    { label: "신청을 시작했어요", n: d.started },
    { label: "도움을 요청했어요", n: d.asked },
    { label: "서류 6개가 모였어요", n: d.ready },
    { label: "신청을 마쳤어요", n: d.submitted },
    { label: s.result === "selected" ? "선정됐어요" : s.result === "missed" ? "이번엔 안 됐어요" : "결과를 기록했어요", n: d.selected + d.missed },
  ];
  const steps = [
    { key: "shown", label: "안내 보냄", value: r.shown },
    { key: "opened", label: "열어 봄", value: r.opened },
    { key: "started", label: "신청 시작", value: r.started },
    { key: "asked", label: "도움 요청", value: r.asked },
    { key: "ready", label: "서류 모임", value: r.ready },
    { key: "submitted", label: "신청 완료", value: r.submitted },
  ];
  const results = [
    { key: "selected", label: "선정", value: r.selected },
    { key: "missed", label: "선정 안 됨", value: r.missed },
    { key: "waiting", label: "기다림", value: r.waiting },
  ];
  const stepCells = maskGroup(steps.map((x) => x.value));
  const resultCells = maskGroup(results.map((x) => x.value));
  const reasonCells = maskGroup(STOP_REASONS.map((x) => x.value));

  return (
    <>
      {/* 브라우저는 인쇄할 때 배경색을 뺀다. 막대 색은 남기고, 화면 바탕색과 카드 그림자는 종이에 안 찍히게 한다 */}
      <style>{"@media print { @page { size: A4 portrait; margin: 12mm; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } html, body { background: #fff !important; } article { box-shadow: none !important; } }"}</style>
      <div className="print:hidden">
        <Card>
          <H2>방금 이 시연에서</H2>
          <p className="mt-1">지금까지 누른 것이 아래 보고서에 바로 더해져요. 실제 보고서와 인쇄본에는 이 칸이 없어요.</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {live.map((x) => (
              <li key={x.label} className={`flex items-center justify-between rounded-control px-4 py-2.5 font-semibold ${x.n ? "bg-mint text-ink" : "bg-cream text-ink-60"}`}>
                {x.label}
                <b className="tabular-nums">{x.n ? "+1" : "0"}</b>
              </li>
            ))}
          </ul>
          <Btn look="cta" onClick={() => window.print()} className="mt-4 w-full">
            보고서 인쇄하기 (A4)
          </Btn>
        </Card>
      </div>

      <article className="flex flex-col gap-5 rounded-card border border-sage-border bg-white p-5 sm:p-8 print:gap-4 print:rounded-none print:border-0 print:px-4 print:py-2">
        <header className="border-b border-sage-border pb-4">
          <div className="flex items-center justify-between gap-3">
            <Logo tone="cream" height={28} />
            <DemoBadge />
          </div>
          <div className="mt-4">
            <H1>우리 학교 지원 안내 보고서</H1>
          </div>
          <p className="mt-1">가상 학교 누적 · {koYearDate(s.today)} 기준 · 모두 시연용 가상 숫자예요</p>
        </header>

        <section>
          <H2>1. 어디까지 닿았나요</H2>
          <ul className="mt-3 flex flex-col gap-2.5">
            {steps.map((x, i) => (
              <li key={x.key} className="grid grid-cols-[5rem_minmax(0,1fr)_minmax(3.5rem,auto)] items-center gap-3">
                <span className="font-semibold text-ink">{x.label}</span>
                <span aria-hidden className="block h-3 rounded-full bg-sage-line">
                  <span className="block h-full rounded-full bg-primary-deep" style={{ width: `${((stepCells[i] ?? 0) / r.shown) * 100}%` }} />
                </span>
                <b data-testid={`n-${x.key}`} className="text-right tabular-nums text-ink">
                  {show(stepCells[i])}
                </b>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <H2>2. 신청한 뒤 결과</H2>
          <dl className="mt-3 grid grid-cols-3 gap-2">
            {results.map((x, i) => (
              <div key={x.key} className="rounded-control bg-cream px-3 py-3">
                <dt className="text-[14px] font-semibold">{x.label}</dt>
                <dd data-testid={`n-${x.key}`} className="text-[20px] font-extrabold tabular-nums text-ink">
                  {show(resultCells[i])}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <H2>3. 신청을 멈춘 이유</H2>
          <ul className="mt-2 divide-y divide-sage-line">
            {STOP_REASONS.map((x, i) => (
              <li key={x.label} className="flex justify-between gap-3 py-2">
                {x.label}
                <b className="shrink-0 tabular-nums text-ink">{show(reasonCells[i])}</b>
              </li>
            ))}
          </ul>
          <p className="mt-2 rounded-control bg-mint px-4 py-3 font-semibold text-ink">가장 많이 멈춘 곳은 서류 준비예요. 다음 안내에서는 서류 떼는 방법부터 알려줘요.</p>
        </section>

        <footer className="border-t border-sage-border pt-3 text-[13px] leading-relaxed text-ink-60">
          <p>학생 이름, 학교 이름, 집안 사정은 싣지 않아요. {MIN_CELL}건 미만은 가리고, 빼서 알아낼 수 있으면 옆 칸도 같이 가려요.</p>
          <p>신청과 결과는 학생이 직접 누른 기록이라 실제 접수나 선정 수와 다를 수 있어요.</p>
        </footer>
      </article>
    </>
  );
}
