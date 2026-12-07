import {
  APP_GUIDE,
  CERT_SOURCES,
  ECERT_APP_CAUTION,
  ECERT_HOW_TO_SEND,
  ECERT_NO_UPLOAD,
  ECERT_PARENT_NOTE,
  GOV24_GUIDE,
  GOV24_HOW_TO,
  gov24SearchHref,
  type CertKind,
} from "@/lib/ecert-sources";
import type { DocWho } from "@/lib/program-docs";

/**
 * 서류 칸 안의 「어디서 뗄 수 있나요?」 (2026-12-07).
 *
 * 기본은 접혀 있고, 펼치면 뗄 수 있다고 확인된 앱(카카오톡·네이버·토스)과 정부24를 보여 준다.
 * 링크는 각 회사·정부의 공식 웹 주소로 넘기기만 한다 — 로그인·간편인증을 씨드온이 붙이지 않는다.
 * 어떤 앱이 되는지와 근거는 lib/ecert-sources.ts. 문구도 전부 거기 두어 시험이 말투·금지어를 본다.
 */
export default function EcertSources({ kind, who }: { kind: CertKind; who: DocWho[] }) {
  const src = CERT_SOURCES[kind];
  if (!src) return null;
  const apps = src.apps.filter((a) => APP_GUIDE[a]);
  const parentOnly = who.length > 0 && who.every((w) => w === "parent");
  const parentNote = parentOnly
    ? ECERT_PARENT_NOTE.only
    : src.parentPhone
      ? ECERT_PARENT_NOTE[src.parentPhone]
      : null;
  const linkCls = "shrink-0 text-[12.5px] font-semibold text-primary-deep underline underline-offset-2";
  const subCls = "text-[11.5px] leading-relaxed text-ink-60";

  return (
    <details className="group mt-2 rounded-xl bg-sage">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[12.5px] font-bold text-primary-deep [&::-webkit-details-marker]:hidden">
        어디서 뗄 수 있나요?
        <span aria-hidden className="text-[11px] transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="space-y-2.5 px-3.5 pb-3">
        {parentNote && (
          <p className="rounded-lg bg-white px-3 py-2 text-[12.5px] font-semibold leading-relaxed text-ink">
            👪 {parentNote}
          </p>
        )}

        <ul className="space-y-1.5">
          {apps.map((app) => {
            const g = APP_GUIDE[app];
            return (
              <li key={app} className="rounded-lg border border-sage-border bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-2">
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-ink">{GOV24_GUIDE.name}</span>
              <a href={gov24SearchHref(src.searchName)} target="_blank" rel="noopener noreferrer" className={linkCls}>
                정부24에서 찾기 ↗<span className="sr-only"> (새 창)</span>
              </a>
            </div>
            <p className={`mt-0.5 ${subCls}`}>찾을 이름: {src.searchName}</p>
            <p className={subCls}>{GOV24_HOW_TO}</p>
            {src.gov24Note && <p className={`mt-0.5 font-semibold ${subCls}`}>{src.gov24Note}</p>}
          </li>
        </ul>

        <p className="text-[12px] leading-relaxed text-body">{src.fallback}</p>
        {apps.length > 0 && (
          <>
            {src.appNote && <p className={subCls}>{src.appNote}</p>}
            <p className={subCls}>⚠️ {ECERT_APP_CAUTION}</p>
          </>
        )}
        <p className={subCls}>
          {apps.length > 0 && `${ECERT_HOW_TO_SEND} `}
          {ECERT_NO_UPLOAD}
        </p>
      </div>
    </details>
  );
}
