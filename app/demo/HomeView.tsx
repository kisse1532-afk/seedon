"use client";

import { Btn, Card, DemoBadge, H1, H2 } from "@/app/demo/_components/ui";
import { PROGRAM } from "@/lib/demo/program";
import { setMaster, useMaster } from "@/lib/demo/store";

const STORY = [
  { who: "학생", what: "새 안내를 쉬운 말로 읽고, 신청을 시작해요." },
  { who: "선생님", what: "학생이 요청한 것만 보고 추천서를 준비해요." },
  { who: "부모님", what: "가입 없이 링크로 열어 서류 2개를 떼요." },
  { who: "보고서", what: "이름 없이 숫자만 모여, 어디서 막혔는지 보여요." },
];

export default function HomeView() {
  const master = useMaster();
  return (
    <>
      <div className="pt-2">
        <H1>신청 한 건을 학생, 선생님, 부모님이 함께 끝내요</H1>
        <p className="mt-2 text-[16px]">로그인 없이 세 사람의 화면을 차례로 볼 수 있어요. 3분이면 끝나요.</p>
      </div>
      <Btn look="cta" href="/demo/student" className="w-full">
        학생으로 시연 시작
      </Btn>
      <Card>
        <H2>이렇게 이어져요</H2>
        <ol className="mt-3 flex flex-col gap-3">
          {STORY.map((x, i) => (
            <li key={x.who} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mint text-[14px] font-bold text-primary-deep">{i + 1}</span>
              <span>
                <b className="mr-1 text-ink">{x.who}</b> {x.what}
              </span>
            </li>
          ))}
        </ol>
      </Card>
      <Card>
        <DemoBadge />
        <p className="mt-2 text-[17px] font-bold text-ink">{PROGRAM.title}</p>
        <p>{PROGRAM.org}</p>
        <p className="mt-1">{PROGRAM.oneLine}</p>
      </Card>
      <div className="flex flex-col gap-2 rounded-card border border-sage-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p>
          <b className="text-ink">발표하는 분이세요?</b> 원하는 장면으로 바로 갈 수 있어요.
        </p>
        <Btn onClick={() => setMaster(!master)} className="shrink-0">
          {master ? "마스터 시연 모드 끄기" : "마스터 시연 모드 켜기"}
        </Btn>
      </div>
    </>
  );
}
