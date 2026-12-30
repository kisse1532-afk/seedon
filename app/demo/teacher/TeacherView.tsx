"use client";

import { Btn, Card, CheckRow, Chip, CopyButton, DemoBadge, H1, H2 } from "@/app/demo/_components/ui";
import { DOCS, PROGRAM, STUDENT, TEACHER_MEMO, koDate, programDates } from "@/lib/demo/program";
import { LETTER_MAX, letterProblem, nextStep, roleName, teacherInbox } from "@/lib/demo/state";
import { dispatch, useDemo } from "@/lib/demo/store";

export default function TeacherView() {
  const s = useDemo();
  // 선생님 화면은 이 목록만 읽는다. 학생의 다른 설정(알림 선택 등)은 여기 실리지 않는다.
  const inbox = teacherInbox(s);
  const next = nextStep(s);
  return (
    <>
      <div>
        <p>담임 선생님 화면</p>
        <H1>
          도움 요청 <span data-testid="inbox-count">{inbox.length}</span>건
        </H1>
        <p className="mt-1">학생이 직접 요청한 것만 보여요.</p>
      </div>
      {inbox.length === 0 && (
        <Card>
          <H2>아직 요청이 없어요</H2>
          <p className="mt-1">학생이 「선생님께 도움 요청하기」를 누르면 여기에 한 건이 나타나요. 요청하지 않은 학생은 찾아볼 수 없어요.</p>
          <Btn look="cta" href={next.href} className="mt-4 w-full">
            시연: {roleName(next.role)} 화면으로 가기
          </Btn>
        </Card>
      )}
      {inbox.map((r) => {
        const problem = letterProblem(r.letter);
        // 초안을 아직 안 만들었으면 「초안 만들기」가, 만든 뒤에는 「준비 완료」가 주 버튼이다
        const needDraft = r.letter === "" && !r.done;
        return (
          <div key="request" className="flex flex-col gap-4">
            <Card>
              <div className="flex items-center justify-between gap-2">
                <DemoBadge />
                <Chip on={r.done}>{r.done ? "준비 완료" : "요청 도착"}</Chip>
              </div>
              <p className="mt-3 text-[18px] font-extrabold text-ink">
                {STUDENT.name} (가상 학생) · {STUDENT.grade}
              </p>
              <p>{PROGRAM.title}</p>
              <p className="font-bold text-primary-deep">{koDate(programDates(s.today).deadline)} 저녁 6시까지</p>
              <p className="mt-4 font-bold text-ink">학생이 쓴 3줄 계획서</p>
              <ol className="mt-1 flex flex-col gap-1.5 rounded-control bg-cream px-4 py-3 text-ink">
                {r.plan.map((line, i) => (
                  <li key={i}>
                    {i + 1}. {line}
                  </li>
                ))}
              </ol>
              <p className="mt-3 font-bold text-ink">선생님 메모 (가상)</p>
              <p>{TEACHER_MEMO}</p>
            </Card>

            <Card>
              <H2>1. {DOCS[2].name}</H2>
              {needDraft ? (
                <>
                  <p className="mt-1">계획서와 메모로 초안을 만들어요. 그다음 선생님이 직접 고쳐요.</p>
                  <Btn look="cta" onClick={() => dispatch({ type: "draftLetter" })} className="mt-4 w-full">
                    추천서 초안 만들기
                  </Btn>
                </>
              ) : (
                <>
                  <p className="mt-1">{r.done ? "준비가 끝난 추천서예요. 복사해서 신청하는 곳에 내세요." : "시연용으로 준비한 초안이에요. AI가 방금 쓴 글이 아니에요. 자유롭게 고쳐 보세요."}</p>
                  {r.done ? (
                    <p data-testid="letter-final" className="my-3 whitespace-pre-wrap break-words rounded-control bg-cream px-4 py-3 text-[16px] leading-relaxed text-ink">
                      {r.letter}
                    </p>
                  ) : (
                    <textarea
                      aria-label="추천서"
                      value={r.letter}
                      maxLength={LETTER_MAX}
                      rows={24}
                      onChange={(e) => dispatch({ type: "setLetter", text: e.target.value })}
                      className="mt-3 field-sizing-content min-h-60 w-full rounded-control border border-sage-border bg-white px-4 py-3 text-[16px] leading-relaxed text-ink"
                    />
                  )}
                  <CopyButton text={r.letter} label="추천서 복사" />
                </>
              )}
            </Card>

            <Card>
              <H2>2. {DOCS[3].name}</H2>
              <p className="mt-1">{DOCS[3].how}</p>
              <div className="mt-3">
                <CheckRow checked={r.schoolCheck} disabled={r.done} onChange={(on) => dispatch({ type: "setSchoolCheck", on })} title="확인서를 준비했어요" body="나이스에서 재학증명서를 뽑고, 학교 직인을 받아요." />
              </div>
            </Card>

            {r.done ? (
              <Card className="bg-mint">
                <H2>학교 서류 2개를 준비했어요</H2>
                <p className="mt-1">학생 화면에 바로 표시됐어요.</p>
                <Btn look="cta" href={next.href} className="mt-4 w-full">
                  시연: {roleName(next.role)} 화면으로 가기
                </Btn>
              </Card>
            ) : (
              <div>
                <Btn look={needDraft ? "plain" : "cta"} disabled={problem !== null || !r.schoolCheck} onClick={() => dispatch({ type: "teacherDone" })} className="w-full">
                  학교 서류 준비 완료
                </Btn>
                <p role="status" className="mt-2 text-center">
                  {problem ?? (r.schoolCheck ? "누르면 학생 화면에 바로 표시돼요." : "확인서까지 준비하면 누를 수 있어요.")}
                </p>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
