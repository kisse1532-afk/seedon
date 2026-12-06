"use client";

import { useMemo, useSyncExternalStore } from "react";
import ProgramRow from "@/app/_components/ProgramRow";
import InstallNudge from "@/app/_components/InstallNudge";
import AccountNudge from "./AccountNudge";
import CategoryIcon from "@/app/_components/CategoryIcon";
import { categories, type Category, type Program } from "@/lib/data";
import { REGIONS, regionAliases } from "@/lib/regions";
import {
  EMPTY_FILTERS,
  FILTER_EVENT,
  FILTER_STORAGE_KEY,
  GRADES,
  fitsFilters,
  groupPrograms,
  parseSavedFilters,
  type Grade,
  type ProgramFilters,
} from "@/lib/program-filter";
import { parseApplied, readAppliedRaw, subscribeApplied } from "@/lib/applied-local";

const REGION_SRC = { regions: REGIONS, aliases: regionAliases };
const VALID = { regions: REGIONS, categories: categories.map((c) => c.slug) };

/* 고른 조건은 이 기기(브라우저)에만 둔다. 서버로 보내지 않는다.
   저장소를 못 쓰는 브라우저에서는 기억만 못 할 뿐 거르기는 그대로 된다. */
function readFiltersRaw(): string | null {
  try {
    return localStorage.getItem(FILTER_STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribeFilters(onChange: () => void) {
  window.addEventListener(FILTER_EVENT, onChange);
  return () => window.removeEventListener(FILTER_EVENT, onChange);
}

// 저장소를 못 쓸 때도 이번 화면 안에서는 고른 게 유지되도록 메모리에도 들고 있는다.
let memoryRaw: string | null = null;

function saveFilters(f: ProgramFilters) {
  const raw = JSON.stringify(f);
  memoryRaw = raw;
  try {
    localStorage.setItem(FILTER_STORAGE_KEY, raw);
  } catch {
    /* 기억만 포기한다 */
  }
  window.dispatchEvent(new Event(FILTER_EVENT));
}

const chip = (on: boolean) =>
  `inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition ${
    on
      ? "border-primary-deep bg-primary-deep text-white"
      : "border-sage-border bg-white text-ink-60 hover:border-primary"
  }`;

export default function ProgramBrowser({ programs, today }: { programs: Program[]; today: string }) {
  const filterRaw = useSyncExternalStore(
    subscribeFilters,
    () => readFiltersRaw() ?? memoryRaw,
    () => null
  );
  const appliedRaw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);

  const filters = useMemo(() => parseSavedFilters(filterRaw, VALID), [filterRaw]);
  const appliedIds = useMemo(() => new Set(parseApplied(appliedRaw).map((m) => m.id)), [appliedRaw]);

  const all = useMemo(() => groupPrograms(programs, today), [programs, today]);
  const shown = useMemo(() => {
    const keep = (p: Program) => fitsFilters(p, filters, REGION_SRC);
    return { deadline: all.deadline.filter(keep), always: all.always.filter(keep), closed: all.closed.filter(keep) };
  }, [all, filters]);

  const totalAll = all.deadline.length + all.always.length + all.closed.length;
  const totalShown = shown.deadline.length + shown.always.length + shown.closed.length;
  const openShown = shown.deadline.length + shown.always.length;
  const anyFilter = filters.grade !== "" || filters.region !== "" || filters.categories.length > 0;

  const setGrade = (grade: Grade | "") => saveFilters({ ...filters, grade });
  const setRegion = (region: string) => saveFilters({ ...filters, region });
  const toggleCategory = (c: Category) =>
    saveFilters({
      ...filters,
      categories: filters.categories.includes(c)
        ? filters.categories.filter((x) => x !== c)
        : [...filters.categories, c],
    });

  return (
    <div className="space-y-6">
      {/* 로그인한 학생: 고른 조건을 계정에 저장할지, 계정 조건으로 볼지 물어본다 */}
      <AccountNudge filters={filters} onApply={saveFilters} />

      {/* 거르기 */}
      <section aria-label="공고 거르기" className="space-y-4 rounded-card border border-sage-border bg-white p-4">
        <div>
          <p className="mb-2 text-xs font-bold text-ink">학년</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chip(filters.grade === "")} aria-pressed={filters.grade === ""} onClick={() => setGrade("")}>
              전체
            </button>
            {GRADES.map((g) => (
              <button
                key={g.value}
                type="button"
                className={chip(filters.grade === g.value)}
                aria-pressed={filters.grade === g.value}
                onClick={() => setGrade(g.value)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="region" className="mb-2 block text-xs font-bold text-ink">
            사는 곳
          </label>
          <select
            id="region"
            value={filters.region}
            onChange={(e) => setRegion(e.target.value)}
            className="w-full rounded-control border border-sage-border bg-white px-3 py-2.5 text-sm text-body focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
          >
            <option value="">전국 (지역 안 가리기)</option>
            {REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-ink">
            분야 <span className="font-normal text-meta">· 여러 개 골라도 돼요</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              className={chip(filters.categories.length === 0)}
              aria-pressed={filters.categories.length === 0}
              onClick={() => saveFilters({ ...filters, categories: [] })}
            >
              전체
            </button>
            {categories.map((c) => {
              const on = filters.categories.includes(c.slug);
              return (
                <button key={c.slug} type="button" className={chip(on)} aria-pressed={on} onClick={() => toggleCategory(c.slug)}>
                  <CategoryIcon slug={c.slug} className="h-3.5 w-3.5" />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 border-t border-sage-line pt-3">
          <p className="text-[11.5px] leading-relaxed text-meta">
            고른 건 이 폰에만 기억해요. 씨드온 서버로 보내지 않아요.
            <br />
            학년·지역이 안 적힌 공고는 빼지 않고 보여줘요.
          </p>
          {anyFilter && (
            <button
              type="button"
              onClick={() => saveFilters(EMPTY_FILTERS)}
              className="shrink-0 text-xs font-semibold text-seed-700 hover:underline"
            >
              다시 고르기
            </button>
          )}
        </div>
      </section>

      <p className="text-[13px] text-ink-60" aria-live="polite">
        {anyFilter ? (
          <>
            전체 {totalAll}개 중 <b className="text-ink">{totalShown}개</b>가 맞아요
            {openShown < totalShown && ` (지금 신청할 수 있는 건 ${openShown}개)`}
          </>
        ) : (
          <>
            공고 {totalAll}개 · 지금 신청할 수 있는 건 <b className="text-ink">{all.deadline.length + all.always.length}개</b>예요
          </>
        )}
      </p>

      {totalShown === 0 &&
        (anyFilter && totalAll > 0 ? (
          <div className="rounded-card border border-sage-border bg-white px-5 py-10 text-center">
            <p className="text-sm font-semibold text-ink">고른 조건에 맞는 공고가 없어요</p>
            <p className="mt-1 text-xs text-meta">조건을 하나 풀어 보면 더 나와요.</p>
            <button
              type="button"
              onClick={() => saveFilters(EMPTY_FILTERS)}
              className="mt-4 rounded-xl bg-primary-deep px-4 py-2 text-[13px] font-bold text-white"
            >
              조건 다 풀기
            </button>
          </div>
        ) : (
          // 공고 자체가 없을 때는 조건 탓이 아니니 「조건 다 풀기」를 보여주지 않는다
          <div className="rounded-card border border-sage-border bg-white px-5 py-10 text-center">
            <p className="text-sm font-semibold text-ink">아직 올라온 공고가 없어요</p>
            <p className="mt-1 text-xs text-meta">새 공고가 올라오면 여기에 보여줘요. 조금 있다가 다시 와 주세요.</p>
          </div>
        ))}

      {shown.deadline.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-extrabold tracking-tight text-ink">마감이 가까운 순</h2>
          <div className="overflow-hidden rounded-card border border-sage-border bg-white">
            {shown.deadline.map((p) => (
              <ProgramRow key={p.id} program={p} applied={appliedIds.has(p.id)} from="list" />
            ))}
          </div>
        </section>
      )}

      {shown.always.length > 0 && (
        <section>
          <h2 className="mb-2 text-base font-extrabold tracking-tight text-ink">마감 없이 아무 때나 돼요</h2>
          <div className="overflow-hidden rounded-card border border-sage-border bg-white">
            {shown.always.map((p) => (
              <ProgramRow key={p.id} program={p} variant="always" applied={appliedIds.has(p.id)} from="list" />
            ))}
          </div>
        </section>
      )}

      {shown.closed.length > 0 && (
        <details className="group rounded-card border border-sage-border bg-white">
          <summary className="cursor-pointer list-none px-4 py-3.5 text-sm font-bold text-ink">
            이번 모집은 끝났어요 ({shown.closed.length}개)
            <span className="ml-1 text-xs font-normal text-meta">· 다음 모집 때 다시 열려요</span>
          </summary>
          <div className="border-t border-sage-line">
            {shown.closed.map((p) => (
              <ProgramRow key={p.id} program={p} variant="closed" applied={appliedIds.has(p.id)} from="list" />
            ))}
          </div>
        </details>
      )}

      <InstallNudge />
    </div>
  );
}
