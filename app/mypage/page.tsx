"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { loadBookmarks, onBookmarksChange, clearLocalBookmarks } from "@/lib/bookmarks";
import AnonCountSwitch from "./AnonCountSwitch";
import MyInfo from "./MyInfo";
import UnreadCount from "@/app/alerts/inbox/UnreadCount";
import { SeedonSymbol } from "@/app/_components/Logo";
import { loadMyProfile } from "@/lib/consent";
import { emailToUsername } from "@/lib/username";
import { disablePush, unsubscribeThisPhoneOnly } from "@/lib/push-client";

export default function MyPage() {
  const router = useRouter();
  /** 아이디로 가입하면 내부 주소(아이디@id.seedon.app)가 들어온다.
      화면에는 아이디만 보여준다 — 청소년에게 그 주소를 보여줄 이유가 없다. */
  const [email, setEmail] = useState<string | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [profileName, setProfileName] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [adultKind, setAdultKind] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** 로그아웃 전에 이 폰의 휴대폰 알림을 서버에서 못 지웠을 때 */
  /** "server": 그냥 로그아웃 때 못 끔 · "phone": 「그래도 로그아웃」에서도 폰 구독을 못 풂 */
  const [pushOffFailed, setPushOffFailed] = useState<false | "server" | "phone">(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let alive = true;

    async function load() {
      const { data } = await supabase.auth.getUser();
      const ids = await loadBookmarks();
      const profile = await loadMyProfile();

      if (!alive) return;
      setEmail(data.user?.email ?? null);
      setProfileName(profile?.nickname ?? null);
      setRole(profile?.role ?? null);
      setAdultKind(profile?.adult_kind ?? null);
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

  async function handleLogout(force = false) {
    setLoggingOut(true);
    // 이 폰의 휴대폰 알림도 끈다 — 같은 폰으로 다른 사람이 로그인해도 앞사람 알림이 오지 않게.
    // 로그인이 살아 있을 때만 서버 줄을 지울 수 있어서 로그아웃보다 먼저 한다.
    // 서버에서 못 지웠으면 로그아웃을 멈추고 알린다(조용히 넘어가면 알림이 계속 올 수 있다, PR #125 검사 P1).
    // 폰 구독 조회·해지가 실패해도 마찬가지로 멈춘다 — 구독이 남아 계속 올 수 있다(PR #125 재검사 P1).
    if (force) {
      // 「그래도 로그아웃」: 서버 삭제를 한 번 더 해 보고, 안 되면 폰 구독만 풀어 이 폰으로는 더 오지 않게 한다.
      // 폰 구독 해지도 확인하지 못하면 로그아웃하지 않는다.
      const r = await unsubscribeThisPhoneOnly().catch(() => "failed" as const);
      if (r === "failed") {
        setPushOffFailed("phone");
        setLoggingOut(false);
        return;
      }
    } else {
      const r = await disablePush().catch(() => "failed" as const);
      if (r === "failed") {
        setPushOffFailed("server");
        setLoggingOut(false);
        return;
      }
    }
    // 세션이 끊기면 계정 목록을 다시 못 읽으므로 브라우저에 남은 복사본을 먼저 비운다.
    // 안 그러면 로그아웃했는데도 저장해둔 게 계속 보인다.
    clearLocalBookmarks();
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

      {/* 학생이 내 정보에서 제일 먼저 찾는 곳이라 맨 위로 올렸다 (2026-12-08 한 흐름 — 예전엔 알림 설정 아래에 있었다).
          선생님·보호자 계정에는 안 보인다 — 눌러도 「청소년 본인 계정에서 해요」 안내만 나온다 (검사 #130 P2). */}
      {loggedIn && role !== "adult" && (
        <Link
          href="/alerts"
          className="flex items-center justify-between rounded-2xl border border-sage-border bg-white px-4 py-4 hover:border-primary/40"
        >
          <span>
            <span className="block text-[15px] font-bold text-ink">나에게 맞는 공고</span>
            <span className="mt-0.5 block text-xs text-meta">학년·지역·관심 분야를 저장해 두면 골라 보여줘요</span>
          </span>
          <span className="text-sage-border">›</span>
        </Link>
      )}

      {/* 선생님 계정의 첫 화면 — 학교로 온 공개 모집 안내문을 올리는 곳으로 가는 길 (2026-12-09).
          올리는 건 씨드온이 초대한 선생님만이라, 눌렀을 때 초대 여부는 그 화면이 안내한다. */}
      {loggedIn && role === "adult" && adultKind === "학교 선생님" && (
        <Link
          href="/notices"
          className="flex items-center justify-between rounded-2xl border border-sage-border bg-white px-4 py-4 hover:border-primary/40"
        >
          <span>
            <span className="block text-[15px] font-bold text-ink">안내문 올리기</span>
            <span className="mt-0.5 block text-xs text-meta">학교로 온 공개 모집 안내문을 쉬운 안내로 바꿔 학생에게 알려요</span>
          </span>
          <span className="text-sage-border">›</span>
        </Link>
      )}

      {/* 「내 신청」 진행판 — 이 폰에만 저장 (2026-12-06, 로드 OK 2026-12-07) */}
      <Link
        href="/mypage/applications"
        className="flex items-center justify-between rounded-2xl border border-sage-border bg-white px-4 py-4 hover:border-primary/40"
      >
        <span>
          <span className="block text-[15px] font-bold text-ink">내 신청</span>
          <span className="mt-0.5 block text-xs text-meta">어디까지 했는지, 서류는 몇 개 챙겼는지 모아 봐요</span>
        </span>
        <span className="text-sage-border">›</span>
      </Link>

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
          <AnonCountSwitch />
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
            <div>
              <button
                onClick={() => handleLogout()}
                disabled={loggingOut}
                className="w-full p-4 flex items-center justify-between text-body hover:text-primary-deep disabled:opacity-60"
              >
                <span>{loggingOut ? "로그아웃하는 중…" : "로그아웃"}</span>
                <span className="text-sage-border">›</span>
              </button>
              {pushOffFailed === "phone" && (
                <div className="space-y-2 px-4 pb-4 text-xs leading-relaxed text-body">
                  <p className="font-bold text-primary-deep">
                    이 폰의 휴대폰 알림을 끄지 못했어요. 로그아웃하면 알림이 계속 올 수 있어서 멈췄어요.
                  </p>
                  <button
                    onClick={() => handleLogout(true)}
                    disabled={loggingOut}
                    className="font-bold text-primary-deep underline disabled:opacity-60"
                  >
                    다시 시도하기
                  </button>
                  <p className="text-meta">
                    계속 안 되면 휴대폰 <b>설정 → 알림</b>에서 씨드온(또는 쓰는 브라우저)을 끈 다음 다시 시도해 주세요.
                  </p>
                </div>
              )}
              {pushOffFailed === "server" && (
                <div className="space-y-2 px-4 pb-4 text-xs leading-relaxed text-body">
                  <p className="font-bold text-primary-deep">
                    이 폰의 휴대폰 알림을 끄지 못해서 로그아웃을 멈췄어요. 인터넷 연결을 확인하고 로그아웃을 다시 눌러 주세요.
                  </p>
                  <button
                    onClick={() => handleLogout(true)}
                    disabled={loggingOut}
                    className="font-bold text-meta underline disabled:opacity-60"
                  >
                    그래도 로그아웃하기
                  </button>
                  <p className="text-meta">
                    그래도 로그아웃하면 이 폰으로는 알림이 더 오지 않아요. 서버에 남은 주소는 다음에 알림을 보낼 때 지워져요.
                  </p>
                </div>
              )}
            </div>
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
