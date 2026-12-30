"use client";

import { useState } from "react";
import { Btn, Card, CheckRow, DemoBadge, H1, H2, LinkBox } from "@/app/demo/_components/ui";
import { DOCS, PARENT_MESSAGE, PARENT_STEPS, PROGRAM, koDate, programDates, type DemoDoc, type DocKey } from "@/lib/demo/program";
import { PARENT_KEYS, nextStep, roleName } from "@/lib/demo/state";
import { dispatch, useDemo } from "@/lib/demo/store";
import { APP_GUIDE, ECERT_NO_UPLOAD, ecertView } from "@/lib/ecert-sources";

const PARENT_DOCS = DOCS.filter((d) => d.who === "parent");

export default function ParentView({ linkSession }: { linkSession?: string }) {
  const s = useDemo();
  // 다른 휴대폰에서 연 링크: 이 기기에서만 체크하고, 끝나면 학생에게 되돌려 보낼 링크를 준다
  const solo = !!linkSession && linkSession !== s.session;
  const [soloDocs, setSoloDocs] = useState<DocKey[]>([]);
  const [soloDone, setSoloDone] = useState(false);
  const next = nextStep(s);

  if (!solo && s.parent === "none")
    return (
      <Card>
        <p>부모님 화면</p>
        <H1>아직 요청이 없어요</H1>
        <p className="mt-2">학생이 「부모님께 도움 요청하기」를 누르면 여기에 서류 안내가 나와요.</p>
        <Btn look="cta" href={next.href} className="mt-4 w-full">
          시연: {roleName(next.role)} 화면으로 가기
        </Btn>
      </Card>
    );

  const docs = solo ? soloDocs : s.parentDocs;
  const done = solo ? soloDone : s.parent === "done";
  const all = PARENT_KEYS.every((k) => docs.includes(k));
  const toggle = (key: DocKey) =>
    solo ? setSoloDocs(docs.includes(key) ? docs.filter((k) => k !== key) : [...docs, key]) : dispatch({ type: "toggleParentDoc", key });

  return (
    <>
      <div>
        <DemoBadge />
        <div className="mt-2">
          <H1>자녀의 진로 이용권 신청을 도와주세요</H1>
        </div>
        <p className="mt-1">{PARENT_MESSAGE}</p>
        <p className="mt-1">
          {PROGRAM.title} · <b className="text-primary-deep">{koDate(programDates(s.today).deadline)} 저녁 6시까지</b>
        </p>
      </div>

      <div className="rounded-control border border-primary-deep bg-mint px-4 py-3">
        <p className="font-bold text-ink">원본 서류와 주민등록번호는 씨드온에 저장하지 않아요</p>
        <p>{ECERT_NO_UPLOAD}</p>
      </div>

      <Card>
        <H2>서류 떼는 순서</H2>
        <ol className="mt-3 flex flex-col gap-2">
          {PARENT_STEPS.map((x, i) => (
            <li key={x} className="flex items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mint text-[14px] font-bold text-primary-deep">{i + 1}</span>
              {x}
            </li>
          ))}
        </ol>
        <p className="mt-3">간편인증은 씨드온이 아니라 고른 앱에서 해요.</p>
      </Card>

      {PARENT_DOCS.map((d, i) => (
        <DocCard key={d.key} doc={d} n={i + 1} checked={docs.includes(d.key)} locked={done} onToggle={() => toggle(d.key)} />
      ))}

      {done ? (
        <Card className="bg-mint">
          <H2>고맙습니다. 서류 2개를 준비했어요</H2>
          {solo ? (
            <>
              <p className="mt-1">이 링크를 자녀에게 보내 주세요. 자녀가 열어서 확인하면 신청 화면에 표시돼요.</p>
              <LinkBox path={`/demo/student/apply?parentDone=${linkSession}`} label="자녀에게 보낼 링크 복사" look="cta" />
            </>
          ) : (
            <>
              <p className="mt-1">학생 화면에 바로 표시됐어요.</p>
              <Btn look="cta" href={next.href} className="mt-4 w-full">
                시연: {roleName(next.role)} 화면으로 가기
              </Btn>
            </>
          )}
        </Card>
      ) : (
        <div>
          <Btn look="cta" disabled={!all} onClick={() => (solo ? setSoloDone(true) : dispatch({ type: "parentDone" }))} className="w-full">
            가정 서류 준비 완료
          </Btn>
          <p className="mt-2 text-center">{all ? "누르면 자녀에게 준비됐다고 알릴 수 있어요." : "서류 2개에 모두 표시하면 누를 수 있어요."}</p>
        </div>
      )}
    </>
  );
}

/** 뗄 수 있는 앱은 서류마다 다르다 — 확인된 자료(lib/ecert-sources.ts)에 있는 앱만 버튼이 된다 */
function DocCard({ doc, n, checked, locked, onToggle }: { doc: DemoDoc; n: number; checked: boolean; locked: boolean; onToggle: () => void }) {
  const view = doc.cert ? ecertView(doc.cert) : undefined;
  return (
    <Card>
      <H2>
        {n}. {doc.name}
      </H2>
      <p className="mt-1">{doc.how}</p>
      {doc.extra && <p className="mt-2 rounded-control bg-cream px-4 py-3">{doc.extra}</p>}
      {view && (
        <div data-testid={`apps-${doc.key}`}>
          <p className="mt-4 font-bold text-ink">쓰던 앱을 골라요 (새 창으로 열려요)</p>
          <ul className={`mt-2 grid gap-2 ${view.apps.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
            {view.apps.map((app) => (
              <li key={app}>
                <a
                  href={APP_GUIDE[app].href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-12 items-center justify-center rounded-control border border-primary-deep font-bold text-primary-deep hover:bg-mint"
                >
                  {APP_GUIDE[app].name}에서 떼기
                </a>
              </li>
            ))}
          </ul>
          {view.appNote && <p className="mt-2">{view.appNote}</p>}
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer py-2.5 font-semibold text-primary-deep">앱에서 찾는 길과 다른 방법</summary>
            <ul className="flex list-disc flex-col gap-1.5 pl-5">
              {view.apps.map((app) => APP_GUIDE[app].path && <li key={app}>{APP_GUIDE[app].path}</li>)}
              {view.caution && <li>{view.caution}</li>}
              <li>
                {view.office.howTo}
                {view.office.searchName && ` 찾을 이름은 「${view.office.searchName}」예요.`}
              </li>
              <li>{view.fallback}</li>
            </ul>
            <a
              href={view.office.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 flex min-h-12 items-center justify-center rounded-control border border-primary-deep px-4 font-bold text-primary-deep hover:bg-mint"
            >
              {view.office.linkLabel} (새 창)
            </a>
          </details>
        </div>
      )}
      <div className="mt-3">
        <CheckRow checked={checked} disabled={locked} onChange={onToggle} title={`${doc.short} 준비했어요`} />
      </div>
    </Card>
  );
}
