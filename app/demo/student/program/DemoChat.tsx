"use client";

import { useState, type FormEvent } from "react";
import PhoneLink from "@/app/_components/PhoneLink";
import { Card, H2 } from "@/app/demo/_components/ui";
import { hasCrisisSignal } from "@/lib/crisis";
import { findPii } from "@/lib/demo/guard";
import { CRISIS_ANSWER, NO_ANSWER, QAS, findAnswer } from "@/lib/demo/program";

type Turn = { q: string; a: string; crisis: boolean };

/** 준비된 질문·답을 화면 안에서만 찾는다. 서버나 AI로 보내지 않고 저장도 하지 않는다. */
export default function DemoChat() {
  const [turn, setTurn] = useState<Turn | null>(null);
  const [text, setText] = useState("");

  function ask(q: string) {
    if (hasCrisisSignal(q)) return setTurn({ q, a: CRISIS_ANSWER, crisis: true });
    if (findPii(q)) return setTurn({ q: "(개인정보가 있어 지웠어요)", a: "전화번호나 주민등록번호 같은 개인정보는 안 적어도 돼요. 빼고 다시 물어봐 주세요.", crisis: false });
    setTurn({ q, a: findAnswer(q)?.a ?? NO_ANSWER, crisis: false });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    ask(text.trim());
    setText("");
  }

  return (
    <Card>
      <H2>씨드온 도우미에게 물어봐요</H2>
      <p className="mt-1">이 공고에 대한 질문이에요. 시연에서는 AI 대신 미리 준비한 답을 보여줘요.</p>
      <div aria-live="polite">
        {turn && (
          <div className="mt-4 flex flex-col gap-2">
            <p className="max-w-[85%] self-end rounded-control bg-seed-950 px-4 py-2.5 text-white">{turn.q}</p>
            <div data-testid="answer" className="max-w-[92%] self-start rounded-control bg-mint px-4 py-3 text-ink">
              <p>{turn.a}</p>
              {turn.crisis && (
                <PhoneLink
                  number="1388"
                  wrapperClassName="relative mt-3 block"
                  className="flex min-h-12 items-center justify-center rounded-control border border-sos-line bg-sos-tile px-4 text-[17px] font-bold text-sos-ink"
                >
                  청소년전화 1388에 전화하기
                </PhoneLink>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {QAS.map((x) => (
          <button key={x.q} type="button" onClick={() => ask(x.q)} className="min-h-11 rounded-full border border-sage-border bg-cream px-4 text-left font-semibold text-ink hover:border-primary-deep">
            {x.q}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          aria-label="질문 적기"
          placeholder="궁금한 것을 적어요"
          className="min-h-12 min-w-0 flex-1 rounded-control border border-sage-border px-3 text-[16px] text-ink"
        />
        <button type="submit" className="min-h-12 shrink-0 rounded-control border border-primary-deep px-4 font-bold text-primary-deep hover:bg-mint">
          물어보기
        </button>
      </form>
    </Card>
  );
}
