"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/* 아래 탭.
   2026-12 디자인 다듬기(이슈 #118): 다섯 칸(홈·커뮤니티·맞춤추천·북마크·마이)을
   세 칸(홈·공고·내 정보)으로 줄였다. 학생이 실제로 오가는 길이 "공고 보기 → 내 정보"라서
   (2026-12-06 학생 먼저 흐름) 그 둘을 바로 누를 수 있게 하고, 나머지는 화면 맨 아래
   「둘러보기」와 내 정보 화면에서 계속 갈 수 있다. 새 기능은 만들지 않았다 — 셋 다 원래
   있던 화면이다.
   2026-12-16: 예전 커뮤니티 자리에 「맞춤 알림」(/notifications)을 넣어 네 칸이 됐다. */
const ITEMS = [
  {
    href: "/",
    label: "홈",
    match: (p: string) => p === "/",
    icon: <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1v-8.5Z" />,
  },
  {
    href: "/programs",
    label: "공고",
    // 공고 상세(/apply/…)를 보는 중에도 「공고」 칸에 불이 들어와 있게
    match: (p: string) => p.startsWith("/programs") || p.startsWith("/apply") || p.startsWith("/category"),
    icon: (
      <>
        <rect x="4.5" y="4" width="15" height="16" rx="3" />
        <path d="M8.5 9h7M8.5 12.5h7M8.5 16h4" />
      </>
    ),
  },
  {
    href: "/notifications",
    label: "맞춤 알림",
    match: (p: string) => p.startsWith("/notifications") || p.startsWith("/alerts"),
    icon: (
      <>
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15l1.5-2Z" />
        <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
      </>
    ),
  },
  {
    href: "/mypage",
    label: "내 정보",
    match: (p: string) => p.startsWith("/mypage"),
    icon: (
      <>
        <circle cx="12" cy="8.5" r="3.6" />
        <path d="M4.8 20c0-4 3.3-6.4 7.2-6.4s7.2 2.4 7.2 6.4" />
      </>
    ),
  },
];

export default function BottomNav() {
  const pathname = usePathname() ?? "";

  return (
    <nav
      aria-label="아래 메뉴"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-sage-line bg-white/95 backdrop-blur"
    >
      <div className="mx-auto grid max-w-md grid-cols-4 px-2 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
        {ITEMS.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center gap-1 py-1 text-[11.5px] font-semibold ${
                active ? "text-primary-deep" : "text-meta hover:text-ink"
              }`}
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${
                  active ? "bg-primary-deep text-white" : ""
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-[22px] w-[22px]"
                  aria-hidden
                >
                  {item.icon}
                </svg>
              </span>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
