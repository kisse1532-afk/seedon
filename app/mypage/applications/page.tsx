"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { loadBookmarks, onBookmarksChange } from "@/lib/bookmarks";
import { fetchProgramsByIds, fetchPublishedPrograms } from "@/lib/queries";
import type { Program } from "@/lib/data";
import {
  clearAppliedInBrowser,
  parseApplied,
  readAppliedRaw,
  removeAppliedInBrowser,
  subscribeApplied,
} from "@/lib/applied-local";
import {
  PROGRESS_STAGES,
  RESULT_CHOICES,
  STAGE_LABEL,
  STAGE_STEP,
  type Stage,
  canPickResult,
  effectiveStage,
  parseTracker,
  readTrackerRaw,
  removeEntry,
  setStage,
  subscribeTracker,
  trackerProgramIds,
  updateTrackerInBrowser,
} from "@/lib/tracker-local";
import { countChecked } from "@/lib/program-docs";
import { SAFE_CATEGORY_LABEL, displayTitle, safeTitle } from "@/lib/safe-titles";
import { countOnceQuietly, forgetPassedInBrowser } from "@/lib/metrics-client";
import { MISSED_COMFORT } from "@/lib/similar";
import { chooseSimilar, useDeviceCriteria } from "@/lib/similar-client";
import { todayKST } from "@/lib/program-filter";
import { Badge, ddayTone } from "@/app/_components/DdayBadge";
import BookmarkButton from "@/app/_components/BookmarkButton";
import UnreadCount from "@/app/alerts/inbox/UnreadCount";

/**
 * 내 정보 → 「내 신청」 진행판 (2026-12-06, 로드 OK 2026-12-07).
 *
 * 「신청했어요」를 누른 공고·저장한 공고·서류를 체크한 공고를 모아, 공고마다
 * 준비 중 → 서류 모으는 중 → 냈어요 → 결과 기다림 → 결과(붙었어요/아쉽게 안 됐어요)를 학생이 직접 고른다.
 * 모두 이 폰에만 저장한다(lib/tracker-local.ts). 지울 수 있다. 부모님·선생님 화면에는 나오지 않는다.
 *
 * 결과 기록 (기능 지도 I·J, 2026-12-11)
 *  - 「냈어요」 뒤에는 결과 단추 셋: 붙었어요 / 아쉽게 안 됐어요 / 아직 몰라요(= 결과 기다림)
 *  - 「붙었어요」만 시범 지표에 이름·공고 없이 1을 더한다(로그인한 학생·스위치 켬일 때만, 같은 공고는 한 번).
 *    「아쉽게 안 됐어요」는 어디로도 보내지 않는다.
 *  - 「아쉽게 안 됐어요」를 고르면 위로 한 줄 + 비슷한 공고 3개(같은 분야·학년·지역, 마감 안 지난 것,
 *    이미 챙기는 공고는 빼고 — lib/similar.ts). 이름은 위와 같은 허용 목록만 보인다.
 *
 * 공고 이름은 알림함(#122)과 같은 허용 목록(lib/safe-titles.ts)에 있는 것만 보인다.
 * 나머지는 「신청한 공고」「저장한 교육 공고」 같은 중립 문구로 쓰고, 기관 이름도 숨긴다
 * (기관 이름만으로 사정이 짐작되는 곳이 있다). 눌러서 들어간 공고 상세 화면의 제목은 그대로다.
 */

const STEP_NAMES = ["준비 중", "서류 모으는 중", "냈어요", "결과 기다림", "결과"];

export default function ApplicationsPage() {
  const trackerRaw = useSyncExternalStore(subscribeTracker, readTrackerRaw, () => null);
  const appliedRaw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const tracker = useMemo(() => parseTracker(trackerRaw), [trackerRaw]);
  const appliedIds = useMemo(() => parseApplied(appliedRaw).map((m) => m.id), [appliedRaw]);

  const [savedIds, setSavedIds] = useState<string[] | null>(null);
  const [programs, setPrograms] = useState<Map<string, Program>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pool, setPool] = useState<Program[] | null>(null);
  const student = useDeviceCriteria();
  const today = todayKST();

  useEffect(() => {
    let alive = true;
    const load = () => loadBookmarks().then((ids) => alive && setSavedIds(ids));
    load();
    const off = onBookmarksChange(load);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const ids = useMemo(
    () => (savedIds === null ? null : trackerProgramIds(appliedIds, savedIds, tracker)),
    [appliedIds, savedIds, tracker]
  );
  const idsKey = ids?.join("|") ?? null;

  useEffect(() => {
    if (idsKey === null) return;
    let alive = true;
    const want = idsKey ? idsKey.split("|") : [];
    fetchProgramsByIds(want).then((found) => {
      if (!alive) return;
      setPrograms(new Map(found.map((p) => [p.id, p])));
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [idsKey]);

  // 내려간 공고(목록에서 빠진 것)는 못 불러오므로 보여 줄 수 있는 것만 그린다.
  const rows = (ids ?? []).map((id) => programs.get(id)).filter((p): p is Program => Boolean(p));

  // 「아쉽게 안 됐어요」인 공고가 있을 때만 비슷한 공고 후보를 불러온다(게시 중인 공고 목록, 공개 데이터)
  const anyMissed = rows.some((p) => tracker[p.id]?.stage === "missed");
  useEffect(() => {
    if (!anyMissed || pool !== null) return;
    let alive = true;
    fetchPublishedPrograms().then((all) => alive && setPool(all));
    return () => {
      alive = false;
    };
  }, [anyMissed, pool]);

  const choose = (id: string, stage: Stage) => {
    const ok = updateTrackerInBrowser((t, now) => setStage(t, id, stage, now));
    setFailed(!ok);
    // 「붙었어요」만 이름·공고 없이 숫자 하나 (lib/metrics.ts result_passed). 서버로는 공고 id를 보내지 않는다(null).
    // 공고 id는 셋째 칸(이 폰의 「같은 공고는 한 번만」 기억)에만 쓰고 폰 밖으로 나가지 않는다(검사 #136 P1).
    if (ok && stage === "passed") countOnceQuietly("result_passed", null, id);
  };
  const clearOne = (id: string) => {
    // 셋 다 해 본다 — 하나가 실패해도 나머지 흔적은 지운다
    const done = [updateTrackerInBrowser((t) => removeEntry(t, id)), removeAppliedInBrowser(id), forgetPassedInBrowser(id)];
    setFailed(done.includes(false));
    setConfirmId(null);
  };
  const clearAll = () => {
    const done = [updateTrackerInBrowser(() => ({})), clearAppliedInBrowser(), forgetPassedInBrowser(null)];
    setFailed(done.includes(false));
    setConfirmAll(false);
  };
  const hasLocalRecords = Object.keys(tracker).length > 0 || appliedIds.length > 0;

  return (
    <div className="mx-auto max-w-md space-y-5">
      <div>
        <Link href="/mypage" className="text-[13px] font-medium text-meta transition hover:text-ink">
          ← 내 정보
        </Link>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight text-ink">내 신청</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-ink-60">
          공고마다 어디까지 했는지, 결과가 어땠는지 직접 골라 두세요. 이 폰에만 저장되고 부모님·선생님께도 보이지 않아요.
        </p>
      </div>

      {!loaded ? (
        <p className="py-10 text-center text-[13px] text-meta">불러오는 중이에요…</p>
      ) : rows.length === 0 ? (
        <div className="space-y-3 rounded-card border border-sage-border bg-white px-5 py-8 text-center">
          <p className="text-[15px] font-bold text-ink">아직 챙기고 있는 공고가 없어요</p>
          <p className="text-[13px] leading-relaxed text-ink-60">
            공고를 저장하거나 「신청했어요」를 누르면 여기 모여요. 서류를 체크해도 여기서 같이 볼 수 있어요.
          </p>
          <Link
            href="/programs"
            className="inline-block rounded-2xl bg-primary-deep px-5 py-3 text-[14px] font-bold text-white hover:brightness-110"
          >
            공고 보러 가기
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((p) => {
            const entry = tracker[p.id];
            const stage = effectiveStage(entry, appliedIds.includes(p.id));
            const step = STAGE_STEP[stage];
            const { done, total } = countChecked(p.id, entry?.docs ?? []);
            const reason = appliedIds.includes(p.id) ? "applied" : (savedIds ?? []).includes(p.id) ? "saved" : "tracking";
            const shownTitle = displayTitle(p, reason);
            const titleHidden = safeTitle(p) === null;
            return (
              <li key={p.id} className="relative space-y-3 rounded-card border border-sage-border bg-white p-4">
                <BookmarkButton programId={p.id} className="absolute right-3.5 top-3.5 text-meta hover:text-primary-deep" />
                <div className="pr-8">
                  <Link href={`/apply/${p.id}`} className="text-[15px] font-bold leading-snug text-ink hover:text-primary-deep">
                    {shownTitle}
                  </Link>
                  <p className="mt-0.5 text-[12px] text-meta">
                    {titleHidden ? "눌러야 공고 이름이 보여요" : p.org}
                  </p>
                </div>

                {/* 진행 막대: 다섯 칸 */}
                <div>
                  <div className="flex gap-1" aria-hidden>
                    {STEP_NAMES.map((n, i) => (
                      <span
                        key={n}
                        className={`h-1.5 flex-1 rounded-full ${
                          i <= step ? (stage === "missed" && i === 4 ? "bg-sos-num" : "bg-primary") : "bg-sage-line"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 flex items-center justify-between text-[12.5px]">
                    <span className="font-bold text-ink">
                      지금: {STAGE_LABEL[stage]}
                    </span>
                    {total > 0 ? (
                      <Link href={`/apply/${p.id}`} className="font-semibold text-primary-deep underline underline-offset-2">
                        서류 {done}/{total} 준비
                      </Link>
                    ) : (
                      <span className="text-meta">서류 목록 준비 중</span>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="단계 고르기">
                  {PROGRESS_STAGES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => choose(p.id, s)}
                      aria-pressed={s === stage}
                      className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                        s === stage
                          ? "border-primary-deep bg-primary-deep text-white"
                          : "border-sage-border bg-white text-body hover:border-primary/50"
                      }`}
                    >
                      {STAGE_LABEL[s]}
                    </button>
                  ))}
                </div>

                {/* 결과 고르기 — 냈어요 뒤에만 (기능 지도 I) */}
                {canPickResult(stage) && (
                  <div className="space-y-1.5">
                    <p className="text-[12px] font-semibold text-ink-60">결과는 어땠어요?</p>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="결과 고르기">
                      {RESULT_CHOICES.map((c) => (
                        <button
                          key={c.stage}
                          type="button"
                          onClick={() => choose(p.id, c.stage)}
                          aria-pressed={c.stage === stage}
                          className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                            c.stage === stage
                              ? "border-primary-deep bg-primary-deep text-white"
                              : "border-sage-border bg-white text-body hover:border-primary/50"
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {stage === "passed" && (
                  <p className="rounded-xl bg-mint px-3 py-2 text-[12.5px] text-ink">축하해요! 받는 방법은 기관 안내를 꼭 확인해요.</p>
                )}
                {stage === "missed" && (
                  <div className="space-y-2 rounded-xl bg-sos-tile px-3 py-2.5">
                    <p className="text-[12.5px] text-sos-ink">{MISSED_COMFORT}</p>
                    <MissedSimilar
                      base={p}
                      pool={pool}
                      exclude={ids ?? []}
                      student={student}
                      today={today}
                    />
                  </div>
                )}

                <div className="flex justify-end">
                  {confirmId === p.id ? (
                    <span className="flex items-center gap-3 text-[12px]">
                      <span className="text-ink-60">이 공고 기록을 지울까요?</span>
                      <button type="button" onClick={() => clearOne(p.id)} className="font-bold text-sos-num underline">
                        지우기
                      </button>
                      <button type="button" onClick={() => setConfirmId(null)} className="font-semibold text-ink-60 underline">
                        그만두기
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmId(p.id)}
                      className="text-[12px] font-semibold text-ink-60 underline"
                    >
                      기록 지우기
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}

      {/* 내 신청 → 알림함으로 이어지는 길 (2026-12-08 한 흐름). 알림함은 저장·「신청했어요」 공고만 본다 —
          서류만 체크한 공고는 알림이 안 가서 문구도 그 범위만 말한다 (검사 #130 P2). */}
      {loaded && rows.length > 0 && (
        <Link
          href="/alerts/inbox"
          className="flex items-center justify-between rounded-card border border-sage-border bg-white px-4 py-3.5 text-sm hover:border-primary/40"
        >
          <span>
            <span className="flex items-center gap-1.5 font-bold text-ink">
              알림함
              <UnreadCount />
            </span>
            <span className="mt-0.5 block text-xs text-meta">저장하거나 「신청했어요」를 누른 공고의 마감이 3일 남으면 알려줘요</span>
          </span>
          <span className="text-sage-border" aria-hidden>
            ›
          </span>
        </Link>
      )}

      {loaded && (rows.length > 0 || hasLocalRecords) && (
        <div className="space-y-2 border-t border-sage-line pt-4 text-[11.5px] leading-relaxed text-meta">
          <p>
            「기록 지우기」는 단계·결과·서류 체크·「신청했어요」 표시를 지워요. 저장한 공고는 목록에 남고, 빼려면 오른쪽 위
            책갈피를 눌러요.
          </p>
          <p>
            결과를 「붙었어요」로 고르면, 로그인했을 때만 누구인지·어느 공고인지 없이 「붙었어요 1건」 숫자만 씨드온 합계에
            더해져요. 「아쉽게 안 됐어요」는 어디에도 보내지 않아요. 숫자 보태기는 공고 화면 「신청했어요」 아래 스위치로 끌 수
            있어요.
          </p>
          {hasLocalRecords &&
            (confirmAll ? (
              <p className="flex items-center gap-3">
                <span>이 폰에 있는 진행 기록을 모두 지울까요?</span>
                <button type="button" onClick={clearAll} className="font-bold text-sos-num underline">
                  모두 지우기
                </button>
                <button type="button" onClick={() => setConfirmAll(false)} className="font-semibold text-ink-60 underline">
                  그만두기
                </button>
              </p>
            ) : (
              <button type="button" onClick={() => setConfirmAll(true)} className="font-semibold text-ink-60 underline">
                이 폰에 있는 진행 기록 모두 지우기
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/**
 * 「아쉽게 안 됐어요」 아래 비슷한 공고 3개 (기능 지도 J).
 * 이름은 허용 목록(lib/safe-titles.ts)에 있는 것만 보이고, 나머지는 「비슷한 교육 공고」 같은 중립 문구.
 * 이 화면은 옆 사람이 볼 수 있어서, 비슷한 공고 이름만으로도 사정이 짐작될 수 있기 때문이다.
 */
function MissedSimilar({
  base,
  pool,
  exclude,
  student,
  today,
}: {
  base: Program;
  pool: Program[] | null;
  exclude: string[];
  student: { grade: "middle" | "high" | "out" | ""; region: string };
  today: string;
}) {
  if (pool === null) return <p className="text-[12px] text-meta">비슷한 공고를 찾고 있어요…</p>;
  const picks = chooseSimilar(base, pool, { today, exclude, student });
  if (picks.length === 0) {
    return (
      <p className="text-[12.5px] text-sos-ink">
        지금 열린 비슷한 공고는 없어요. 해마다 다시 열리는 공고도 많아요.{" "}
        <Link href="/programs" className="font-semibold underline underline-offset-2">
          다른 공고 보기
        </Link>
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {picks.map((q) => {
        const name = safeTitle(q);
        const label = SAFE_CATEGORY_LABEL[q.category];
        const left = q.apply_deadline
          ? Math.round((Date.parse(q.apply_deadline) - Date.parse(today)) / 86_400_000)
          : null;
        return (
          <li key={q.id}>
            <Link
              href={`/apply/${q.id}`}
              className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-[13px] ring-1 ring-sage-border hover:ring-primary/50"
            >
              <span className="min-w-0">
                <span className="block truncate font-bold text-ink">{name ?? `비슷한 ${label ? `${label} ` : ""}공고`}</span>
                {!name && <span className="block text-[11.5px] text-meta">눌러야 공고 이름이 보여요</span>}
              </span>
              <Badge tone={left === null ? "quiet" : ddayTone(left)}>
                {left === null ? "상시" : left === 0 ? "오늘 마감" : `D-${left}`}
              </Badge>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
