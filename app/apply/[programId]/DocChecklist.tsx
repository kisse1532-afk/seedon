"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { docsFor } from "@/lib/program-docs";
import EcertSources from "./EcertSources";
import { parseTracker, readTrackerRaw, subscribeTracker, toggleDoc, updateTrackerInBrowser } from "@/lib/tracker-local";

/**
 * 「서류 준비하는 법」 안쪽 (2026-12-06, 로드 OK 2026-12-07 · 2026-12-16 안내문 정리).
 *
 * 서류 이름과 누가 준비하는지는 안내문 첫 화면(「준비할 것」)에 있고, 여기는 펼쳤을 때 나오는
 * 준비 방법과 체크다. 서류마다 상자를 그리지 않고 얇은 줄로만 나눈다.
 * 체크는 이 폰에만 기억한다(lib/tracker-local.ts). 서류 파일을 올리는 칸은 일부러 없다 —
 * 씨드온은 서류를 받거나 보관하지 않고, 학생·부모님이 기관에 직접 낸다.
 */
export default function DocChecklist({ programId, programLink }: { programId: string; programLink: string | null }) {
  const docs = docsFor(programId);
  const raw = useSyncExternalStore(subscribeTracker, readTrackerRaw, () => null);
  const checked = useMemo(() => parseTracker(raw)[programId]?.docs ?? [], [raw, programId]);
  const [failed, setFailed] = useState(false);

  if (!docs) return null;

  const onToggle = (key: string) =>
    setFailed(!updateTrackerInBrowser((t, now) => toggleDoc(t, programId, key, now)));
  const linkCls = "text-[13px] font-semibold text-primary-deep underline underline-offset-2";

  return (
    <>
      <p className="text-[13px] text-ink-60">서류는 씨드온에 올리지 않고 신청하는 곳에 직접 내요.</p>
      <ul className="divide-y divide-sage-line">
        {docs.items.map((item) => (
          <li key={item.key} className="space-y-1.5 py-3 first:pt-0">
            <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-ink">
              <input
                type="checkbox"
                checked={checked.includes(item.key)}
                onChange={() => onToggle(item.key)}
                className="h-5 w-5 shrink-0 accent-primary-deep"
              />
              <span>
                {item.name}
                {item.when && <span className="text-[13px] font-normal text-ink-60"> · {item.when}</span>}
              </span>
            </label>
            <p>{item.how}</p>
            {item.cert && <EcertSources kind={item.cert} />}
            {(item.links?.length || (item.formOnProgramPage && programLink)) && (
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {item.formOnProgramPage && programLink && (
                  <a href={programLink} target="_blank" rel="noopener noreferrer" className={linkCls}>
                    공고 페이지 열기 ↗
                  </a>
                )}
                {item.links?.map((l) => (
                  <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
                    {l.label} ↗
                  </a>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
      {docs.note && <p>{docs.note}</p>}
      <p className="text-[13px] text-meta">
        체크한 건 이 폰에만 저장돼요.{" "}
        <Link href="/mypage/applications" className={linkCls}>
          내 신청에서 모아 보기
        </Link>
      </p>
      {failed && (
        <p className="text-[13px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}
    </>
  );
}
