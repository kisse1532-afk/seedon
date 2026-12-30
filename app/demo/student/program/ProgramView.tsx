"use client";

import { useState } from "react";
import { Btn, Card, CheckRow, DemoBadge, Fold, H1, H2 } from "@/app/demo/_components/ui";
import DemoChat from "@/app/demo/student/program/DemoChat";
import { DAYS_LEFT, PROGRAM, SELF_CHECK, SUMMARY, WHO, koDate, originalNotice, programDates } from "@/lib/demo/program";
import { dispatch, useDemo } from "@/lib/demo/store";

export default function ProgramView() {
  const s = useDemo();
  const [seen, setSeen] = useState<number[]>([]);
  const facts = [
    { label: "얼마나", value: PROGRAM.amount, note: PROGRAM.amountNote },
    { label: "누가", value: PROGRAM.age, note: PROGRAM.ageNote },
    { label: "언제까지", value: `${koDate(programDates(s.today).deadline)} 저녁 6시`, note: `${DAYS_LEFT}일 남았어요` },
  ];
  return (
    <>
      <div>
        <DemoBadge />
        <div className="mt-2">
          <H1>{PROGRAM.title}</H1>
        </div>
        <p className="mt-1">
          {PROGRAM.org} · 다른 이름 「{PROGRAM.nickname}」
        </p>
      </div>

      <Card className="bg-mint">
        <H2>세 줄로 먼저 읽어요</H2>
        <ol className="mt-3 flex flex-col gap-2 text-[16px] text-ink">
          {SUMMARY.map((line, i) => (
            <li key={line} className="flex gap-2">
              <b className="text-primary-deep">{i + 1}</b>
              {line}
            </li>
          ))}
        </ol>
      </Card>

      <dl className="grid gap-3 sm:grid-cols-3">
        {facts.map((f) => (
          <div key={f.label} className="rounded-card border border-sage-border bg-white p-4">
            <dt className="text-[14px] font-bold text-primary-deep">{f.label}</dt>
            <dd className="mt-1 text-[18px] font-extrabold leading-snug text-ink">{f.value}</dd>
            <dd className="mt-1 text-[14px]">{f.note}</dd>
          </div>
        ))}
      </dl>

      <Fold title="신청 전 안내: 누가 신청할 수 있나요?">
        <p>{WHO.intro}</p>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5">
          {WHO.items.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="mt-3 font-semibold text-ink">{WHO.ask}</p>
      </Fold>

      <Card>
        <H2>나도 신청해볼 수 있을까?</H2>
        <p className="mt-1">읽어본 것에 표시해요. 되는지 안 되는지 씨드온이 정하지 않고, 저장도 안 해요.</p>
        <div className="mt-3 flex flex-col gap-2">
          {SELF_CHECK.map((c, i) => (
            <CheckRow key={c.title} checked={seen.includes(i)} onChange={(on) => setSeen(on ? [...seen, i] : seen.filter((x) => x !== i))} title={c.title} body={c.body} />
          ))}
        </div>
        <p className="mt-3 font-semibold text-ink">해당될 것 같으면 신청해보세요. 헷갈리면 선생님께 물어보는 게 제일 정확해요.</p>
      </Card>

      <Fold title="원래 공고문은 이렇게 생겼어요">
        <p>씨드온이 쉬운 말로 바꾸기 전 글이에요. 비교해 보려고 만든 가상 공고문이에요.</p>
        <div className="mt-3 flex flex-col gap-2 rounded-control bg-cream p-4 text-[14px]">
          {originalNotice(s.today).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </Fold>

      <DemoChat />

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-sage-border bg-cream px-4 py-3 sm:mx-0">
        <Btn look="cta" href="/demo/student/apply" onClick={() => dispatch({ type: "startApplication" })} className="w-full">
          {s.applicationStarted ? "신청 이어서 하기" : "신청 시작하기"}
        </Btn>
      </div>
    </>
  );
}
