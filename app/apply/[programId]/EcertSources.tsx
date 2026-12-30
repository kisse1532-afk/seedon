import { APP_GUIDE, ECERT_HOW_TO_SEND, ECERT_NO_UPLOAD, ecertParentView, ecertView, type CertKind } from "@/lib/ecert-sources";

/**
 * 서류 칸 안의 「어디서 뗄 수 있나요?」 (2026-12-07).
 *
 * 기본은 접혀 있고, 펼치면 뗄 수 있다고 확인된 앱(카카오톡·네이버·토스)과 정부24를 보여 준다.
 * 링크는 각 회사·정부의 공식 웹 주소로 넘기기만 한다 — 로그인·간편인증을 씨드온이 붙이지 않는다.
 * 어떤 앱이 되는지와 근거는 lib/ecert-sources.ts. 문구도 전부 거기(ecertView) 두어 시험이 말투·금지어와
 * 「부모님 서류에 학생용 주의가 붙지 않는지」를 본다. 부모님이 떼는 서류는 맨 위에 부모님 안내가 붙는다.
 *
 * `forParent`면 부모님 서류 부탁 화면(/parent/…)용 문장(ecertParentView)으로 그리고, 처음부터 펼쳐 둔다.
 */
export default function EcertSources({ kind, forParent = false }: { kind: CertKind; forParent?: boolean }) {
  const v = forParent ? ecertParentView(kind) : ecertView(kind);
  if (!v) return null;
  const { apps, office } = v;
  const linkCls = "shrink-0 text-[12.5px] font-semibold text-primary-deep underline underline-offset-2";
  const subCls = "text-[11.5px] leading-relaxed text-ink-60";

  return (
    <details className="group mt-2 rounded-xl bg-sage" open={forParent || undefined}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px] font-bold text-primary-deep [&::-webkit-details-marker]:hidden">
        {forParent ? "어디서 떼나요?" : "어디서 뗄 수 있나요?"}
        <span aria-hidden className="text-[11px] transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="space-y-2.5 px-3.5 pb-3">
        {v.lead && (
          <div className="rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-ink">
            {v.lead.map((line, i) => (
              <p key={i}>
                {i === 0 && !forParent && "👪 "}
                {line}
              </p>
            ))}
          </div>
        )}

        <ul className="space-y-1.5">
          {apps.map((app) => {
            const g = APP_GUIDE[app];
            return (
              <li key={app} className="rounded-lg border border-sage-border bg-white px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="text-[13px] font-bold text-ink">{g.name}</span>
                  <a href={g.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
                    {g.name} 발급 안내 ↗<span className="sr-only"> (새 창)</span>
                  </a>
                </div>
                {g.path && <p className={`mt-0.5 ${subCls}`}>앱에서: {g.path}</p>}
              </li>
            );
          })}
          <li className="rounded-lg border border-sage-border bg-white px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-[13px] font-bold text-ink">{office.name}</span>
              <a href={office.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
                {office.linkLabel} ↗<span className="sr-only"> (새 창)</span>
              </a>
            </div>
            {office.searchName && <p className={`mt-0.5 ${subCls}`}>찾을 이름: {office.searchName}</p>}
            <p className={subCls}>{office.howTo}</p>
            {office.note && <p className={`mt-0.5 font-semibold ${subCls}`}>{office.note}</p>}
          </li>
        </ul>

        <p className="text-[12px] leading-relaxed text-body">{v.fallback}</p>
        {v.appNote && <p className={subCls}>{v.appNote}</p>}
        {v.caution && <p className={subCls}>⚠️ {v.caution}</p>}
        {v.paper && <p className={subCls}>{v.paper}</p>}
        <p className={subCls}>
          {apps.length > 0 && `${ECERT_HOW_TO_SEND} `}
          {ECERT_NO_UPLOAD}
        </p>
      </div>
    </details>
  );
}
