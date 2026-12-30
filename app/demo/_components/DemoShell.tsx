"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import Logo from "@/app/_components/Logo";
import MasterPanel from "@/app/demo/_components/MasterPanel";
import { DemoBadge } from "@/app/demo/_components/ui";
import { ROLES, nextStep, stageLabel, type RoleId } from "@/lib/demo/state";
import { resetDemo, useDemo, useStorageBlocked } from "@/lib/demo/store";

/**
 * 모든 시연 화면의 틀: 로고 · 가상 제도 배지 · 역할 바 · 만 14세 안내.
 * linkSession: 부모님 링크 주소에 든 글자. 이 브라우저의 시연과 다르면
 * (= 다른 휴대폰에서 열었으면) 역할 바를 빼고 서류 안내만 보여 준다.
 */
export default function DemoShell({ role, linkSession, children }: { role?: RoleId; linkSession?: string; children: ReactNode }) {
  const s = useDemo();
  const blocked = useStorageBlocked();
  const router = useRouter();
  const ready = s.session !== "";
  const solo = ready && !!linkSession && linkSession !== s.session;
  const next = nextStep(s);
  const hasWork = (id: RoleId) => (id === "teacher" && s.teacher === "requested") || (id === "parent" && s.parent === "requested");

  return (
    <>
      <header className="bg-seed-950 px-4 py-2 print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Link href="/demo" aria-label="씨드온 시연 첫 화면" className="flex min-h-11 items-center">
            <Logo tone="dark" height={28} />
          </Link>
          <DemoBadge dark />
        </div>
      </header>

      {ready && !solo && (
        <div className="sticky top-0 z-20 bg-seed-950 px-4 text-white print:hidden">
          <div className="mx-auto max-w-3xl">
            {role && (
              <>
                <nav aria-label="시연 역할 바꾸기" className="flex gap-1">
                  {ROLES.map((t) => (
                    <Link
                      key={t.id}
                      href={t.href}
                      aria-current={t.id === role ? "page" : undefined}
                      className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 border-b-2 text-[15px] font-bold ${t.id === role ? "border-dark-primary text-white" : "border-transparent text-seed-mint hover:text-white"}`}
                    >
                      {t.label}
                      {hasWork(t.id) && (
                        <span className="size-2 rounded-full bg-cta">
                          <span className="sr-only">할 일 있음</span>
                        </span>
                      )}
                    </Link>
                  ))}
                </nav>
                <div className="flex items-center justify-between gap-3 text-[13px] leading-tight">
                  <span data-testid="stage" className="font-semibold text-seed-mint">
                    {stageLabel(s)}
                  </span>
                  <span className="flex items-center gap-3">
                    {!(role === "report" && next.role === "report") && (
                      <Link href={next.href} className="flex min-h-11 items-center whitespace-nowrap font-bold text-white underline underline-offset-4">
                        다음: {next.label}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        resetDemo();
                        router.push("/demo");
                      }}
                      className="min-h-11 shrink-0 text-seed-mint hover:text-white"
                    >
                      처음부터
                    </button>
                  </span>
                </div>
              </>
            )}
            <MasterPanel startOpen={!role} />
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6 print:max-w-none print:p-0">
        {blocked && <p className="rounded-control border border-sage-border bg-white px-4 py-3 print:hidden">이 브라우저는 저장이 막혀 있어요. 새로고침하면 처음으로 돌아가요.</p>}
        {ready ? children : <p className="py-16 text-center">불러오는 중이에요.</p>}
      </div>

      <footer className="mx-auto max-w-3xl px-4 pb-10 text-[13px] leading-relaxed text-ink-60 print:hidden">
        <p>화면 속 제도, 기관, 학생은 모두 시연용으로 만든 가상이에요. 실제로 신청되거나 누구에게 보내지지 않아요.</p>
        <p>씨드온은 만 14세 이상부터 이용할 수 있어요.</p>
      </footer>
    </>
  );
}
