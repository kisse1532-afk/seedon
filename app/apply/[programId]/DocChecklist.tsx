"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { WHO_LABEL, docsFor } from "@/lib/program-docs";
import EcertSources from "./EcertSources";
import ParentLinkPanel from "./ParentLinkPanel";
import { parseTracker, readTrackerRaw, subscribeTracker, toggleDoc, updateTrackerInBrowser } from "@/lib/tracker-local";

/**
 * 공고 상세의 「필요한 서류」 칸 (2026-12-06, 로드 OK 2026-12-07).
 *
 * 서류마다 누가 준비하나(나·부모님·선생님)와 어디서 떼나를 보여 주고, 「준비했어요」를
 * 누르면 이 폰에만 기억한다(lib/tracker-local.ts). 서류 파일을 올리는 칸은 일부러 없다 —
 * 씨드온은 서류를 받거나 보관하지 않고, 학생·부모님이 기관에 직접 낸다.
 * 이 공고에 근거 있는 서류 목록이 없으면(lib/program-docs.ts) 칸 자체를 그리지 않는다.
 *
 * 부모님이 준비하는 서류가 있고 `parentLinkOn`이면 맨 아래에 「부모님께 부탁하기」가 붙는다
 * (ParentLinkPanel, 2026-12-10 시안 — PARENT_LINK_ENABLED=1일 때만 켜진다).
 */
export default function DocChecklist({
  programId,
  programLink,
  parentLinkOn = false,
  parentPreview,
}: {
  programId: string;
  programLink: string | null;
  parentLinkOn?: boolean;
  /** /demo/parent 시연용 — 링크를 이미 만든 것처럼 그린다 */
  parentPreview?: { url: string; expiresAt: string; doneCount: number };
}) {
  const docs = docsFor(programId);
  const raw = useSyncExternalStore(subscribeTracker, readTrackerRaw, () => null);
  const checked = useMemo(() => parseTracker(raw)[programId]?.docs ?? [], [raw, programId]);
  const [failed, setFailed] = useState(false);

  if (!docs) return null;
  const done = docs.items.filter((i) => checked.includes(i.key)).length;
  const parentNames = docs.items.filter((i) => i.who.includes("parent")).map((i) => i.name);

  const onToggle = (key: string) =>
    setFailed(!updateTrackerInBrowser((t, now) => toggleDoc(t, programId, key, now)));

  return (
    <section aria-labelledby="docs-title" className="space-y-3 rounded-card border border-sage-border bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="docs-title" className="text-[15px] font-bold text-ink">
          필요한 서류
        </h2>
        <span className="text-[12.5px] font-semibold text-primary-deep" aria-live="polite">
          {done}/{docs.items.length} 준비했어요
        </span>
      </div>
      <p className="text-[12.5px] leading-relaxed text-ink-60">
        공고에 적힌 서류만 모았어요. 서류는 씨드온에 올리지 않고 신청하는 곳에 직접 내요.
      </p>

      <ul className="space-y-2.5">
        {docs.items.map((item) => {
          const isDone = checked.includes(item.key);
          return (
            <li
              key={item.key}
              className={`rounded-xl border px-4 py-3 transition ${isDone ? "border-primary/40 bg-mint" : "border-sage-border bg-white"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className={`text-[14.5px] font-bold ${isDone ? "text-ink-60 line-through decoration-primary-deep/50" : "text-ink"}`}>
                    {item.name}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {item.who.map((w) => (
                      <span
                        key={w}
                        className="rounded-full bg-sage-line px-2 py-0.5 text-[11px] font-semibold leading-none text-body"
                      >
                        {WHO_LABEL[w]} 준비
                      </span>
                    ))}
                    {item.when && (
                      <span className="rounded-full bg-sos-tile px-2 py-0.5 text-[11px] font-semibold leading-none text-sos-ink">
                        {item.when}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggle(item.key)}
                  aria-pressed={isDone}
                  className={`shrink-0 rounded-full border-[1.5px] px-3 py-1.5 text-[12.5px] font-bold transition ${
                    isDone
                      ? "border-primary-deep bg-primary-deep text-white"
                      : "border-primary-deep bg-white text-primary-deep hover:bg-mint"
                  }`}
                >
                  {isDone ? "✓ 준비했어요" : "준비했어요"}
                </button>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-body">{item.how}</p>
              {item.cert && <EcertSources kind={item.cert} />}
              {(item.links?.length || (item.formOnProgramPage && programLink)) && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {item.formOnProgramPage && programLink && (
                    <a
                      href={programLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12.5px] font-semibold text-primary-deep underline underline-offset-2"
                    >
                      공고 페이지 열기 ↗
                    </a>
                  )}
                  {item.links?.map((l) => (
                    <a
                      key={l.href}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12.5px] font-semibold text-primary-deep underline underline-offset-2"
                    >
                      {l.label} ↗
                    </a>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {parentLinkOn && parentNames.length > 0 && (
        <ParentLinkPanel programId={programId} parentDocNames={parentNames} preview={parentPreview} />
      )}

      {docs.note && (
        <p className="rounded-xl bg-sage px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-60">{docs.note}</p>
      )}

      <p className="text-[11px] leading-relaxed text-meta">
        체크한 건 이 폰에만 저장돼요. 씨드온 서버로 보내지 않아요.{" "}
        <Link href="/mypage/applications" className="font-semibold text-primary-deep underline underline-offset-2">
          내 신청에서 모아 보기
        </Link>
      </p>
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}
    </section>
  );
}
