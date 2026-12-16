import type { Metadata } from "next";
import Link from "next/link";
import AskChat from "@/app/_components/AskChat";
import DemoBadge from "@/app/_components/DemoBadge";
import PushSettings from "@/app/mypage/notifications/PushSettings";
import { programsOrDemo } from "@/lib/pilot/programs";
import MyAlerts from "./MyAlerts";

/** 「맞춤 알림」 — 조건 고르기 → 맞는 공고 → AI에게 묻기 → 휴대폰 알림 켜기 (2026.12.16, 예전 커뮤니티 자리) */
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "맞춤 알림",
  description: "학년·지역·관심 분야를 고르면 맞는 공고를 보여주고, 마감이 가까우면 알려줘요.",
};

const IOS_STEPS = [
  ["사파리로 열고 공유 버튼 누르기", "화면 아래쪽 네모에 위쪽 화살표가 있는 버튼이에요."],
  ["「홈 화면에 추가」 누르기", "메뉴를 위로 올리면 나와요. 오른쪽 위 「추가」까지 눌러요."],
  ["새로 생긴 씨드온 아이콘으로 열고 「알림 허용」", "이 화면에 다시 와서 「휴대폰 알림 켜기」를 눌러요."],
];

export default async function NotificationsPage() {
  const { programs, demo, today } = await programsOrDemo();
  return (
    <div className="mx-auto max-w-md space-y-7">
      <header>
        <div className="flex items-center gap-2">
          <h1 className="text-[24px] font-extrabold tracking-[-0.02em] text-ink">맞춤 알림</h1>
          {demo && <DemoBadge />}
        </div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-ink-60">
          나에게 맞는 공고만 모아 보고, 마감 전에 알려줘요. 잠금화면에는 「새 기회가 있어요」만 떠요.
        </p>
      </header>

      <MyAlerts programs={programs} today={today} />

      <section aria-labelledby="ask" className="space-y-3 rounded-card border border-sage-border bg-white p-4">
        <h2 id="ask" className="scroll-mt-4 text-[17px] font-extrabold text-ink">
          AI 도우미에게 물어보기
        </h2>
        <AskChat />
      </section>

      <section aria-labelledby="push" className="space-y-3">
        <h2 id="push" className="sr-only">
          휴대폰 알림 켜기
        </h2>
        <PushSettings />
        <details className="group rounded-card border border-sage-border bg-white px-4 py-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[14px] font-bold text-ink">
            아이폰은 세 단계면 돼요
            <span aria-hidden className="text-meta transition group-open:rotate-90">
              ›
            </span>
          </summary>
          <ol className="mt-3 space-y-3">
            {IOS_STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary-deep">
                  {i + 1}
                </span>
                <span className="text-[13.5px] leading-relaxed text-ink">
                  <b>{title}</b>
                  <span className="block text-[12.5px] text-ink-60">{body}</span>
                </span>
              </li>
            ))}
          </ol>
          <Link href="/install" className="mt-3 inline-block text-[13px] font-semibold text-primary-deep underline underline-offset-2">
            안드로이드·카카오톡에서 여는 법도 보기 →
          </Link>
        </details>
      </section>

      <nav aria-label="이어서 보기" className="divide-y divide-sage-line rounded-card border border-sage-border bg-white text-[14px]">
        {[
          ["/mypage/applications", "내 신청 진행판", "신청 시작부터 결과까지 한눈에 봐요"],
          ["/alerts/inbox", "알림함", "마감이 3일 남은 공고를 모아 둬요"],
          ["/alerts", "계정에 저장한 설정으로 보기", "로그인하면 폰이 바뀌어도 그대로예요"],
        ].map(([href, title, body]) => (
          <Link key={href} href={href} className="flex items-center justify-between px-4 py-3.5 hover:text-primary-deep">
            <span>
              <b className="block text-ink">{title}</b>
              <span className="text-[12.5px] text-ink-60">{body}</span>
            </span>
            <span aria-hidden className="text-sage-border">
              ›
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
