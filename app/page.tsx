import type { Metadata } from "next";
import Link from "next/link";
import { categories } from "@/lib/data";
import PhoneLink from "@/app/_components/PhoneLink";
import ProgramRow from "@/app/_components/ProgramRow";
import { fetchPublishedPrograms } from "@/lib/queries";
import { groupPrograms, todayKST } from "@/lib/program-filter";
import { pickHomePrograms } from "@/lib/home-picks";
import { OG_IMAGE_PATH, OG_ALT } from "@/lib/og-card";

// 홈은 매 요청마다 DB를 다시 읽는다. 이게 없으면 빌드 시점 데이터로 고정되어,
// 리서치팀이 프로그램을 등록해도 재배포 전까지 카테고리 개수·목록이 안 바뀐다.
export const dynamic = "force-dynamic";

/* 주소는 페이지마다 자기 것을 말한다(공통 설정에 박으면 모든 페이지가 홈이 된다 —
   layout.tsx 설명 참고).

   ⚠️ openGraph는 여기 적으면 공통 설정의 openGraph를 통째로 덮어쓴다(합쳐지지
   않는다). 처음엔 url만 적었다가 카톡 카드 제목·설명이 옛 기본값으로 돌아갔다
   (2026-08-16 로드 지적). 그래서 카드에 나갈 내용을 여기 다 적는다.
   문구를 고칠 땐 layout.tsx의 TITLE·DESC와 같이 고칠 것. */
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: "씨드온",
    locale: "ko_KR",
    url: "/",
    title: "씨드온 — 몰라서 못 받는 지원 찾기",
    description:
      "교육·심리상담·주거·생활비·진로·문화체험·공모전. 청소년이 실제로 신청할 수 있는 지원제도를 쉬운 말로 정리해뒀어요.",
    images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630, alt: OG_ALT }],
  },
};

/* 2026-12-16 홈 정리: 일곱 구역·카드 20여 장이던 화면을 검색 → 분야 → 대표 공고 3건 → 전화 한 줄로
   줄였다. 공고를 숨긴 게 아니라 나머지는 「전체 공고 보기」로 모았다. 글자 크기는 안내문과 같이
   22·17·15·13 네 가지만 쓴다. */
export default async function HomePage() {
  // 공고 목록(/programs)과 같은 기준으로 나눈다. 그래야 여기서 말한 개수와 목록이 어긋나지 않는다.
  const { deadline, always } = groupPrograms(await fetchPublishedPrograms(), todayKST());
  const picks = pickHomePrograms(deadline, always);
  const openCount = deadline.length + always.length;

  return (
    <div className="mx-auto max-w-3xl space-y-7">
      <section>
        <h1 className="text-[22px] font-extrabold leading-[1.3] tracking-[-0.02em] text-ink">
          어떤 지원을 찾고 있어요?
        </h1>
        <form
          action="/search"
          className="mt-3 flex h-14 items-center gap-2 rounded-2xl border border-sage-border bg-white p-2 pl-4 focus-within:border-primary-deep"
        >
          <input
            type="text"
            name="q"
            placeholder="예: 학원비가 필요해요"
            aria-label="지원 프로그램 검색"
            className="min-w-0 flex-1 bg-transparent text-[15px] text-body focus:outline-none placeholder:text-meta"
          />
          <button
            type="submit"
            className="h-full shrink-0 rounded-xl bg-primary-deep px-5 text-[15px] font-bold text-white transition hover:brightness-110"
          >
            찾기
          </button>
        </form>

        {/* 분야 — 폰에서는 옆으로 밀어 본다. 화면 끝까지 이어지게 해서 더 있다는 게 보이게 한다 */}
        <nav
          aria-label="분야"
          className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/category/${c.slug}`}
              className="shrink-0 rounded-full border border-sage-border bg-white px-3.5 py-2 text-[13px] font-semibold text-body transition hover:border-primary-deep hover:text-primary-deep"
            >
              {c.label}
            </Link>
          ))}
        </nav>
      </section>

      <section>
        <h2 className="text-[17px] font-bold text-ink">지금 열려 있어요</h2>
        {picks.length === 0 ? (
          <p className="mt-3 text-[15px] text-ink-60">공고를 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.</p>
        ) : (
          <div className="mt-3 space-y-3">
            {picks.map((p) => (
              <ProgramRow key={p.id} program={p} simple />
            ))}
          </div>
        )}
        <Link
          href="/programs"
          className="mt-3 block rounded-2xl border border-primary-deep px-4 py-3.5 text-center text-[15px] font-bold text-primary-deep transition hover:bg-mint"
        >
          전체 공고 보기{openCount > 0 && ` · 지금 열린 것 ${openCount}개`}
        </Link>
      </section>

      {/* 긴급 연락은 한 줄로 줄였지만 없애지 않는다. 번호 네 개는 이름과 함께 바로 아래 꼬리말에 있다
          (lib/data.ts emergencyContacts). */}
      <section className="flex items-center justify-between gap-3 border-t border-sage-border pt-5 text-[15px]">
        <p className="text-body">
          힘들 땐 전화해도 돼요
          <span className="block text-[13px] text-meta">청소년전화 · 24시간 · 무료</span>
        </p>
        <PhoneLink
          number="1388"
          className="rounded-full border border-sos-num/50 bg-white px-4 py-2 font-bold text-sos-num hover:bg-sos-tile"
        >
          1388 전화하기
        </PhoneLink>
      </section>
    </div>
  );
}
