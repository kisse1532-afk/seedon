"use client";

import { useState } from "react";
import { STRENGTHS } from "@/lib/pilot/letter";

const input = "w-full rounded-control border border-sage-border bg-white px-3.5 py-2.5 text-[14px] text-ink";

/** 추천서 초안 뼈대. 학생 이름 칸은 일부러 없다 — 빈칸으로 나오고 선생님이 자기 문서에서 채운다. */
export default function LetterTool({ programTitle }: { programTitle: string }) {
  const [title, setTitle] = useState(programTitle);
  const [picked, setPicked] = useState<string[]>([]);
  const [scene, setScene] = useState("");
  const [text, setText] = useState("");
  const [by, setBy] = useState<"ai" | "template" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function make() {
    setBusy(true);
    setError(null);
    setCopied(false);
    const res = await fetch("/api/pilot/letter", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ strengths: picked, scene, programTitle: title }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "만들지 못했어요. 다시 눌러 주세요.");
    setText(data.text);
    setBy(data.by);
  }

  return (
    <div className="space-y-4">
      <section className="space-y-4 rounded-card border border-sage-border bg-white p-4">
        <div>
          <h2 className="text-[17px] font-extrabold text-ink">추천서 초안 뼈대 만들기</h2>
          <p className="mt-1.5 rounded-xl bg-sos-tile px-3.5 py-2.5 text-[12.5px] leading-relaxed text-sos-ink">
            <b>학생 이름·주민등록번호·연락처는 적지 마세요.</b> 이름 자리는 [학생 이름] 빈칸으로 나와요. 적은 글은 저장하지 않아요.
            AI가 켜져 있을 때는 고른 장점과 장면만 AI 회사(Anthropic)로 가요.
          </p>
        </div>
        <label className="block space-y-1">
          <span className="text-[12.5px] font-bold text-ink-60">신청하는 공고</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input} />
        </label>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-bold text-ink-60">이 학생의 장점 (4개까지)</legend>
          <div className="flex flex-wrap gap-1.5">
            {STRENGTHS.map((s) => {
              const on = picked.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && picked.length >= 4}
                  onClick={() => setPicked(on ? picked.filter((x) => x !== s) : [...picked, s])}
                  className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold disabled:opacity-40 ${on ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body"}`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </fieldset>
        <label className="block space-y-1">
          <span className="text-[12.5px] font-bold text-ink-60">기억에 남는 장면 (안 적어도 돼요)</span>
          <textarea
            value={scene}
            onChange={(e) => setScene(e.target.value)}
            maxLength={300}
            rows={3}
            placeholder="예: 모둠 활동에서 자료 정리를 끝까지 맡아 했습니다."
            className={input}
          />
        </label>
        {error && (
          <p role="alert" className="text-[13px] text-sos-num">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={make}
          disabled={busy || picked.length === 0}
          className="w-full rounded-2xl bg-primary-deep px-4 py-3.5 text-[14.5px] font-bold text-white disabled:opacity-50"
        >
          {busy ? "만드는 중…" : "초안 만들기"}
        </button>
      </section>

      {text && (
        <section className="space-y-3 rounded-card border border-sage-border bg-white p-4">
          <p className="text-[12.5px] text-ink-60">
            {by === "ai" ? "AI가 만든 초안이에요." : "AI 없이 기본 틀로 만든 초안이에요."} 사실과 맞는지 보고 고쳐 주세요.
          </p>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={14} aria-label="추천서 초안" className={`${input} leading-relaxed`} />
          <button
            type="button"
            onClick={() =>
              navigator.clipboard.writeText(text).then(
                () => setCopied(true),
                () => setError("복사하지 못했어요. 글을 길게 눌러 복사해 주세요."),
              )
            }
            className="w-full rounded-2xl border-[1.5px] border-primary-deep bg-white px-4 py-3 text-[14.5px] font-bold text-primary-deep"
          >
            {copied ? "복사했어요" : "복사하기"}
          </button>
        </section>
      )}
    </div>
  );
}
