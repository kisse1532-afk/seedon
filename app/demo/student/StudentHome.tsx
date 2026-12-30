"use client";

import { Btn, Card, CheckRow, Chip, DemoBadge, H1, H2 } from "@/app/demo/_components/ui";
import { DAYS_LEFT, PROGRAM, STUDENT } from "@/lib/demo/program";
import { dispatch, useDemo } from "@/lib/demo/store";

export default function StudentHome() {
  const s = useDemo();
  const started = s.applicationStarted;
  return (
    <>
      <div>
        <p>
          {STUDENT.name} (가상 학생) · {STUDENT.grade}
        </p>
        <H1>{s.alertOpened ? "보고 있는 안내예요" : "새 안내가 1개 왔어요"}</H1>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-2">
          <DemoBadge />
          <Chip on={!s.alertOpened}>{s.submitted ? "신청 완료" : started ? "신청 준비 중" : s.alertOpened ? "읽었어요" : "새 안내"}</Chip>
        </div>
        <p className="mt-3 text-[18px] font-extrabold leading-snug text-ink">{PROGRAM.title}</p>
        <p>{PROGRAM.org}</p>
        <p className="mt-2">{PROGRAM.oneLine}</p>
        <p className="mt-2 font-bold text-primary-deep">마감까지 {DAYS_LEFT}일</p>
        <Btn look="cta" href={started ? "/demo/student/apply" : "/demo/student/program"} onClick={() => dispatch({ type: "openAlert" })} className="mt-4 w-full">
          {started ? "신청 이어서 보기" : "쉬운 안내 보기"}
        </Btn>
      </Card>

      <Card>
        <H2>휴대폰 잠금화면에는 이렇게만 떠요</H2>
        <div data-testid="lockscreen" className="mt-3 rounded-control bg-seed-950 px-4 py-3 text-white">
          <p className="text-[13px] text-seed-mint">씨드온</p>
          <p className="font-bold">새 기회가 있어요</p>
        </div>
        <p className="mt-2">어떤 지원인지, 내가 무엇을 골랐는지는 안 보여요.</p>
      </Card>

      <Card>
        <H2>맞춤 알림 설정 (안 골라도 돼요)</H2>
        <div className="mt-3">
          <CheckRow
            checked={s.eduBenefit}
            onChange={(on) => dispatch({ type: "setEduBenefit", on })}
            title="교육급여 받고 있어요"
            body="교육급여는 학교 다니는 데 드는 돈을 나라가 도와주는 제도예요. 맞춤 알림을 고르는 데만 쓰는 것에 동의하면 켜 주세요."
          />
        </div>
        <p className="mt-2">선생님, 부모님, 보고서에는 안 보여요. 끄면 바로 지워요.</p>
      </Card>
    </>
  );
}
