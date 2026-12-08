"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { mergeLocalBookmarksIntoAccount } from "@/lib/bookmarks";
import { flushPendingConsent, loadMyProfile } from "@/lib/consent";
import { nextButtonLabel, resolveAfterLogin, takeNext } from "@/lib/next-destination";

export default function LoginCompletePage() {
  const [movedCount, setMovedCount] = useState(0);
  // 어디로 보낼지 정해지기 전에는 버튼을 그리지 않는다. 먼저 마이페이지 버튼을 그렸다가
  // 바뀌면, 빨리 누른 학생은 엉뚱한 곳으로 간다.
  const [next, setNext] = useState<string | null>(null);

  /* 로그인 전에 저장해둔 관심 프로그램을 계정으로 옮긴다.
     이게 없으면 "로그인했더니 저장해둔 게 사라졌다"가 되고, 청소년 입장에서는
     로그인 때문에 잃어버린 것이라 다시 안 쓰게 된다. */
  useEffect(() => {
    let alive = true;
    (async () => {
      const before = (() => {
        try {
          const raw = localStorage.getItem("seedon_bookmarks");
          return raw ? (JSON.parse(raw) as string[]).length : 0;
        } catch {
          return 0;
        }
      })();
      mergeLocalBookmarksIntoAccount();
      flushPendingConsent();
      // 원래 가려던 곳이 있으면 거기로. 없으면 막 가입한 학생은 학년·지역 고르기로 (2026-12-08 한 흐름).
      // 선생님·보호자 계정이 학생 전용 화면을 기억해 뒀으면 계정 유형 기본 화면으로 (검사 #130 P2).
      const saved = takeNext("");
      const profile = await loadMyProfile().catch(() => null);
      const dest = resolveAfterLogin(saved, profile?.role, true);
      if (!alive) return;
      setMovedCount(before);
      setNext(dest);
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="max-w-sm mx-auto text-center py-20 space-y-5">
      <div className="w-16 h-16 rounded-full bg-primary mx-auto flex items-center justify-center text-white text-2xl">✓</div>
      <div>
        <h1 className="text-lg font-semibold">가입이 끝났어요!</h1>
        <p className="text-sm text-ink-60 mt-1">
          {next === "/alerts/settings"
            ? "이제 학년과 사는 곳을 고르면, 나한테 맞는 공고만 골라 보여드려요."
            : "이제 씨드온을 시작할 준비가 됐어요."}
        </p>
        {movedCount > 0 && (
          <p className="mt-2 text-xs text-primary-deep">
            저장해둔 관심 프로그램 {movedCount}개도 그대로 옮겨놨어요.
          </p>
        )}
      </div>
      {next ? (
        <Link
          href={next}
          className="inline-block w-full rounded-full bg-primary-deep text-white text-sm font-medium py-3 hover:brightness-110"
        >
          {nextButtonLabel(next)}
        </Link>
      ) : (
        <p className="py-3 text-sm text-meta">잠깐만요…</p>
      )}
      <Link href="/programs" className="block text-xs text-meta hover:text-body">
        나중에 할게요 · 공고 먼저 볼래요
      </Link>
    </div>
  );
}
