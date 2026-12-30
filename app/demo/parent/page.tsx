import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { fetchProgram } from "@/lib/queries";
import { docsFor } from "@/lib/program-docs";
import { expiresAtFrom } from "@/lib/parent-request";
import { SAFE_CATEGORY_LABEL, safeTitle } from "@/lib/safe-titles";
import DocChecklist from "@/app/apply/[programId]/DocChecklist";
import ParentDocsView, { EndedLink } from "@/app/parent/ParentDocsView";

/**
 * 부모님 서류 부탁 링크 시연 (2026-12-10 화면 1벌 시안 — 로드가 보고 정한다).
 *
 * DB 없이 그린다: 표(20261211_parent_doc_requests.sql)를 아직 운영 DB에 적용하지 않았고
 * PARENT_LINK_ENABLED도 꺼져 있어서, 진짜 링크(/parent/…)는 지금 「끝난 링크」만 보인다.
 * 이 화면은 같은 부품을 예시 값으로 그린다. 「다 했어요」는 화면에서만 바뀌고 저장되지 않는다.
 *
 *   ?v=student  학생: 링크를 만든 뒤 (공유·복사·끄기)
 *   ?v=new      학생: 링크를 만들기 전
 *   ?v=parent   부모님: 이름을 가리는 공고 (경기도 청소년 장학 예시)
 *   ?v=open     부모님: 이름을 보여도 되는 공고 (공모전 예시)
 *   ?v=ended    부모님: 끝났거나 꺼진 링크
 */

export const metadata: Metadata = {
  title: "부모님 서류 부탁 시연",
  robots: { index: false, follow: false },
};

const HIDDEN_ID = "gg-youth-scholar-01";
const OPEN_ID = "contest-icm-comic-01";
const VIEWS = [
  ["new", "학생 ①"],
  ["student", "학생 ②"],
  ["parent", "부모님 ①"],
  ["open", "부모님 ②"],
  ["ended", "끝난 링크"],
] as const;

export default async function DemoParentPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v: raw } = await searchParams;
  const v = VIEWS.some(([k]) => k === raw) ? raw! : "student";
  const expiresAt = expiresAtFrom(new Date());

  let body: ReactNode;
  if (v === "new" || v === "student") {
    const program = await fetchProgram(HIDDEN_ID);
    body = (
      <div className="mx-auto max-w-md px-4 pt-4 pb-10">
        <DocChecklist
          programId={HIDDEN_ID}
          programLink={program?.link ?? null}
          parentLinkOn
          parentPreview={
            v === "student"
              ? { url: "https://seedon.vercel.app/parent/예시-링크-글자-43자", expiresAt, doneCount: 0 }
              : undefined
          }
        />
      </div>
    );
  } else if (v === "ended") {
    body = <EndedLink />;
  } else {
    const id = v === "open" ? OPEN_ID : HIDDEN_ID;
    const program = await fetchProgram(id);
    const items = (docsFor(id)?.items ?? []).filter((i) => i.who.includes("parent"));
    const name = program ? safeTitle(program) : null;
    body = (
      <ParentDocsView
        safeName={name}
        safeCategory={program ? (SAFE_CATEGORY_LABEL[program.category] ?? null) : null}
        org={name && program ? program.org : null}
        items={items}
        doneKeys={v === "parent" ? [items[0]?.key ?? ""] : []}
        programLink={program?.link ?? null}
        expiresAt={expiresAt}
        token={null}
      />
    );
  }

  return (
    <>
      <nav aria-label="시연 화면 고르기" className="mx-auto flex max-w-md flex-wrap gap-1.5 px-4 pt-4">
        {VIEWS.map(([k, label]) => (
          <Link
            key={k}
            href={`/demo/parent?v=${k}`}
            aria-current={k === v ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-[12px] font-semibold ${
              k === v ? "bg-primary-deep text-white" : "border border-sage-border bg-white text-body"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <p className="mx-auto max-w-md px-4 pt-2 text-[11px] text-meta">시연용 예시예요. 누른 건 저장되지 않아요.</p>
      {body}
    </>
  );
}
