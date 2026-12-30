"use client";

import { useState } from "react";
import Link from "next/link";
import DemoBadge from "@/app/_components/DemoBadge";
import PhoneLink from "@/app/_components/PhoneLink";
import { ASK_HINTS, ASK_MAX_CHARS } from "@/lib/pilot/ask-hints";

type Card = { id: string; title: string; org: string };
type Msg = { q: string; text?: string; crisis?: boolean; demo?: boolean; by?: "ai" | "rules"; cards?: Card[]; error?: string };

/** AI 도우미. 씨드온에 등록된 공고에서만 답한다(app/api/pilot/ask). 대화는 이 화면에만 있고 저장하지 않는다. */
export default function AskChat({ programId }: { programId?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setBusy(true);
    setMsgs((m) => [...m, { q: question }]);
    let answer: Partial<Msg>;
    try {
      const res = await fetch("/api/pilot/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q: question, programId }),
      });
      const data = await res.json();
      answer = res.ok ? data : { error: data.error ?? "답을 못 가져왔어요. 다시 눌러 주세요." };
    } catch {
      answer = { error: "인터넷 연결을 확인하고 다시 눌러 주세요." };
    }
    setMsgs((m) => m.map((x, i) => (i === m.length - 1 ? { ...x, ...answer } : x)));
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <div className="space-y-3" aria-live="polite">
        {msgs.length === 0 && (
          <p className="max-w-[88%] rounded-2xl rounded-tl-md bg-mint px-4 py-3 text-[13.5px] leading-relaxed text-ink">
            궁금한 걸 편하게 물어봐요. 씨드온에 올라온 공고에서만 찾아서 답하고, 없는 건 없다고 말해요.
          </p>
        )}
        {msgs.map((m, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-md bg-primary-deep px-4 py-2.5 text-[13.5px] text-white">{m.q}</p>
            {m.crisis && (
              <PhoneLink
                number="1388"
                wrapperClassName="relative block"
                className="block rounded-2xl border border-sos-line bg-sos-tile px-4 py-3 text-[14px] font-bold text-sos-ink"
              >
                ☎ 청소년전화 1388 — 24시간, 무료
              </PhoneLink>
            )}
            {(m.text || m.error) && (
              <div className="max-w-[92%] space-y-2 rounded-2xl rounded-tl-md bg-mint px-4 py-3">
                <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-ink" role={m.error ? "alert" : undefined}>
                  {m.text ?? m.error}
                </p>
                {m.cards?.map((c) => (
                  <Link key={c.id} href={`/apply/${c.id}`} className="block rounded-xl bg-white px-3.5 py-2.5 hover:ring-1 hover:ring-primary">
                    <b className="block text-[13.5px] text-ink">{c.title}</b>
                    <span className="text-[12px] text-meta">{c.org} · 눌러서 자세히 보기 →</span>
                  </Link>
                ))}
                {m.demo && <DemoBadge>시연용 예시 공고예요</DemoBadge>}
              </div>
            )}
            {!m.text && !m.error && <p className="text-[12.5px] text-meta">공고를 찾아보고 있어요…</p>}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {ASK_HINTS.map((h) => (
          <button
            key={h}
            type="button"
            disabled={busy}
            onClick={() => ask(h)}
            className="rounded-full border border-sage-border bg-white px-3 py-1.5 text-[12.5px] font-semibold text-body hover:border-primary/50 disabled:opacity-60"
          >
            {h}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
        className="flex gap-2"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={ASK_MAX_CHARS}
          aria-label="공고에 대해 묻기"
          placeholder="예: 추천서가 필요한 공고 있어요?"
          className="min-w-0 flex-1 rounded-2xl border border-sage-border bg-white px-4 py-3 text-[14px] focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button type="submit" disabled={busy || !q.trim()} className="shrink-0 rounded-2xl bg-primary-deep px-5 text-[14px] font-bold text-white disabled:opacity-50">
          묻기
        </button>
      </form>
      <p className="text-[11.5px] leading-relaxed text-meta">
        이름·전화번호·학교는 적지 마세요. 질문은 저장하지 않아요. AI가 켜져 있을 때는 질문 글만 AI 회사(Anthropic)로 가요.
      </p>
    </div>
  );
}
