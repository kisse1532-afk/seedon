import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import ApplySteps from "@/app/apply/[programId]/ApplySteps";
import { DEMO_NOTICES, STEPS, dateKo, findNotice, type DemoNotice } from "./data";

/**
 * 선생님용 시연 화면. 로드가 선생님께 링크로 보여 준다.
 *
 * ① 공문 고르기 → ② 쉬운 안내 → ③ 학생 알림함 → ④ 신청 안내
 *
 * 로그인·DB·AI 호출이 없다. 예시는 ./data.ts에 고정돼 있고, 알림은 실제로
 * 보내지 않는 그림이다. 화면 사이 이동은 주소(?n=…&step=…)로 해서 링크 하나로
 * 어느 단계든 바로 열 수 있다. 검색에는 안 잡히게 막는다.
 *
 * 화면 모양은 열린 PR #104(공문 → 쉬운 안내, NoticeFacts)와 #107(알림함, Inbox)의
 * 것을 따랐다. 그 PR들이 쓰는 lib/alerts 파일은 아직 main에 없어서 가져오지 않고,
 * 알림 제목처럼 꼭 같아야 하는 말만 똑같이 썼다.
 */

export const metadata: Metadata = {
  title: "선생님용 시연",
  description: "공문 한 장이 학생 폰의 쉬운 안내와 마감 알림이 되기까지 — 시연용 예시예요.",
  robots: { index: false, follow: false },
};

type Search = Promise<{ n?: string; step?: string }>;

const href = (n: string, step: number) => `/demo/teacher?n=${n}&step=${step}`;

export default async function DemoTeacherPage({ searchParams }: { searchParams: Search }) {
  const { n, step: rawStep } = await searchParams;
  const parsed = Number(rawStep);
  const step = parsed >= 1 && parsed <= 4 ? Math.floor(parsed) : 1;
  const notice = findNotice(n);

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pt-6 pb-10">
      <StepBar current={step} notice={notice} />

      {step === 1 && <PickNotice selected={notice} />}
      {step === 2 && <EasyGuide notice={notice} />}
      {step === 3 && <StudentInbox notice={notice} />}
      {step === 4 && <ApplyGuide notice={notice} />}

      <Pager step={step} notice={notice} />
      {step === 1 ? DEMO_NOTICES.map((item) => <Source key={item.id} notice={item} />) : <Source notice={notice} />}
    </div>
  );
}

/* ── 위: 지금 몇 번째 화면인지 ───────────────────────────── */

function StepBar({ current, notice }: { current: number; notice: DemoNotice }) {
  return (
    <nav aria-label="시연 단계" className="pt-1">
      <ol className="grid grid-cols-4 gap-1.5">
        {STEPS.map((s) => {
          const on = s.n === current;
          const done = s.n < current;
          return (
            <li key={s.n}>
              <Link
                href={href(notice.id, s.n)}
                aria-current={on ? "step" : undefined}
                className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center transition ${
                  on ? "bg-mint" : "hover:bg-mint/60"
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-extrabold ${
                    on || done ? "bg-primary-deep text-white" : "border border-sage-border bg-white text-ink-60"
                  }`}
                >
                  {s.n}
                </span>
                <span className={`text-[11px] leading-tight ${on ? "font-bold text-ink" : "text-ink-60"}`}>{s.label}</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** 이 화면을 누가 보는지 — 선생님인지, 학생 폰인지 */
function Who({ children }: { children: ReactNode }) {
  return <p className="text-xs font-bold tracking-wide text-primary-deep">{children}</p>;
}

/* ── ① 공문 고르기 ─────────────────────────────────────── */

function PickNotice({ selected }: { selected: DemoNotice }) {
  return (
    <section className="space-y-4">
      <p className="rounded-card border border-cta/50 bg-sos-tile px-4 py-3 text-[13px] leading-relaxed text-sos-ink">
        <b>시연용 예시예요.</b> 실제 공식 공고를 예시로 썼고, 이미 마감된 공고도 있어요. 로그인 없이 볼 수 있고, 학생에게
        알림이 실제로 가지 않아요.
      </p>

      <div className="space-y-1.5">
        <Who>선생님 화면</Who>
        <h1 className="text-xl font-extrabold leading-snug tracking-tight text-ink">
          학교로 온 공문 한 장을 골라 보세요
        </h1>
        <p className="text-sm leading-relaxed text-body">
          씨드온이 이 공문을 학생이 바로 알아듣는 안내로 바꾸고, 조건이 맞는 학생에게만 알려줘요.
        </p>
      </div>

      <ul className="space-y-3">
        {DEMO_NOTICES.map((item) => {
          const on = item.id === selected.id;
          return (
            <li key={item.id}>
              <Link
                href={href(item.id, 2)}
                className={`block rounded-card border bg-white p-4 transition hover:border-primary/50 ${
                  on ? "border-primary/50 ring-1 ring-primary/30" : "border-sage-border"
                }`}
              >
                <p className="text-xs text-meta">
                  {item.org} · {dateKo(item.postedAt)} 게시
                </p>
                <p className="mt-1 text-[15px] font-bold leading-snug text-ink">{item.sourceTitle}</p>
                <div className="mt-2.5 space-y-1 rounded-xl bg-sage px-3 py-2.5 font-mono text-[11.5px] leading-relaxed text-body">
                  {item.excerpt.slice(0, 2).map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
                {item.ageNote && <p className="mt-2 text-[11.5px] leading-relaxed text-ink-60">※ {item.ageNote}</p>}
                <p className="mt-3 text-right text-sm font-bold text-primary-deep">이 공문으로 해보기 →</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ── ② 쉬운 안내 ───────────────────────────────────────── */

function EasyGuide({ notice }: { notice: DemoNotice }) {
  return (
    <section className="space-y-4">
      <div className="space-y-1.5">
        <Who>선생님 화면 · 쉬운 안내로 바뀐 모습</Who>
        <h1 className="text-xl font-extrabold leading-snug tracking-tight text-ink">공문이 이렇게 한 장으로 바뀌어요</h1>
        <p className="text-sm leading-relaxed text-body">
          무엇을 해주는지, 누가, 언제까지, 어떻게 — 학생이 사전 없이 읽고 자기가 해당되는지 알 수 있게 써요.
        </p>
      </div>

      <details className="rounded-card border border-sage-border bg-sage px-4 py-3">
        <summary className="cursor-pointer text-sm font-bold text-ink-60">원래 공문은 이렇게 생겼어요</summary>
        <div className="mt-2.5 space-y-1 font-mono text-[11.5px] leading-relaxed text-body">
          {notice.excerpt.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </details>

      <article className="space-y-4 rounded-card border border-sage-border bg-white p-5">
        <div>
          <p className="text-xs font-semibold text-ink-60">
            {notice.categoryLabel} · {notice.org}
          </p>
          <h2 className="mt-1 text-lg font-extrabold leading-snug text-ink">{notice.title}</h2>
        </div>

        <Fact label="무엇을 해주나요">{notice.what}</Fact>
        <Fact label="언제까지">{notice.until}</Fact>
        <Fact label="어떻게 신청하나요">{notice.how}</Fact>

        {/* 대상 조건은 "신청 전 안내"에서만 펼쳐 보인다(절대규칙 1) — PR #104 NoticeFacts와 같은 방식 */}
        <details className="rounded-xl bg-mint px-3.5 py-3">
          <summary className="cursor-pointer text-sm font-bold text-ink">신청 전 안내 — 누가 신청할 수 있나요?</summary>
          <p className="mt-2 text-sm leading-relaxed text-body">{notice.who}</p>
        </details>
        {notice.ageNote && <AgeNote text={notice.ageNote} />}
      </article>

      <p className="text-xs leading-relaxed text-meta">
        실제로는 안내 초안을 사람이 한 번 더 읽고 확인한 뒤에 올려요. 이 시연에서는 미리 확인해 둔 안내를 보여드려요.
      </p>
    </section>
  );
}

/** 씨드온은 14살 이상만 안내한다(절대규칙 4) — 공고 나이가 더 어릴 때 접지 않고 보여준다 */
function AgeNote({ text }: { text: string }) {
  return <p className="rounded-xl border border-sage-border bg-sage px-3.5 py-2.5 text-xs leading-relaxed text-body">{text}</p>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-bold text-primary-deep">{label}</p>
      <p className="mt-1 text-[14.5px] leading-relaxed text-body">{children}</p>
    </div>
  );
}

/* ── ③ 학생 알림함 ─────────────────────────────────────── */

function StudentInbox({ notice }: { notice: DemoNotice }) {
  const [first, second] = notice.alerts;
  return (
    <section className="space-y-4">
      <div className="space-y-1.5">
        <Who>학생 폰 화면</Who>
        <h1 className="text-xl font-extrabold leading-snug tracking-tight text-ink">조건이 맞는 학생에게만 알림이 가요</h1>
        <p className="text-sm leading-relaxed text-body">
          알림은 두 번이에요. 안내가 올라올 때 한 번, 마감 3일 전에 한 번 더. 잊어버려서 놓치는 일이 없게요.
        </p>
      </div>

      <div className="rounded-card border border-sage-border bg-white p-4">
        <p className="text-xs font-bold text-ink">{notice.student.label}</p>
        <p className="mt-1.5 flex flex-wrap gap-1.5">
          {notice.student.matched.map((m) => (
            <span key={m} className="rounded-full bg-mint px-2.5 py-1 text-[11.5px] font-semibold text-primary-deep">
              {m}
            </span>
          ))}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-60">
          나이·학년·사는 곳·관심 분야로만 맞춰요. 씨드온은 집안 형편을 묻지 않아요.
        </p>
      </div>

      {/* 폰 모양 틀 — 알림함 모양은 PR #107 Inbox를 따랐다 */}
      <div className="mx-auto max-w-[340px] rounded-[2rem] border-[6px] border-seed-950 bg-sage p-3 shadow-sm">
        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-seed-950/30" aria-hidden />
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="text-[15px] font-extrabold text-ink">
            알림함 <span className="ml-1 text-xs font-bold text-primary-deep">안 읽음 1개</span>
          </p>
        </div>

        <div className="space-y-2">
          <Link
            href={href(notice.id, 4)}
            className="block rounded-card border border-primary/40 bg-mint p-3.5 transition hover:border-primary"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-primary-deep">
                {second.title} <span className="ml-1 text-[10px]">● 안 읽음</span>
              </p>
              <span className="shrink-0 text-xs font-bold text-sos-num">D-3</span>
            </div>
            <p className="mt-1 text-[14.5px] font-bold leading-snug text-ink">{notice.title}</p>
            <p className="mt-1 text-[11px] text-meta">{second.when}</p>
          </Link>

          <div className="rounded-card border border-sage-border bg-white p-3.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-bold text-primary-deep">{first.title}</p>
              <span className="shrink-0 text-xs text-meta">읽음</span>
            </div>
            <p className="mt-1 text-[14.5px] font-bold leading-snug text-ink">{notice.title}</p>
            <p className="mt-1 text-[11px] text-meta">{first.when}</p>
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] text-ink-60">위 알림을 눌러 보세요</p>
      </div>

      <p className="text-xs leading-relaxed text-meta">
        잠금화면에는 &lsquo;새 기회가 있어요&rsquo;처럼 옆 사람이 봐도 괜찮은 말만 떠요. 시연이라 실제 알림은 보내지
        않아요.
      </p>
    </section>
  );
}

/* ── ④ 신청 안내 ───────────────────────────────────────── */

function ApplyGuide({ notice }: { notice: DemoNotice }) {
  return (
    <section className="space-y-4">
      <div className="space-y-1.5">
        <Who>학생 폰 화면 · 알림을 누르면</Who>
        <h1 className="text-xl font-extrabold leading-snug tracking-tight text-ink">{notice.title}</h1>
        <p className="text-sm font-bold text-sos-num">마감 {notice.until}</p>
      </div>

      <div className="rounded-card border border-sage-border bg-white p-5">
        <h2 className="mb-2 text-sm font-bold text-ink">신청 전에 확인할 것</h2>
        <ul className="space-y-1.5">
          {notice.prepare.map((p) => (
            <li key={p} className="flex gap-2 text-[13.5px] leading-relaxed text-body">
              <span aria-hidden className="text-primary-deep">✓</span>
              <span>{p}</span>
            </li>
          ))}
        </ul>
      </div>

      {notice.ageNote && <AgeNote text={notice.ageNote} />}

      <ApplySteps steps={notice.steps} />

      <a
        href={notice.applyUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-card bg-cta px-4 py-3.5 text-center text-[15px] font-extrabold text-seed-950 transition hover:brightness-95"
      >
        {notice.applyLabel}
      </a>
      {notice.phone && (
        <p className="text-center text-[13px] text-body">
          잘 모르겠으면 전화해서 물어봐도 돼요 ·{" "}
          <a href={`tel:${notice.phone.tel}`} className="font-bold text-primary-deep underline">
            {notice.phone.label}
          </a>
        </p>
      )}
      <p className="text-xs leading-relaxed text-meta">
        신청은 씨드온이 아니라 공식 신청처에서 해요. 씨드온은 신청서를 대신 받거나 저장하지 않아요. 이 공고는 시연용
        예시라 이미 마감됐을 수 있어요.
      </p>
    </section>
  );
}

/* ── 아래: 앞뒤 이동과 출처 ─────────────────────────────── */

/** 2~4단계 아래의 이전·다음. 1단계는 공문 카드를 눌러 넘어가므로 그리지 않는다. */
const NEXT_LABEL: Record<number, string> = { 2: "학생 폰에서 보기 →", 3: "알림 눌러 보기 →", 4: "처음으로 →" };

function Pager({ step, notice }: { step: number; notice: DemoNotice }) {
  if (step === 1) return null;
  return (
    <div className="flex items-center justify-between gap-3 pt-1">
      <Link href={href(notice.id, step - 1)} className="text-sm font-semibold text-ink-60 hover:underline">
        ← 이전
      </Link>
      <Link
        href={href(notice.id, step === 4 ? 1 : step + 1)}
        className="rounded-full bg-primary-deep px-5 py-2.5 text-sm font-bold text-white transition hover:brightness-110"
      >
        {NEXT_LABEL[step]}
      </Link>
    </div>
  );
}

function Source({ notice }: { notice: DemoNotice }) {
  return (
    <p className="border-t border-sage-line pt-3 text-[11px] leading-relaxed break-all text-meta">
      출처: {notice.org} 「{notice.sourceTitle}」 ({notice.sourceNote}, {dateKo(notice.postedAt)} 게시){" "}
      <a href={notice.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
        {notice.sourceUrl}
      </a>
    </p>
  );
}
