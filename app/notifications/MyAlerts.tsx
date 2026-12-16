"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import ProgramRow from "@/app/_components/ProgramRow";
import { categories, type Category, type Program } from "@/lib/data";
import {
  FILTER_EVENT,
  FILTER_STORAGE_KEY,
  GRADES,
  fitsFilters,
  groupPrograms,
  isEmptyFilters,
  parseSavedFilters,
  type ProgramFilters,
} from "@/lib/program-filter";
import { REGIONS, regionAliases } from "@/lib/regions";
import { VALID, readDeviceFiltersRaw } from "@/lib/student-settings";

const subscribe = (on: () => void) => {
  window.addEventListener(FILTER_EVENT, on);
  window.addEventListener("storage", on);
  return () => {
    window.removeEventListener(FILTER_EVENT, on);
    window.removeEventListener("storage", on);
  };
};
const SRC = { regions: REGIONS, aliases: regionAliases };
const chip = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-[13px] font-semibold transition ${
    on ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body hover:border-primary/50"
  }`;

/** 조건 고르기 + 맞는 공고. 조건은 공고 목록(/programs)과 같은 자리에, 이 폰에만 저장한다. */
export default function MyAlerts({ programs, today }: { programs: Program[]; today: string }) {
  const raw = useSyncExternalStore(subscribe, readDeviceFiltersRaw, () => null);
  const f = useMemo(() => parseSavedFilters(raw, VALID), [raw]);
  const [failed, setFailed] = useState(false);

  const save = (next: ProgramFilters) => {
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(next));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    window.dispatchEvent(new Event(FILTER_EVENT));
  };
  const toggle = (c: Category) =>
    save({ ...f, categories: f.categories.includes(c) ? f.categories.filter((x) => x !== c) : [...f.categories, c] });

  const groups = groupPrograms(programs.filter((p) => fitsFilters(p, f, SRC)), today);
  const open = [
    ...groups.deadline.map((p) => ({ p, variant: "deadline" as const })),
    ...groups.always.map((p) => ({ p, variant: "always" as const })),
  ];

  return (
    <>
      <section aria-labelledby="mine" className="space-y-4 rounded-card border border-sage-border bg-white p-4">
        <div>
          <h2 id="mine" className="text-[17px] font-extrabold text-ink">
            내 조건 고르기
          </h2>
          <p className="mt-0.5 text-[12.5px] text-ink-60">로그인 안 해도 돼요. 이 폰에만 저장해요.</p>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-bold text-ink-60">학년</legend>
          <div className="flex flex-wrap gap-1.5">
            {GRADES.map((g) => (
              <button key={g.value} type="button" aria-pressed={f.grade === g.value} className={chip(f.grade === g.value)} onClick={() => save({ ...f, grade: f.grade === g.value ? "" : g.value })}>
                {g.label}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className="mb-1.5 block text-[12.5px] font-bold text-ink-60">사는 곳</span>
          <select
            value={f.region}
            onChange={(e) => save({ ...f, region: e.target.value })}
            className="w-full rounded-control border border-sage-border bg-white px-3.5 py-2.5 text-[14px] text-ink"
          >
            <option value="">전국 다 보기</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend className="mb-1.5 text-[12.5px] font-bold text-ink-60">관심 있는 것 (여러 개 돼요)</legend>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <button key={c.slug} type="button" aria-pressed={f.categories.includes(c.slug)} className={chip(f.categories.includes(c.slug))} onClick={() => toggle(c.slug)}>
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
        <EduBenefitChoice />
        {failed && (
          <p className="text-[12px] text-sos-num" role="alert">
            이 브라우저에서는 저장이 안 돼요. 일반 창에서 열어 보세요.
          </p>
        )}
      </section>

      <section aria-labelledby="fit" className="space-y-3">
        <div className="flex items-end justify-between">
          <h2 id="fit" className="text-[17px] font-extrabold text-ink">
            {isEmptyFilters(f) ? "지금 열려 있는 공고" : "내 조건에 맞는 공고"} <span className="text-primary-deep">{open.length}</span>
          </h2>
          <Link href="/programs" className="text-[13px] font-semibold text-primary-deep">
            전체 →
          </Link>
        </div>
        {open.length === 0 ? (
          <p className="rounded-card bg-white px-4 py-8 text-center text-[13.5px] leading-relaxed text-ink-60 shadow-card">
            지금은 딱 맞는 공고가 없어요. 조건을 하나 줄여 보거나 아래 도우미에게 물어봐요.
          </p>
        ) : (
          open.slice(0, 4).map(({ p, variant }) => <ProgramRow key={p.id} program={p} variant={variant} />)
        )}
      </section>
    </>
  );
}

/**
 * 교육급여 칸 안내. 기본은 꺼짐이고, 켜고 끄는 건 로그인한 본인의 설정 화면에서만 한다.
 * 이 화면은 옆 사람이 볼 수도 있어서 지금 켜져 있는지를 여기에 보이지 않는다.
 */
function EduBenefitChoice() {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-xl bg-sage px-3.5 py-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center justify-between gap-3 text-left">
        <span>
          <b className="block text-[13.5px] text-ink">교육급여 받고 있어요 (선택)</b>
          <span className="text-[12px] leading-relaxed text-ink-60">처음엔 꺼져 있어요. 안 켜도 다 쓸 수 있어요.</span>
        </span>
        <span className="shrink-0 rounded-full border border-sage-border bg-white px-3 py-1.5 text-[12.5px] font-bold text-primary-deep">{open ? "닫기" : "알아보기"}</span>
      </button>
      {open && (
        <div className="mt-2.5 space-y-2 border-t border-sage-border pt-2.5 text-[12.5px] leading-relaxed text-body">
          <p>교육급여는 학교 다니는 데 드는 돈을 나라가 도와주는 제도예요. 켜 두면, 받는 학생을 먼저 뽑는 공고를 위쪽에 보여줘요.</p>
          <ul className="list-disc space-y-0.5 pl-4">
            <li>나만 봐요. 선생님·부모님·학교에는 안 보여요.</li>
            <li>잠금화면 알림에도 안 나와요.</li>
            <li>증명서는 받지 않고, 끄면 바로 지워요.</li>
          </ul>
          <Link href="/alerts/settings" className="inline-block font-bold text-primary-deep underline underline-offset-2">
            로그인하고 내 설정에서 켜기 →
          </Link>
        </div>
      )}
    </div>
  );
}
