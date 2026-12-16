"use client";

import { useState } from "react";
import { Btn, Card, CheckRow, Chip, CopyButton, DemoBadge, H1, H2, LinkBox, TextBtn } from "@/app/demo/_components/ui";
import { DOCS, PARENT_MESSAGE, PLAN_EXAMPLE, PLAN_MAX, PLAN_QUESTIONS, PROGRAM, RESULT_TEXT, koDate, koYearDate, programDates, type Plan } from "@/lib/demo/program";
import { TOTAL_DOCS, planProblem, readyDocs, type DemoState, type Result } from "@/lib/demo/state";
import { dispatch, useDemo } from "@/lib/demo/store";

/** 지금 할 일 하나. 주황 버튼은 이 단계의 것에만 붙는다 */
type Now = "linkCheck" | "form" | "plan" | "teacher" | "parent" | "wait" | "submit" | "done";
function whatNow(s: DemoState, linkCheck: boolean): Now {
  if (linkCheck) return "linkCheck";
  if (s.submitted) return "done";
  if (!s.studentDocs.includes("applyForm")) return "form";
  if (!s.studentDocs.includes("careerPlan")) return "plan";
  if (s.teacher === "none") return "teacher";
  if (s.parent === "none") return "parent";
  return readyDocs(s).length === TOTAL_DOCS ? "submit" : "wait";
}
const OWNER = { student: "내가", teacher: "선생님이", parent: "부모님이" } as const;

export default function ApplyView({ parentDone }: { parentDone?: string }) {
  const s = useDemo();
  if (!s.applicationStarted)
    return (
      <Card>
        <H1>아직 시작한 신청이 없어요</H1>
        <p className="mt-2">쉬운 안내를 먼저 읽고 신청을 시작해요.</p>
        <Btn look="cta" href="/demo/student/program" className="mt-4 w-full">
          쉬운 안내 보기
        </Btn>
      </Card>
    );

  const ready = readyDocs(s);
  const now = whatNow(s, parentDone === s.session && s.parent === "requested");
  const waitFor = s.teacher === "requested" ? { who: "선생님", href: "/demo/teacher" } : { who: "부모님", href: "/demo/parent" };
  // 서류가 다 모이면 맨 위로 올려서 바로 누를 수 있게 한다
  const submitCard = (
      <Card>
        <H2>{now === "submit" ? "서류가 다 모였어요. 신청을 마쳤나요?" : "4. 신청을 마쳤나요?"}</H2>
        <p className="mt-1">서류 6개를 신청하는 곳에 직접 낸 다음 눌러요. 씨드온이 대신 내주는 게 아니라 내 기록을 남기는 버튼이에요.</p>
        <Btn look={now === "submit" ? "cta" : "plain"} disabled={ready.length < TOTAL_DOCS} onClick={() => dispatch({ type: "submit" })} className="mt-4 w-full">
          신청 완료로 표시하기
        </Btn>
        {ready.length < TOTAL_DOCS && <p className="mt-2 text-center">서류가 {TOTAL_DOCS - ready.length}개 남았어요.</p>}
      </Card>
  );
  return (
    <>
      <div>
        <DemoBadge />
        <div className="mt-2">
          <H1>{s.submitted ? "내 신청 기록" : "신청 준비하기"}</H1>
        </div>
        <p className="mt-1">{PROGRAM.title}</p>
      </div>

      {parentDone && parentDone !== s.session && (
        <p className="rounded-control border border-sage-border bg-white px-4 py-3">다른 시연에서 보낸 부모님 링크예요. 이 신청에는 반영하지 않았어요.</p>
      )}
      {now === "linkCheck" && (
        <Card className="bg-mint">
          <H2>부모님이 서류 2개를 준비했다고 알려왔어요</H2>
          <p className="mt-1">부모님께 확인했으면 내 서류 목록에 표시해요.</p>
          <Btn look="cta" onClick={() => dispatch({ type: "parentDone", confirmedByLink: true })} className="mt-4 w-full">
            확인했어요, 표시하기
          </Btn>
        </Card>
      )}

      {s.submitted && <ResultCard s={s} />}
      {now === "submit" && submitCard}

      <Card>
        <div className="flex items-center justify-between">
          <H2>서류 6개</H2>
          <span data-testid="doc-count" className="text-[18px] font-extrabold tabular-nums text-primary-deep">
            {ready.length}/{TOTAL_DOCS}
          </span>
        </div>
        <ul className="mt-2 divide-y divide-sage-line">
          {DOCS.map((d) => {
            const on = ready.includes(d.key);
            const asked = (d.who === "teacher" && s.teacher === "requested") || (d.who === "parent" && s.parent === "requested");
            return (
              <li key={d.key} className="flex items-center justify-between gap-3 py-2.5">
                <span>
                  <span className="text-[13px] font-semibold text-ink-60">{OWNER[d.who]} 준비</span>
                  <span className="block font-bold leading-snug text-ink">{d.short}</span>
                </span>
                <Chip on={on}>{on ? "준비됨" : asked ? "요청함" : "아직"}</Chip>
              </li>
            );
          })}
        </ul>
      </Card>

      {!s.submitted && (
        <>
          {now === "wait" && (
            <Card className="bg-mint">
              <H2>이제 기다리면 돼요</H2>
              <p className="mt-1">{s.teacher === "requested" && s.parent === "requested" ? "선생님과 부모님이" : `${waitFor.who}이`} 서류를 준비하고 있어요. 다 되면 이 화면에 바로 표시돼요.</p>
              <Btn look="cta" href={waitFor.href} className="mt-4 w-full">
                시연: {waitFor.who} 화면으로 가기
              </Btn>
            </Card>
          )}
          <FormCard s={s} now={now} />
          <PlanCard s={s} now={now} />
          <HelpCard s={s} now={now} />
          {now !== "submit" && submitCard}
        </>
      )}
    </>
  );
}

type StepProps = { s: DemoState; now: Now };

const StepHead = ({ title, done }: { title: string; done: boolean }) => (
  <div className="flex items-start justify-between gap-2">
    <H2>{title}</H2>
    <Chip on={done}>{done ? "준비됨" : "내가 해요"}</Chip>
  </div>
);

function FormCard({ s, now }: StepProps) {
  const doc = DOCS[0];
  const [agreed, setAgreed] = useState(false);
  const done = s.studentDocs.includes(doc.key);
  const toggle = () => {
    setAgreed(false);
    dispatch({ type: "toggleStudentDoc", key: doc.key });
  };
  return (
    <Card>
      <StepHead title={`1. ${doc.name}`} done={done} />
      <p className="mt-1">{doc.how}</p>
      {done ? (
        <TextBtn onClick={toggle}>준비 표시 지우기</TextBtn>
      ) : (
        <>
          <p className="mt-3 rounded-control bg-cream px-4 py-3">시연에서는 이름과 연락처를 실제로 적지 않아요. 가상 학생이 신청서를 쓴 것으로 하고 넘어가요.</p>
          <div className="mt-3">
            <CheckRow checked={agreed} onChange={setAgreed} title="개인정보를 어디에 쓰는지 읽었고, 동의해요" body="이 신청을 준비하는 데만 써요. 다른 사람이 대신 누르지 않고 내가 직접 골라요." />
          </div>
          <Btn look={now === "form" ? "cta" : "plain"} disabled={!agreed} onClick={toggle} className="mt-3 w-full">
            신청서 준비 완료
          </Btn>
        </>
      )}
    </Card>
  );
}

function PlanCard({ s, now }: StepProps) {
  const doc = DOCS[1];
  const done = s.studentDocs.includes(doc.key);
  const toggle = () => dispatch({ type: "toggleStudentDoc", key: doc.key });
  const problem = planProblem(s.plan);
  const empty = s.plan.every((l) => !l.trim());
  return (
    <Card>
      <StepHead title={`2. ${doc.name}`} done={done} />
      <p className="mt-1">{doc.how}</p>
      {done ? (
        <>
          <ol className="mt-3 flex flex-col gap-2 rounded-control bg-cream px-4 py-3 text-ink">
            {s.plan.map((line, i) => (
              <li key={i}>
                {i + 1}. {line}
              </li>
            ))}
          </ol>
          {s.teacher === "none" ? <TextBtn onClick={toggle}>다시 고치기</TextBtn> : <p className="mt-2">선생님께 같이 보냈어요.</p>}
        </>
      ) : (
        <>
          <button type="button" onClick={() => dispatch({ type: "setPlan", plan: PLAN_EXAMPLE })} className="mt-3 min-h-11 rounded-full border border-primary-deep px-4 font-bold text-primary-deep hover:bg-mint">
            예시로 채우기
          </button>
          <div className="mt-3 flex flex-col gap-3">
            {PLAN_QUESTIONS.map((q, i) => (
              <label key={q} className="block">
                <span className="font-bold text-ink">{q}</span>
                <textarea
                  value={s.plan[i]}
                  rows={2}
                  maxLength={PLAN_MAX}
                  onChange={(e) => dispatch({ type: "setPlan", plan: s.plan.map((l, n) => (n === i ? e.target.value : l)) as unknown as Plan })}
                  className="mt-1 w-full rounded-control border border-sage-border px-3 py-2 text-[16px] text-ink"
                />
              </label>
            ))}
          </div>
          <Btn look={now === "plan" ? "cta" : "plain"} disabled={problem !== null} onClick={toggle} className="mt-3 w-full">
            계획서 준비 완료
          </Btn>
          {problem && !empty && (
            <p role="status" className="mt-2 font-semibold text-sos-ink">
              {problem}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function HelpCard({ s, now }: StepProps) {
  const planReady = s.studentDocs.includes("careerPlan");
  return (
    <Card>
      <H2>3. 도움 요청하기</H2>
      <p className="mt-1">혼자 다 안 해도 돼요. 누구에게 무엇이 가는지 먼저 보여줄게요.</p>
      <div className="mt-4 rounded-control border border-sage-border p-4">
        <p className="font-bold text-ink">담임 선생님께</p>
        <p>이 신청 한 건과 내가 쓴 3줄 계획서만 가요. 알림 설정은 안 보여요.</p>
        {s.teacher === "none" ? (
          <>
            <Btn look={now === "teacher" ? "cta" : "plain"} disabled={!planReady} onClick={() => dispatch({ type: "askTeacher" })} className="mt-3 w-full">
              선생님께 도움 요청하기
            </Btn>
            {!planReady && <p className="mt-2">계획서를 다 쓰면 보낼 수 있어요.</p>}
          </>
        ) : (
          <p className="mt-2 font-bold text-primary-deep">{s.teacher === "done" ? "선생님이 서류 2개를 준비했어요" : "선생님께 요청을 보냈어요"}</p>
        )}
      </div>
      <div className="mt-3 rounded-control border border-sage-border p-4">
        <p className="font-bold text-ink">부모님께</p>
        <p>「{PARENT_MESSAGE}」라는 말과 서류 떼는 안내가 가요.</p>
        {s.parent === "none" && (
          <Btn look={now === "parent" ? "cta" : "plain"} onClick={() => dispatch({ type: "askParent" })} className="mt-3 w-full">
            부모님께 도움 요청하기
          </Btn>
        )}
        {s.parent === "requested" && (
          <>
            <p className="mt-2 font-bold text-primary-deep">이 링크를 부모님께 보내요</p>
            <LinkBox path={`/demo/parent?s=${s.session}`} label="부모님께 보낼 링크 복사" />
          </>
        )}
        {s.parent === "done" && <p className="mt-2 font-bold text-primary-deep">부모님이 서류 2개를 준비했어요</p>}
      </div>
    </Card>
  );
}

function ResultCard({ s }: { s: DemoState }) {
  const d = programDates(s.today);
  const pick = (result: Result) => dispatch({ type: "setResult", result });
  if (!s.result)
    return (
      <Card className="bg-mint">
        <H2>신청 완료로 표시했어요</H2>
        <p className="mt-1">결과는 {koDate(d.announce)} 오후 2시에 나와요. 시연에서는 발표일이 됐다고 하고 골라봐요.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Btn onClick={() => pick("selected")}>선정됐어요</Btn>
          <Btn onClick={() => pick("missed")}>이번엔 안 됐어요</Btn>
        </div>
      </Card>
    );
  const t = RESULT_TEXT[s.result];
  const won = s.result === "selected";
  return (
    <Card className="bg-mint">
      <p className="text-[14px] font-bold text-primary-deep">시연용 가상 결과</p>
      <h2 data-testid="result" className="mt-1 text-[22px] font-extrabold leading-snug text-ink">
        {t.title}
      </h2>
      <p className="mt-1">{t.body}</p>
      <p className="mt-4 font-bold text-ink">{won ? "지금 챙길 세 가지" : "이렇게 이어가요"}</p>
      <ol className="mt-1 flex list-decimal flex-col gap-1.5 pl-5">
        {t.todo.map((x) => (
          <li key={x}>{x.replace("{useUntil}", koYearDate(d.useUntil))}</li>
        ))}
      </ol>
      <div className="mt-4 flex flex-col gap-2">
        <Btn look="cta" href="/demo/report">
          시연: 보고서에서 숫자 보기
        </Btn>
        {!won && <CopyButton text={s.plan.join("\n")} label="내 3줄 계획서 복사" />}
        <TextBtn onClick={() => pick(won ? "missed" : "selected")}>{won ? "「이번엔 안 됐어요」로 바꿔 보기" : "「선정됐어요」로 바꿔 보기"}</TextBtn>
      </div>
    </Card>
  );
}
