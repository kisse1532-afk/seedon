"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { loadBookmarks, onBookmarksChange } from "@/lib/bookmarks";
import { fetchProgramsByIds } from "@/lib/queries";
import type { Program } from "@/lib/data";
import {
  clearAppliedInBrowser,
  parseApplied,
  readAppliedRaw,
  removeAppliedInBrowser,
  subscribeApplied,
} from "@/lib/applied-local";
import {
  FLOW_STEPS,
  STAGE_LABEL,
  type Stage,
  addDocs,
  effectiveStage,
  flowStep,
  parseTracker,
  readTrackerRaw,
  removeEntry,
  setStage,
  subscribeTracker,
  trackerProgramIds,
  updateTrackerInBrowser,
} from "@/lib/tracker-local";
import { countChecked, docsFor } from "@/lib/program-docs";
import { countOnceQuietly } from "@/lib/metrics-client";
import { isDemoId } from "@/lib/pilot/demo";
import { readParentToken } from "@/lib/pilot/parent-link";
import { countOutcomeQuietly, noSubscribe } from "@/lib/pilot/client";
import { todayKST } from "@/lib/program-filter";
import NotYetReasons from "@/app/_components/NotYetReasons";
import { displayTitle, safeTitle } from "@/lib/safe-titles";
import BookmarkButton from "@/app/_components/BookmarkButton";
import UnreadCount from "@/app/alerts/inbox/UnreadCount";

/**
 * 내 정보 → 「내 신청」 진행판 (2026-12-06, 로드 OK 2026-12-07).
 *
 * 「신청했어요」를 누른 공고·저장한 공고·서류를 체크한 공고를 모아, 공고마다
 * 신청 시작 → 도움 요청 → 신청 완료 → 결과(붙었어요/아쉽게 안 됐어요)를 보여주고 학생이 직접 고른다.
 * (2026.12.16 네 칸으로 정리. 저장하는 단계 값은 예전 그대로라 옛 기록도 이어진다.)
 * 기록은 이 폰에만 저장한다. 로그인한 학생이 「숫자 보태기」를 켜 두면 익명 합계만 +1(lib/tracker-local.ts, lib/pilot/client.ts). 지울 수 있다.
 *
 * 공고 이름은 알림함(#122)과 같은 허용 목록(lib/safe-titles.ts)에 있는 것만 보인다.
 * 나머지는 「신청한 공고」「저장한 교육 공고」 같은 중립 문구로 쓰고, 기관 이름도 숨긴다
 * (기관 이름만으로 사정이 짐작되는 곳이 있다). 눌러서 들어간 공고 상세 화면의 제목은 그대로다.
 */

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

  const choose = (id: string, stage: Stage) => {
    setFailed(!updateTrackerInBrowser((t, now) => setStage(t, id, stage, now)));
    // 예시 공고는 세지 않는다. 같은 공고는 폰이 한 번만 보낸다(lib/metrics-client.ts)
    if (stage === "sent" && !isDemoId(id)) countOnceQuietly("applied", id);
    if (stage === "passed" || stage === "missed") countOutcomeQuietly(`result_${stage}`, id);
  };
  const clearOne = (id: string) => {
    const ok = updateTrackerInBrowser((t) => removeEntry(t, id)) && removeAppliedInBrowser(id);
    setFailed(!ok);
    setConfirmId(null);
  };
  const clearAll = () => {
    const ok = updateTrackerInBrowser(() => ({})) && clearAppliedInBrowser();
    setFailed(!ok);
    setConfirmAll(false);
  };
  // 부모님이 「아이에게 알리기」로 보내준 링크를 눌러 들어온 경우 (/mypage/applications?ready=…)
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => "");
  const readyId = useMemo(() => {
    const link = readParentToken(new URLSearchParams(search).get("ready") ?? "", todayKST());
    return link.state === "ok" ? link.programId : null;
  }, [search]);
  const readyKeys = (readyId ? docsFor(readyId)?.items ?? [] : []).filter((i) => i.who.includes("parent")).map((i) => i.key);
  const readyDone = readyId !== null && readyKeys.every((k) => tracker[readyId]?.docs.includes(k));
  const acceptReady = () => {
    if (readyId) setFailed(!updateTrackerInBrowser((t, now) => addDocs(t, readyId, readyKeys, now)));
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
          공고마다 어디까지 했는지 직접 골라 두세요. 이 기록은 이 폰에만 저장돼요. 로그인했다면 누가 눌렀는지 빼고 숫자만 1 더해요. 공고 화면에서 끌 수 있어요.
        </p>
      </div>

      {readyId && readyKeys.length > 0 && (
        <div className="space-y-2 rounded-card border border-primary/40 bg-mint px-4 py-3.5" role="status">
          <p className="text-[14px] font-bold text-ink">{readyDone ? "부모님 서류를 체크해 뒀어요" : "부모님이 서류를 준비해 주셨어요"}</p>
          {readyDone ? (
            <Link href={`/apply/${readyId}`} className="text-[13px] font-semibold text-primary-deep underline underline-offset-2">
              이어서 신청하러 가기 →
            </Link>
          ) : (
            <button type="button" onClick={acceptReady} className="rounded-2xl bg-primary-deep px-4 py-2.5 text-[13.5px] font-bold text-white">
              내 서류 목록에 체크하기
            </button>
          )}
        </div>
      )}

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
            const step = flowStep(stage, entry);
            const sent = step >= 2;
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

                {/* 진행 막대: 네 칸 */}
                <div>
                  <ol className="grid grid-cols-4 gap-1">
                    {FLOW_STEPS.map((n, i) => (
                      <li key={n} aria-current={i === step ? "step" : undefined}>
                        <span aria-hidden className={`block h-1.5 rounded-full ${i <= step ? "bg-primary" : "bg-sage-line"}`} />
                        <span className={`mt-1 block text-[11.5px] ${i === step ? "font-bold text-primary-deep" : "text-meta"}`}>{n}</span>
                      </li>
                    ))}
                  </ol>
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

                {!sent ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href={`/apply/${p.id}#help`}
                        className="rounded-2xl border-[1.5px] border-primary-deep bg-white px-3 py-2.5 text-center text-[13.5px] font-bold text-primary-deep hover:bg-mint"
                      >
                        {entry?.help ? "도움 다시 부탁하기" : "도움 받기"}
                      </Link>
                      <button
                        type="button"
                        onClick={() => choose(p.id, "sent")}
                        className="rounded-2xl bg-primary-deep px-3 py-2.5 text-[13.5px] font-bold text-white hover:brightness-110"
                      >
                        신청 완료했어요
                      </button>
                    </div>
                    <NotYetReasons programId={p.id} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[12.5px] font-bold text-ink-60">결과가 나왔어요?</p>
                    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="결과 고르기">
                      {(
                        [
                          ["waiting", "결과 대기"],
                          ["passed", "붙었어요"],
                          ["missed", "아쉽게 안 됐어요"],
                        ] as const
                      ).map(([s, label]) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => choose(p.id, s)}
                          aria-pressed={s === stage || (s === "waiting" && stage === "sent")}
                          className={`rounded-xl border px-1.5 py-2 text-[12.5px] font-semibold transition ${
                            s === stage || (s === "waiting" && stage === "sent")
                              ? "border-primary-deep bg-primary-deep text-white"
                              : "border-sage-border bg-white text-body hover:border-primary/50"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={() => choose(p.id, "prep")} className="text-[12px] font-semibold text-ink-60 underline">
                      잘못 눌렀어요. 아직 신청 전이에요
                    </button>
                  </div>
                )}

                {stage === "passed" && (
                  <p className="rounded-xl bg-mint px-3 py-2 text-[12.5px] text-ink">축하해요! 받는 방법은 기관 안내를 꼭 확인해요.</p>
                )}
                {stage === "missed" && (
                  <p className="rounded-xl bg-sos-tile px-3 py-2 text-[12.5px] text-sos-ink">
                    이번엔 아쉬워요. 해마다 다시 열리는 공고도 많아요.{" "}
                    <Link href="/programs" className="font-semibold underline underline-offset-2">
                      다른 공고 보기
                    </Link>
                  </p>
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
            「기록 지우기」는 단계·서류 체크·「신청했어요」 표시를 지워요. 저장한 공고는 목록에 남고, 빼려면 오른쪽 위
            책갈피를 눌러요.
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
