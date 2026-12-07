import {
  APP_GUIDE,
  CERT_SOURCES,
  ECERT_APP_CAUTION,
  ECERT_HOW_TO_SEND,
  ECERT_NO_UPLOAD,
  ECERT_PARENT_NOTE,
  GOV24_GUIDE,
  gov24SearchHref,
  type CertKind,
} from "@/lib/ecert-sources";
import type { DocWho } from "@/lib/program-docs";

/**
 * 서류 칸 안의 「어디서 뗄 수 있나요?」 (2026-12-07).
 *
 * 기본은 접혀 있고, 펼치면 뗄 수 있다고 확인된 앱(토스·카카오톡·네이버)과 정부24를 보여 준다.
 * 링크는 각 회사·정부의 공식 웹 주소로 넘기기만 한다 — 로그인·간편인증을 씨드온이 붙이지 않는다.
 * 어떤 앱이 되는지와 근거는 lib/ecert-sources.ts.
 */
export default function EcertSources({ kind, who }: { kind: CertKind; who: DocWho[] }) {
  const src = CERT_SOURCES[kind];
  const parentOnly = who.length > 0 && who.every((w) => w === "parent");
  const parentNote = parentOnly
    ? "부모님 것을 내는 서류예요. 부모님 휴대폰에서 떼요."
    : src.parentPhone
      ? ECERT_PARENT_NOTE[src.parentPhone]
      : null;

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
          {src.apps.map((app) => {
            const g = APP_GUIDE[app];
            return (
              <li key={app} className="rounded-lg border border-sage-border bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-bold text-ink">{g.name}</span>
                  <a
                    href={g.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-[12.5px] font-semibold text-primary-deep underline underline-offset-2"
                  >
                    {g.name}에서 떼기 ↗
                  </a>
                </div>
                {g.path && <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-60">앱에서: {g.path}</p>}
              </li>
            );
          })}
          <li className="rounded-lg border border-sage-border bg-white px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-ink">{GOV24_GUIDE.name}</span>
              <a
                href={gov24SearchHref(src.searchName)}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 text-[12.5px] font-semibold text-primary-deep underline underline-offset-2"
              >
                정부24에서 떼기 ↗
              </a>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-60">찾을 이름: {src.searchName}</p>
            <p className="text-[11.5px] leading-relaxed text-ink-60">앱에서: {GOV24_GUIDE.path}</p>
          </li>
        </ul>

        {src.alsoAt && <p className="text-[12px] leading-relaxed text-body">{src.alsoAt}</p>}
        {src.apps.length > 0 && <p className="text-[11.5px] leading-relaxed text-ink-60">⚠️ {ECERT_APP_CAUTION}</p>}
        <p className="text-[11.5px] leading-relaxed text-ink-60">
          {src.apps.length > 0 && `${ECERT_HOW_TO_SEND} `}
          {ECERT_NO_UPLOAD}
        </p>
      </div>
    </details>
  );
}
