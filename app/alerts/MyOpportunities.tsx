"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ProgramRow from "@/app/_components/ProgramRow";
import { categories, type Program } from "@/lib/data";
import { REGIONS, regionAliases } from "@/lib/regions";
import { describeAccount, eduBenefitFirst, fitsAccount, groupPrograms } from "@/lib/program-filter";
import { loadSettings, type SavedSettings } from "@/lib/student-settings";
import StudentGate from "./StudentGate";

const REGION_SRC = { regions: REGIONS, aliases: regionAliases };
const label = (slug: string) => categories.find((c) => c.slug === slug)?.label ?? slug;

export default function MyOpportunities({ programs, today }: { programs: Program[]; today: string }) {
  return <StudentGate>{(student) => <List userId={student.userId} programs={programs} today={today} />}</StudentGate>;
}

type View = { state: "loading" | "setup" | "error" } | { state: "ok"; settings: SavedSettings };

function List({ userId, programs, today }: { userId: string; programs: Program[]; today: string }) {
  const [view, setView] = useState<View>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    loadSettings(userId)
      .then((s) => alive && setView(s?.grade ? { state: "ok", settings: s } : { state: "setup" }))
      .catch(() => alive && setView({ state: "error" }));
    return () => {
      alive = false;
    };
  }, [userId]);

  const groups = useMemo(() => {
    if (view.state !== "ok") return null;
    const all = groupPrograms(programs, today);
    const keep = (p: Program) => fitsAccount(p, view.settings, REGION_SRC);
    // 교육급여 칸을 켰으면 교육급여 받는 학생을 먼저 뽑는 공고를 각 무리 위로 (라벨은 안 붙인다)
    const pick = (list: Program[]) => eduBenefitFirst(list.filter(keep), view.settings.eduBenefit);
    return { deadline: pick(all.deadline), always: pick(all.always), closed: all.closed.filter(keep) };
  }, [view, programs, today]);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link href="/mypage" className="text-[13px] font-medium text-meta transition hover:text-ink">
          ← 내 정보
        </Link>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight text-ink">나에게 맞는 공고</h1>
      </div>

      {view.state === "loading" && <p className="py-10 text-center text-sm text-ink-60">찾고 있어요…</p>}

      {view.state === "error" && (
        <Empty
          text="맞춤 설정은 아직 준비 중이에요. 공고 목록에서 학년·지역으로 골라 볼 수 있어요."
          href="/programs"
          action="공고 목록 보기"
        />
      )}

      {view.state === "setup" && (
        <Empty
          text="학년을 알려주면 맞는 공고를 골라 보여드려요. 계정에 저장해서 폰이 바뀌어도 그대로예요."
          href="/alerts/settings"
          action="맞춤 설정하기"
        />
      )}

      {view.state === "ok" && groups && (
        <>
          <div className="flex items-center justify-between gap-3 rounded-card border border-sage-border bg-white px-4 py-3">
            <p className="text-[13px] text-body">{describeAccount(view.settings, label)}</p>
            <Link href="/alerts/settings" className="shrink-0 text-xs font-semibold text-primary-deep hover:underline">
              바꾸기
            </Link>
          </div>
          <p className="text-[12px] leading-relaxed text-meta">
            학년·지역이 안 적힌 공고는 빼지 않고 보여줘요. 내가 되는지는 공고마다 「신청 전 안내」를 열어 보세요.
          </p>

          {groups.deadline.length + groups.always.length === 0 && (
            <Empty
              text="지금은 설정에 맞는 공고가 없어요. 관심 분야를 늘리면 더 보일 수 있어요."
              href="/alerts/settings"
              action="설정 바꾸기"
            />
          )}

          {groups.deadline.length > 0 && (
            <section>
              <h2 className="mb-2 text-base font-extrabold tracking-tight text-ink">마감이 가까운 순</h2>
              {/* 공고 카드(ProgramRow)는 한 장씩 자기 테두리가 있다. 예전엔 여기서 또 상자로 감싸
                  카드가 테두리 안에 틈 없이 붙어 보였다. 공고 목록(/programs)과 같게 간격만 둔다 (2026-12-08). */}
              <div className="space-y-3">
                {groups.deadline.map((p) => (
                  <ProgramRow key={p.id} program={p} from="mine" />
                ))}
              </div>
            </section>
          )}

          {groups.always.length > 0 && (
            <section>
              <h2 className="mb-2 text-base font-extrabold tracking-tight text-ink">마감 없이 아무 때나 돼요</h2>
              <div className="space-y-3">
                {groups.always.map((p) => (
                  <ProgramRow key={p.id} program={p} variant="always" from="mine" />
                ))}
              </div>
            </section>
          )}

          {groups.closed.length > 0 && (
            <details className="rounded-card border border-sage-border bg-white">
              <summary className="cursor-pointer list-none px-4 py-3.5 text-sm font-bold text-ink">
                이번 모집은 끝났어요 ({groups.closed.length}개)
                <span className="ml-1 text-xs font-normal text-meta">· 다음 모집 때 다시 열려요</span>
              </summary>
              <div className="space-y-3 border-t border-sage-line p-3">
                {groups.closed.map((p) => (
                  <ProgramRow key={p.id} program={p} variant="closed" from="mine" />
                ))}
              </div>
            </details>
          )}

          <p className="text-center text-[12.5px] text-meta">
            조건 없이 다 보고 싶으면{" "}
            <Link href="/programs" className="font-semibold text-primary-deep underline underline-offset-2">
              공고 전체 보기
            </Link>
          </p>
        </>
      )}
    </div>
  );
}

function Empty({ text, href, action }: { text: string; href: string; action: string }) {
  return (
    <div className="space-y-4 rounded-card border border-sage-border bg-white p-6 text-center">
      <p className="text-sm leading-relaxed text-body">{text}</p>
      <Link href={href} className="inline-block rounded-full bg-primary-deep px-5 py-2.5 text-xs font-bold text-white">
        {action}
      </Link>
    </div>
  );
}
