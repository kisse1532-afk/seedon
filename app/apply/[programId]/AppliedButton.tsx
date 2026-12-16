"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { parseApplied, readAppliedRaw, subscribeApplied, toggleAppliedInBrowser } from "@/lib/applied-local";
import { SWITCH_TEXT, anonCountOn } from "@/lib/metrics";
import { countOnceQuietly, readAnonCountRaw, setAnonCount, subscribeAnonCount } from "@/lib/metrics-client";
import { supabase } from "@/lib/supabase";
import NotYetReasons from "@/app/_components/NotYetReasons";
import { isDemoId } from "@/lib/pilot/demo";

/**
 * 「신청했어요」 — 공식 페이지에서 신청을 마친 학생이 스스로 눌러 두는 표시.
 * 표시는 이 기기에만 저장한다 (lib/applied-local.ts 설명 참고).
 * 공고 목록에서 이 공고 옆에 「신청했어요」가 붙어서, 어디까지 했는지 기억하기 쉽다.
 *
 * 조각 6(시범 지표): **로그인한 학생만**(로드 결정 2026.12.07) 「이 공고 신청 +1」, 「이 공고 열어 봄 +1」을
 * 씨드온으로 보낸다. 합계에는 누가 눌렀는지 안 남는다(lib/metrics.ts). 학생이 아래 스위치로 끌 수 있다.
 * 로그인 안 했으면 스위치 대신 「세지 않아요」 한 줄만 보인다.
 * 상세 화면마다 이 버튼이 있어서, 「열어 봄」도 여기서 센다(다른 파일을 덜 건드리려고).
 */
export default function AppliedButton({
  programId,
  closed = false,
  hasReopenNote = false,
}: {
  programId: string;
  closed?: boolean;
  /** 다음 모집 안내(reopen_note)가 공고에 적혀 있는지. 없으면 다음 모집을 약속하지 않는다 */
  hasReopenNote?: boolean;
}) {
  const raw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const mark = useMemo(() => parseApplied(raw).find((m) => m.id === programId), [raw, programId]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isDemoId(programId)) countOnceQuietly("program_view", programId);
  }, [programId]);

  const onToggle = () => {
    const wasMarked = Boolean(mark);
    const ok = toggleAppliedInBrowser(programId);
    setFailed(!ok);
    if (ok && !wasMarked && !isDemoId(programId)) countOnceQuietly("applied", programId);
  };

  if (mark) {
    const d = new Date(mark.at);
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-card border border-primary/40 bg-mint px-4 py-3.5">
          <p className="text-[13.5px] leading-relaxed text-ink">
            <b className="font-bold">신청했다고 표시해 뒀어요</b>
            <span className="block text-xs text-ink-60">
              {d.getMonth() + 1}월 {d.getDate()}일 · 표시는 이 폰에만 저장돼요
            </span>
          </p>
          <button type="button" onClick={onToggle} className="shrink-0 text-xs font-semibold text-ink-60 underline">
            표시 지우기
          </button>
        </div>
        {/* 「신청했어요」 다음 길 (2026-12-08 한 흐름). 누르고 나면 이 화면에서 할 일이 끝나는데,
            예전엔 진행판으로 가는 길이 서류 칸 맨 아래 작은 글씨에만 있었다(서류 칸이 없는 공고는 아예 없었다). */}
        <Link
          href="/mypage/applications"
          className="flex items-center justify-between rounded-card border border-sage-border bg-white px-4 py-3 text-[13.5px] hover:border-primary/40"
        >
          <span>
            <b className="block font-bold text-ink">내 신청에서 이어서 챙기기</b>
            <span className="block text-xs text-ink-60">결과 기다림·붙었어요처럼 어디까지 했는지 골라 둘 수 있어요</span>
          </span>
          <span className="text-sage-border" aria-hidden>
            ›
          </span>
        </Link>
        <AnonCountSwitch />
      </div>
    );
  }

  // 이번 모집이 끝난 공고: 지금 신청할 수 없으니 「신청했어요」 버튼을 안 보인다.
  // 끝나기 전에 눌러 둔 표시(위 mark)는 그대로 보이고 지울 수 있다.
  // 다음 모집을 기다리는 학생은 책갈피로 저장해 두면 내 신청에 모인다.
  if (closed) {
    return (
      <div className="space-y-1 rounded-card border border-sage-border bg-white px-4 py-3.5">
        <p className="text-[13.5px] font-bold text-ink">이번 모집은 끝났어요</p>
        {/* 다음 모집 안내가 공고에 있을 때만 다음 모집을 말한다. 마감일만 지난 공고는 다시 열릴지
            모르니 단정하지 않는다 (검사 #131 P2). */}
        <p className="text-[12.5px] leading-relaxed text-ink-60">
          {hasReopenNote
            ? "다음 모집 안내는 위 「언제까지」에 적어 뒀어요."
            : "다음에 또 모집할지는 아직 확인 못 했어요. 기관 공식 페이지에서 확인해 보세요."}{" "}
          위쪽 책갈피를 눌러 저장해 두면 「내 신청」에서 다시 찾기 쉬워요.
        </p>
        {/* 이 화면에서도 「열어 봄」을 세므로, 끄는 스위치도 같이 둔다 (검사 #131 P2) */}
        <div className="pt-1.5">
          <AnonCountSwitch />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-card border border-sage-border bg-white px-4 py-3.5">
      <p className="text-[13px] leading-relaxed text-ink-60">
        공식 페이지에서 신청을 마쳤다면 눌러 두세요. 공고 목록에서 한눈에 보여요.
      </p>
      <button
        type="button"
        onClick={onToggle}
        className="w-full rounded-2xl border-[1.5px] border-primary-deep bg-white px-4 py-3 text-[15px] font-bold text-primary-deep transition hover:bg-mint"
      >
        ✓ 신청했어요
      </button>
      <NotYetReasons programId={programId} />
      <p className="text-[11px] text-meta">표시는 이 폰에만 저장돼요.</p>
      <AnonCountSwitch />
      {failed && (
        <p className="text-[11.5px] text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 사생활 보호 모드라면 일반 창에서 열어 보세요.
        </p>
      )}
    </div>
  );
}

/** 로그인했는지. 처음엔 모름(null) */
function useLoggedIn(): boolean | null {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => alive && setLoggedIn(Boolean(data.session)))
      .catch(() => alive && setLoggedIn(false));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setLoggedIn(Boolean(session)));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return loggedIn;
}

/**
 * 「숫자 보태기」 스위치 (로그인했을 때만). 끄면 이 폰에서는 시범 지표 숫자(/api/metric)를 안 보낸다.
 * 같은 화면의 원래 있던 「공고를 본 기록」(TrackPageView)은 이 스위치와 따로라, 문구도 그만큼만 말한다
 * (검사 #126 P1 — lib/metrics.ts SWITCH_TEXT).
 */
function AnonCountSwitch() {
  const raw = useSyncExternalStore(subscribeAnonCount, readAnonCountRaw, () => null);
  const on = anonCountOn(raw);
  const loggedIn = useLoggedIn();
  if (loggedIn === null) return null;
  if (!loggedIn) return <p className="px-1 text-[11px] text-meta">{SWITCH_TEXT.loggedOut}</p>;
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-cream px-3 py-2.5">
      <p className="text-[11.5px] leading-relaxed text-meta">
        {on ? SWITCH_TEXT.on : SWITCH_TEXT.off}
      </p>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="숫자 보태기"
        onClick={() => setAnonCount(!on)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-primary-deep" : "bg-sage-border"}`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`}
        />
      </button>
    </div>
  );
}
