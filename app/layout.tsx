import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import BottomNav from "@/app/_components/BottomNav";
import ChromeGate, { MainFrame } from "@/app/_components/ChromeGate";
import InAppBanner from "@/app/_components/InAppBanner";
import Logo from "@/app/_components/Logo";
import PhoneLink from "@/app/_components/PhoneLink";
import RegisterServiceWorker from "@/app/_components/RegisterServiceWorker";
import { emergencyContacts } from "@/lib/data";
import { OG_IMAGE_PATH, OG_ALT } from "@/lib/og-card";

const SITE = "https://seedon.vercel.app";
const TITLE = "씨드온 — 몰라서 못 받는 지원 찾기";
const DESC =
  "교육·심리상담·주거·생활비·진로·문화체험·공모전. 청소년이 실제로 신청할 수 있는 지원제도를 쉬운 말로 정리해뒀어요.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "씨드온 | SeedOn", template: "%s | 씨드온" },
  description: "이미 존재하지만 닿지 않는 지원을, 눈치 보지 않고 쓸 수 있게.",

  /* 카톡·문자·SNS 미리보기.
     청소년이 씨드온을 알게 되는 경로는 대개 "선생님이 카톡으로 링크를 보내주는
     것"인데, 지금까지 미리보기가 없어서 주소 한 줄만 떴다. 받는 쪽에서 이게
     뭔지 알 수 없으면 안 누른다. 그림은 lib/og-card.tsx가 그린다.

     그림 주소를 Next 기본 자리(`/opengraph-image?해시`)가 아니라 판 번호가 든
     주소(`/og/v3/card.png`)로 직접 지정한다. 카톡이 `?해시`를 무시하고 처음
     가져간 그림을 계속 쓰는 것으로 보였기 때문이다 — 내용을 두 번 바꾸고
     카카오 캐시 초기화까지 했는데 예전 그림이 계속 떴다(2026-08-16 로드 확인).
     그림을 고칠 땐 lib/og-card.tsx의 OG_VERSION을 올릴 것.

     낙인이 되지 않게 문구를 고른다 — "지원이 필요한 청소년"처럼 받는 사람을
     규정하는 말을 쓰지 않고, 무엇이 있는지만 말한다(절대규칙 1). */
  openGraph: {
    type: "website",
    siteName: "씨드온",
    locale: "ko_KR",
    title: TITLE,
    description: DESC,
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: OG_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESC,
    images: [OG_IMAGE_PATH],
  },

  /* 검색에 잡히게. 다만 관리자·로그인 화면은 robots.ts에서 따로 막는다. */
  robots: { index: true, follow: true },

  /* url·canonical을 여기(공통)에 박으면 안 된다. 모든 페이지가 자기를 "홈"이라고
     말하게 되어 두 가지가 깨진다(2026-08-16 실측):
       ① 카톡이 카드를 주소별로 캐시하는데 전부 같은 주소로 보여 하나만 남는다.
          프로그램 링크를 보내도 홈 카드가 뜨고, 주소에 ?를 붙여도 안 바뀐다
       ② 검색엔진이 38개 프로그램 페이지를 전부 홈의 복사본으로 보고 안 담는다.
          사이트맵을 만들어둔 게 무력해진다
     각 페이지가 자기 주소를 말하게 둔다. */
  // 탭·홈 화면 아이콘 — 2026.12.06 최종 로고(scripts/make-app-icons.mjs로 만든다)
  icons: {
    icon: [
      { url: "/brand/favicon.png", type: "image/png" },
      { url: "/brand/logo/seedon-appicon-final.svg", type: "image/svg+xml" },
    ],
    // 아이폰 홈 화면 아이콘. 아이폰은 투명한 모서리를 검게 칠해서, 모서리를
    // 둥글리지 않은 판을 따로 만들어 쓴다(scripts/make-app-icons.mjs).
    apple: [{ url: "/icons/apple-icon-180.png", sizes: "180x180", type: "image/png" }],
  },

  /* 아이폰에서 「홈 화면에 추가」로 열 때 앱처럼(주소창 없이) 보이게.
     안드로이드는 app/manifest.ts를 읽는다. */
  appleWebApp: {
    capable: true,
    title: "씨드온",
    statusBarStyle: "default",
  },
};

// 홈 화면에 추가했을 때 주소창·상태바에 깔리는 색 (브랜드 Dark Surface)
export const viewport = { themeColor: "#37562F" };

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard — 지금까지 globals.css에 이름만 적혀 있고 실제로 불러오는 코드가
            없어서, 이 글꼴이 깔려 있지 않은 기기(=대부분의 안드로이드·윈도우)에서는
            맑은 고딕 같은 시스템 기본 글꼴로 떨어지고 있었다. 한글 서비스는 글꼴이
            인상의 절반이라 실제로 불러오도록 고친다.
            dynamic-subset은 화면에 쓰인 글자만 잘라서 받아 가벼운 판본이다. */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      {/* overflow-x-hidden: 홈 히어로의 full-bleed(w-screen)가 스크롤바 폭만큼 넘치는 것 방지 */}
      <body className="antialiased min-h-screen overflow-x-hidden bg-sage text-body">
        {/* /start(광고 랜딩페이지)에서는 머리·꼬리·아래 메뉴를 숨긴다 — ChromeGate.tsx 설명 */}
        <ChromeGate>
        <header className="bg-seed-950">
          <div className="mx-auto max-w-5xl px-4 py-3 flex items-center justify-between">
            <Link href="/" aria-label="씨드온 홈">
              <Logo tone="dark" height={30} />
            </Link>
            <Link href="/tip" className="text-xs font-semibold text-seed-mint hover:text-white">
              제보하기
            </Link>
          </div>
        </header>
        </ChromeGate>

        <ChromeGate>
          <InAppBanner />
        </ChromeGate>
        <MainFrame>{children}</MainFrame>

        <ChromeGate>
        <footer className="bg-seed-950 text-seed-mint mt-8 pb-24">
          <div className="mx-auto max-w-5xl px-4 pt-8 pb-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-6">
              <div>
                <Logo tone="dark" height={26} className="mb-2" />
                <p className="text-[11px] leading-relaxed text-seed-mint/70 max-w-[28ch]">
                  이미 존재하지만 닿지 않는 지원을, 눈치 보지 않고 쓸 수 있게.
                </p>
              </div>
              <div>
                <h2 className="text-white text-[11px] font-bold mb-2">둘러보기</h2>
                <ul className="flex flex-col gap-1.5 text-[11px]">
                  <li><Link href="/programs" className="hover:text-white">전체 프로그램</Link></li>
                  {/* 아래 탭을 홈·공고·내 정보 셋으로 줄이면서(이슈 #118) 탭에서 빠진
                      맞춤 추천도 여기서는 계속 갈 수 있게 둔다. */}
                  <li><Link href="/recommend" className="hover:text-white">맞춤 추천</Link></li>
                  <li><Link href="/bookmarks" className="hover:text-white">북마크</Link></li>
                  <li><Link href="/notifications" className="hover:text-white">맞춤 알림</Link></li>
                  <li><Link href="/tip" className="hover:text-white">제보하기</Link></li>
                  <li><Link href="/teacher" className="hover:text-white">선생님 화면</Link></li>
                  <li><Link href="/report" className="hover:text-white">기관용 보고서</Link></li>
                </ul>
              </div>
              <div>
                <h2 className="text-white text-[11px] font-bold mb-2">긴급 연락</h2>
                {/* 목록을 여기 직접 적어두면 반드시 어긋난다 — 실제로 푸터에만
                    여성긴급전화(1366)가 빠져 3개만 보이고 있었다. lib/data.ts
                    한 곳에서 가져온다. */}
                <ul className="flex flex-col gap-1.5 text-[11px]">
                  {emergencyContacts.map((c) => (
                    <li key={c.number}>
                      <PhoneLink number={c.number} className="hover:text-white">
                        {c.short} {c.number}
                      </PhoneLink>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-7 pt-4 border-t border-white/10 flex justify-between gap-3 flex-wrap text-[10.5px] text-seed-mint/60">
              <span>© 2026 씨드온 · 광고 없이 등록순으로</span>
              <Link href="/admin" className="hover:text-white">관리자</Link>
            </div>
          </div>
        </footer>

        <BottomNav />
        </ChromeGate>

        <RegisterServiceWorker />
      </body>
    </html>
  );
}
