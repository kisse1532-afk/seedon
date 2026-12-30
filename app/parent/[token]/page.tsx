import type { Metadata } from "next";
import { fetchProgram } from "@/lib/queries";
import { docsFor } from "@/lib/program-docs";
import { SHARE_TEXT, SHARE_TITLE } from "@/lib/parent-request";
import { readParentLink } from "@/lib/parent-request-server";
import { SAFE_CATEGORY_LABEL, safeTitle } from "@/lib/safe-titles";
import ParentDocsView, { EndedLink } from "../ParentDocsView";

/**
 * 부모님 서류 부탁 화면 (2026-12-10 시안). 아이가 보낸 링크로 연다 — 로그인·앱 설치 없음.
 *
 * - 링크 글자는 해시로만 찾는다(lib/parent-request-server.ts). 없거나 끝났거나 꺼졌으면
 *   어떤 공고였는지 말하지 않고 「끝난 링크」만 보여 준다.
 * - 카톡 미리보기·검색에 공고 이름이 나가지 않게 제목·설명을 고정하고, 검색엔진에 안 잡히게 막는다.
 * - 이 주소(링크 글자)가 바깥 사이트로 새지 않게 referrer를 보내지 않는다.
 */

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: SHARE_TITLE,
  description: SHARE_TEXT,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  openGraph: { title: SHARE_TITLE, description: SHARE_TEXT },
};

export default async function ParentLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await readParentLink(token);
  if (!link || link.state !== "active") return <EndedLink />;

  const program = await fetchProgram(link.programId);
  const docs = docsFor(link.programId);
  const items = (docs?.items ?? []).filter((i) => link.docKeys.includes(i.key));
  if (!program || items.length === 0) return <EndedLink />;

  const name = safeTitle(program);
  return (
    <ParentDocsView
      safeName={name}
      safeCategory={SAFE_CATEGORY_LABEL[program.category] ?? null}
      org={name ? program.org : null}
      items={items}
      doneKeys={link.doneKeys}
      programLink={program.link ?? null}
      expiresAt={link.expiresAt}
      token={token}
    />
  );
}
