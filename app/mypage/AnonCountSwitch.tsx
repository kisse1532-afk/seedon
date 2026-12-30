"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { SWITCH_TEXT, anonCountOn } from "@/lib/metrics";
import { readAnonCountRaw, setAnonCount, subscribeAnonCount } from "@/lib/metrics-client";
import { supabase } from "@/lib/supabase";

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
 * 2026-12-16까지는 공고 화면의 「신청했어요」 아래에 있었는데, 신청과 상관없는 설정이라 여기로 옮겼다.
 * 공고 화면의 「공고를 본 기록」(TrackPageView)은 이 스위치와 따로라, 문구도 그만큼만 말한다
 * (검사 #126 P1 — lib/metrics.ts SWITCH_TEXT).
 */
export default function AnonCountSwitch() {
  const raw = useSyncExternalStore(subscribeAnonCount, readAnonCountRaw, () => null);
  const on = anonCountOn(raw);
  const loggedIn = useLoggedIn();
  if (!loggedIn) return null;
  return (
    <div className="flex items-start justify-between gap-3 p-4">
      <div>
        <p className="text-body">숫자 보태기</p>
        <p className="mt-0.5 text-xs leading-relaxed text-meta">{on ? SWITCH_TEXT.on : SWITCH_TEXT.off}</p>
      </div>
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
