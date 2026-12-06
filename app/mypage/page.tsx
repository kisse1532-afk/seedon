"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { loadBookmarks, onBookmarksChange, clearLocalBookmarks } from "@/lib/bookmarks";
import MyInfo from "./MyInfo";
import UnreadCount from "@/app/alerts/inbox/UnreadCount";
import { SeedonSymbol } from "@/app/_components/Logo";
import { loadMyProfile } from "@/lib/consent";
import { emailToUsername } from "@/lib/username";
import { disablePush } from "@/lib/push-client";

export default function MyPage() {
  const router = useRouter();
  /** 아이디로 가입하면 내부 주소(아이디@id.seedon.app)가 들어온다.
      화면에는 아이디만 보여준다 — 청소년에게 그 주소를 보여줄 이유가 없다. */
  const [email, setEmail] = useState<string | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;

    async function load() {
      const { data } = await supabase.auth.getUser();
      const ids = await loadBookmarks();
      const profile = await loadMyProfile();

      if (!alive) return;
      setEmail(data.user?.email ?? null);
      setProfileName(profile?.nickname ?? null);
      setBookmarkCount(ids.length);
      setLoaded(true);
    }
    load();

    // 다른 화면에서 북마크를 켜고 끄면 여기 숫자도 같이 바뀌어야 한다.
    const off = onBookmarksChange(() => {
      loadBookmarks().then((ids) => alive && setBookmarkCount(ids.length));
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  async function handleLogout() {
    // 세션이 끊기면 계정 목록을 다시 못 읽으므로 브라우저에 남은 복사본을 먼저 비운다.
    // 안 그러면 로그아웃했는데도 저장해둔 게 계속 보인다.
    clearLocalBookmarks();
    // 이 폰의 휴대폰 알림도 끈다 — 같은 폰으로 다른 사람이 로그인해도 앞사람 알림이 오지 않게.
    // 로그인이 살아 있을 때만 서버 줄을 지울 수 있어서 로그아웃보다 먼저 한다.
    await disablePush().catch(() => {});
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const loggedIn = Boolean(email);
  /* 적어준 이름이 있으면 그걸 부른다. 없을 때만 이메일 앞부분으로 대신한다 —
     아이디처럼 보이는 문자열로 부르면 자기 계정 같지가 않다(2026-08-16 로드 지적).
     이메일 주소를 통째로 띄우지는 않는다. */
  const accountId = emailToUsername(email) ?? email;
  const displayName = profileName ?? (email ? email.split("@")[0] : null);

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-3">
        {/* 🌱 이모지 자리에 우리 심볼을 쓴다. 이모지는 기기마다 그림이 달라서
            같은 화면이 안드로이드·아이폰에서 다르게 보인다(BRAND.md 로고 규칙).
            로그인 화면은 이미 고쳐져 있었는데 여기만 남아 있었다. */}
        <div className="w-14 h-14 rounded-full bg-mint flex items-center justify-center">
          {loggedIn ? (
            <SeedonSymbol height={22} />
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="h-6 w-6 text-meta"
              aria-hidden
            >
              <circle cx="12" cy="8.4" r="3.6" />
              <path d="M5.4 19.2a6.6 6.6 0 0 1 13.2 0" />
            </svg>
          )}
        </div>
        <div className="min-w-0">
          <p className="font-semibold truncate">{loggedIn ? `${displayName}님` : "게스트님"}</p>
          <p className="text-xs text-meta">
            {loggedIn ? "저장한 프로그램이 계정에 보관돼요" : "로그인하면 저장한 게 폰을 바꿔도 남아요"}
          </p>
        </div>
      </div>

      {!loggedIn && loaded && (
        <Link
          href="/login"
          className="block rounded-2xl bg-primary-deep px-5 py-4 text-center text-sm font-bold text-white hover:brightness-110"
        >
          로그인하고 시작하기
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 text-center">
        <Link href="/bookmarks" className="rounded-2xl border border-sage-border bg-white p-4 hover:border-primary/40">
          <div className="text-lg font-bold">{loaded ? bookmarkCount : "–"}</div>
          <div className="text-xs text-meta mt-1">저장한 프로그램</div>
        </Link>
        <Link href="/programs" className="rounded-2xl border border-sage-border bg-white p-4 hover:border-primary/40">
          <div className="text-lg font-bold">더보기</div>
          <div className="text-xs text-meta mt-1">전체 프로그램</div>
        </Link>
      </div>

      {/* 알림함은 로그인 안 해도 보인다 — 이 폰의 「신청했어요」·저장 공고로 계산한 알림이 있다. */}
      <Link
        href="/alerts/inbox"
        className="flex items-center justify-between rounded-2xl border border-sage-border bg-white p-4 hover:border-primary/40"
      >
        <span>
          <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
            알림함
            <UnreadCount />
          </span>
          <span className="mt-0.5 block text-xs text-meta">신청했거나 저장한 공고의 마감 3일 전에 알려줘요</span>
        </span>
        <span className="text-sage-border">›</span>
      </Link>

      <Link
        href="/mypage/notifications"
        className="flex items-center justify-between rounded-2xl border border-sage-border bg-white p-4 hover:border-primary/40"
      >
        <span>
          <span className="block text-sm font-bold text-ink">알림 설정</span>
          <span className="mt-0.5 block text-xs text-meta">휴대폰 알림 켜고 끄기 · 처음엔 꺼져 있어요</span>
        </span>
        <span className="text-sage-border">›</span>
      </Link>

      {loggedIn && (
        <Link
          href="/alerts"
          className="flex items-center justify-between rounded-2xl border border-sage-border bg-white p-4 hover:border-primary/40"
        >
          <span>
            <span className="block text-sm font-bold text-ink">나에게 맞는 공고</span>
            <span className="mt-0.5 block text-xs text-meta">학년·지역·관심 분야를 저장해 두면 골라 보여줘요</span>
          </span>
          <span className="text-sage-border">›</span>
        </Link>
      )}

      {loggedIn && <MyInfo />}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-60">계정</h2>
        <div className="rounded-2xl border border-sage-border bg-white divide-y divide-sage-line text-sm">
          {loggedIn && (
            <div className="p-4 flex items-center justify-between">
              <span className="text-meta">로그인한 계정</span>
              <span className="text-body truncate max-w-[60%]">{accountId}</span>
            </div>
          )}
          <Link href="/install" className="p-4 flex items-center justify-between text-body hover:text-primary-deep">
            <span>홈 화면에 추가해서 앱처럼 쓰기</span>
            <span className="text-sage-border">›</span>
          </Link>
          <Link href="/report" className="p-4 flex items-center justify-between text-body hover:text-primary-deep">
            <span>잘못된 정보 제보하기</span>
            <span className="text-sage-border">›</span>
          </Link>
          <Link href="/terms" className="p-4 flex items-center justify-between text-body hover:text-primary-deep">
            <span>이용약관</span>
            <span className="text-sage-border">›</span>
          </Link>
          <Link href="/privacy" className="p-4 flex items-center justify-between text-body hover:text-primary-deep">
            <span>개인정보 처리방침</span>
            <span className="text-sage-border">›</span>
          </Link>
          {loggedIn ? (
            <button
              onClick={handleLogout}
              className="w-full p-4 flex items-center justify-between text-body hover:text-primary-deep"
            >
              <span>로그아웃</span>
              <span className="text-sage-border">›</span>
            </button>
          ) : (
            <Link href="/login" className="p-4 flex items-center justify-between text-body hover:text-primary-deep">
              <span>로그인</span>
              <span className="text-sage-border">›</span>
            </Link>
          )}
        </div>
      </section>

      {/* "준비 중이에요"라고 적혀 있었는데 /recommend는 이미 만들어져 있고
          하단 탭에도 나와 있다. 안 됐다고 적어두면 되는 기능을 안 써보고 지나간다. */}
      <Link
        href="/recommend"
        className="block pt-2 text-center text-[11px] leading-relaxed text-primary-deep hover:underline"
      >
        지금 어떤 상황인지 적으면 맞춤 추천도 받아볼 수 있어요 →
      </Link>
    </div>
  );
}
