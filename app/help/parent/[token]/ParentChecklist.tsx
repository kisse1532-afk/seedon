"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { shareLink } from "@/lib/pilot/client";
import { PARENT_DONE_TEXT } from "@/lib/pilot/parent-link";

export type ParentDoc = {
  key: string;
  name: string;
  when: string | null;
  how: string | null;
  issue?: {
    apps: { name: string; href: string }[];
    office: { name: string; href: string; search: string | null };
    fallback: string;
    caution: string | null;
  };
};

const EVENT = "seedon-parent-check";
const subscribe = (on: () => void) => {
  window.addEventListener(EVENT, on);
  window.addEventListener("storage", on);
  return () => {
    window.removeEventListener(EVENT, on);
    window.removeEventListener("storage", on);
  };
};
const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const linkCls = "text-[13px] font-semibold text-primary-deep underline underline-offset-2";
const appCls = "rounded-xl border border-sage-border bg-white px-3 py-2.5 text-[13.5px] font-bold text-ink hover:border-primary";

/** 부모님 서류 목록. 체크는 이 휴대폰에만 남고, 자녀에게는 부모님이 링크를 직접 보낸다. */
export default function ParentChecklist({
  token,
  docs,
  others,
  programLink,
  appNames,
}: {
  token: string;
  docs: ParentDoc[];
  others: string[];
  programLink: string | null;
  appNames: string[];
}) {
  const key = `seedon_parent_${token}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const done = useMemo(() => new Set((raw ?? "").split(",").filter(Boolean)), [raw]);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const count = docs.filter((d) => done.has(d.key)).length;
  const all = docs.length > 0 && count === docs.length;

  const toggle = (k: string) => {
    const next = new Set(done);
    if (!next.delete(k)) next.add(k);
    try {
      localStorage.setItem(key, [...next].join(","));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    window.dispatchEvent(new Event(EVENT));
  };

  async function tellChild() {
    const r = await shareLink(`${location.origin}/mypage/applications?ready=${token}`, PARENT_DONE_TEXT);
    if (r === "copied") setNote("알리는 말과 링크를 복사했어요. 자녀에게 카톡이나 문자로 붙여 넣어 보내주세요.");
    if (r === "shared") setNote("보냈어요. 도와주셔서 고마워요.");
    if (r === "failed") setNote("복사하지 못했어요. 자녀에게 「서류 준비했어」라고 알려주세요.");
  }

  if (docs.length === 0) {
    return (
      <section className="space-y-2 rounded-card bg-white p-5 shadow-card">
        <h2 className="text-[16px] font-bold text-ink">부모님이 챙길 서류</h2>
        <p className="text-[14px] leading-relaxed text-body">
          이 공고에서 부모님이 떼야 하는 서류는 씨드온에 안 적혀 있어요. 자녀와 같이 공식 공고를 한 번 봐주세요.
        </p>
        {programLink && (
          <a href={programLink} target="_blank" rel="noopener noreferrer" className={linkCls}>
            공식 공고 열기 ↗
          </a>
        )}
        {others.length > 0 && <p className="text-[13px] text-ink-60">다른 사람이 준비해요: {others.join(", ")}</p>}
      </section>
    );
  }

  return (
    <>
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[16px] font-bold text-ink">부모님이 챙길 서류</h2>
          <span className="text-[13px] font-bold text-primary-deep" aria-live="polite">
            {count}/{docs.length}
          </span>
        </div>
        {docs.map((d) => {
          const on = done.has(d.key);
          return (
            <article key={d.key} className={`rounded-card border p-4 ${on ? "border-primary/40 bg-mint" : "border-sage-border bg-white"}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[16px] font-bold text-ink">{d.name}</h3>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(d.key)}
                  className={`shrink-0 rounded-full border-[1.5px] border-primary-deep px-3.5 py-2 text-[13px] font-bold ${on ? "bg-primary-deep text-white" : "bg-white text-primary-deep"}`}
                >
                  {on ? "✓ 준비했어요" : "준비했어요"}
                </button>
              </div>
              {d.when && <p className="mt-1 text-[12.5px] font-semibold text-sos-ink">{d.when}</p>}
              {d.how && <p className="mt-2 text-[13.5px] leading-relaxed text-body">{d.how}</p>}
              {d.issue && (
                <div className="mt-3 space-y-2">
                  <p className="text-[13px] font-bold text-ink-60">쓰던 앱 하나만 고르면 돼요</p>
                  <div className="grid grid-cols-2 gap-2">
                    {[...d.issue.apps, d.issue.office].map((x) => (
                      <a key={x.name} href={x.href} target="_blank" rel="noopener noreferrer" className={appCls}>
                        {x.name} ↗
                      </a>
                    ))}
                  </div>
                  {d.issue.office.search && (
                    <p className="text-[12.5px] text-body">
                      {d.issue.office.name}에서는 「{d.issue.office.search}」를 찾으면 돼요.
                    </p>
                  )}
                  <p className="text-[12.5px] leading-relaxed text-ink-60">
                    {d.issue.fallback} {d.issue.caution}
                  </p>
                </div>
              )}
            </article>
          );
        })}
        {others.length > 0 && <p className="text-[13px] leading-relaxed text-ink-60">나머지는 다른 사람이 준비해요: {others.join(", ")}</p>}
        {failed && (
          <p role="alert" className="text-[12.5px] text-sos-num">
            이 브라우저에서는 체크가 저장되지 않아요. 일반 창에서 다시 열어 주세요.
          </p>
        )}
      </section>

      <section className="rounded-card bg-white p-4 shadow-card">
        <h2 className="text-[15px] font-bold text-ink">휴대폰으로 떼는 세 단계</h2>
        <ol className="mt-3 space-y-2.5">
          {[
            `${appNames.join("·")} 중 쓰던 곳을 열어요`,
            "간편인증으로 본인 확인을 해요. 평소 쓰던 비밀번호나 지문이면 돼요",
            "서류를 받아서 신청하는 곳에 바로 내요",
          ].map((t, i) => (
            <li key={t} className="flex gap-3 text-[13.5px] leading-relaxed text-body">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary-deep">{i + 1}</span>
              <span className="pt-0.5">{t}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-2">
        <button
          type="button"
          onClick={tellChild}
          disabled={!all}
          className="w-full rounded-2xl bg-primary-deep px-4 py-4 text-[16px] font-bold text-white disabled:bg-sage-border disabled:text-body"
        >
          {all ? "서류 준비 완료 — 자녀에게 알리기" : "서류를 다 체크하면 자녀에게 알릴 수 있어요"}
        </button>
        {note && (
          <p role="status" className="text-center text-[13px] font-semibold text-primary-deep">
            {note}
          </p>
        )}
      </section>
    </>
  );
}
