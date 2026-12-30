"use client";

import { useState, type ReactNode } from "react";
import { markParentDone } from "./actions";

/**
 * 부모님 화면의 서류 목록과 「다 했어요」 버튼 (2026-12-10 시안).
 * 누르면 그 서류 키만 서버에 남고, 아이 폰이 다음에 체크리스트를 열 때 더한다.
 * token이 null이면 시연 — 서버를 부르지 않고 화면에서만 바뀐다.
 */

type Item = {
  key: string;
  name: string;
  when: string | null;
  how: string;
  sources: ReactNode;
  links: { label: string; href: string }[];
};

export default function ParentDoneList({
  token,
  items,
  initialDone,
}: {
  token: string | null;
  items: Item[];
  initialDone: string[];
}) {
  const [done, setDone] = useState<string[]>(initialDone);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function toggle(key: string) {
    const on = !done.includes(key);
    setFailed(false);
    if (!token) {
      setDone((d) => (on ? [...d, key] : d.filter((k) => k !== key)));
      return;
    }
    setBusy(key);
    try {
      const next = await markParentDone(token, key, on);
      if (next) setDone(next);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  const count = items.filter((i) => done.includes(i.key)).length;

  return (
    <section aria-labelledby="pdocs-title" className="space-y-3 rounded-card border border-sage-border bg-white p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="pdocs-title" className="text-[15px] font-bold text-ink">
          떼 주셔야 하는 서류
        </h2>
        <span className="text-[12.5px] font-semibold text-primary-deep" aria-live="polite">
          {count}/{items.length} 다 했어요
        </span>
      </div>
      <p className="text-[12.5px] leading-relaxed text-ink-60">
        다 떼셨으면 「다 했어요」를 눌러 주세요. 아이 폰의 체크리스트에도 표시돼요.
      </p>

      <ul className="space-y-2.5">
        {items.map((item) => {
          const isDone = done.includes(item.key);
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
                  {item.when && (
                    <span className="inline-block rounded-full bg-sos-tile px-2 py-0.5 text-[11px] font-semibold leading-none text-sos-ink">
                      {item.when}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => toggle(item.key)}
                  disabled={busy === item.key}
                  aria-pressed={isDone}
                  className={`shrink-0 rounded-full border-[1.5px] px-3 py-1.5 text-[12.5px] font-bold transition disabled:opacity-60 ${
                    isDone
                      ? "border-primary-deep bg-primary-deep text-white"
                      : "border-primary-deep bg-white text-primary-deep hover:bg-mint"
                  }`}
                >
                  {isDone ? "✓ 다 했어요" : "다 했어요"}
                </button>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-body">{item.how}</p>
              {item.sources}
              {item.links.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {item.links.map((l) => (
                    <a
                      key={l.href + l.label}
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
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          표시하지 못했어요. 링크가 끝났거나 인터넷이 끊겼을 수 있어요. 다시 눌러 보세요.
        </p>
      )}
    </section>
  );
}
