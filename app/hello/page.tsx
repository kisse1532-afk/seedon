import type { Metadata } from "next";
import Link from "next/link";
import { SeedonSymbol } from "@/app/_components/Logo";

/**
 * /hello — 처음 온 학생에게 "씨드온이 뭐예요?"를 한 화면으로 (2026-12-06 학생 먼저 흐름).
 *
 * 선생님이 보내 준 링크·QR로 처음 들어온 학생이 읽고 바로 공고 목록으로 가게 한다.
 * 길게 설명하지 않는다 — 세 줄 읽고 버튼 하나 누르면 끝.
 */

export const metadata: Metadata = {
  title: "씨드온이 뭐예요?",
  description: "장학금·멘토링·진로체험처럼 이미 있는 지원 공고를 모아서 쉬운 말로 알려 주는 곳이에요.",
  alternates: { canonical: "/hello" },
};

const POINTS = [
  {
    title: "흩어진 공고를 모아요",
    body: "장학금·멘토링·진로체험·공모전처럼 청소년이 신청할 수 있는 공고를 한곳에 모았어요.",
  },
  {
    title: "어려운 말을 쉬운 말로 바꿔요",
    body: "공고에 적힌 딱딱한 말을 \"누가, 언제까지, 어떻게\"로 풀어서 보여줘요.",
  },
  {
    title: "신청은 공식 페이지에서 해요",
    body: "씨드온은 길만 알려줘요. 버튼을 누르면 그 기관의 공식 페이지로 가요.",
  },
];

export default function HelloPage() {
  return (
    <div className="mx-auto max-w-md space-y-7 pt-2">
      <div className="space-y-3">
        <SeedonSymbol height={30} />
        <h1 className="text-[28px] font-extrabold leading-[1.25] tracking-[-0.02em] text-ink">
          몰라서 못 받던 지원,
          <br />
          <span className="text-primary-deep">여기서 찾아요</span>
        </h1>
        <p className="text-[15px] leading-relaxed text-ink-60">
          씨드온은 이미 있는 청소년 지원 공고를 모아서 쉬운 말로 알려주는 곳이에요.
        </p>
      </div>

      <ol className="space-y-3">
        {POINTS.map((p, i) => (
          <li key={p.title} className="flex gap-3.5 rounded-card bg-white p-4 shadow-card">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-mint text-[13px] font-extrabold text-primary-deep">
              {i + 1}
            </span>
            <span>
              <b className="block text-[15.5px] font-bold text-ink">{p.title}</b>
              <span className="mt-1 block text-[13.5px] leading-relaxed text-ink-60">{p.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <p className="rounded-card bg-mint px-4 py-3.5 text-[13px] leading-relaxed text-ink-60">
        돈이 들지 않고, 로그인 안 해도 다 볼 수 있어요. 소득 금액과 증명서는 받지 않아요. 교육급여 여부는
        본인만 보는 선택 항목이에요.
        만 14살 이상 청소년을 위해 만들었어요.
      </p>

      <div className="space-y-2.5">
        <Link
          href="/programs"
          className="block rounded-2xl bg-primary-deep px-4 py-4 text-center text-[16px] font-bold text-white shadow-card transition hover:brightness-110"
        >
          공고 보러 가기 →
        </Link>
        {/* 2026-12-08 한 흐름: 소개 → 가입 → 학년·지역 고르기로 이어지는 길. 예전엔 이 화면에
            가입하는 길이 없어서, 맞춤 목록을 쓰려면 아래 탭을 뒤져 「내 정보」까지 가야 했다.
            가입한 학생은 끝나면 바로 학년·지역 고르기로 간다(lib/next-destination.ts). */}
        <Link
          href="/login"
          className="block rounded-2xl border border-primary-deep/40 bg-white px-4 py-3.5 text-center text-[14px] font-semibold text-primary-deep transition hover:bg-mint"
        >
          가입하고 내 학년에 맞는 공고만 보기
        </Link>
        <p className="px-1 text-center text-[12px] leading-relaxed text-meta">
          가입하면 학년·사는 곳을 저장해 두고 맞는 공고만 골라 볼 수 있어요. 아이디만 정하면 되고, 이메일은 안 물어봐요.
        </p>
        <Link href="/install" className="block pt-1 text-center text-[13px] font-medium text-ink-60 underline underline-offset-4 hover:text-ink">
          홈 화면에 추가하는 법 보기
        </Link>
      </div>
    </div>
  );
}
