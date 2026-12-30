import type { DocItem } from "@/lib/program-docs";
import { untilLabel } from "@/lib/parent-request";
import EcertSources from "@/app/apply/[programId]/EcertSources";
import ParentDoneList from "./ParentDoneList";

/**
 * 부모님 서류 부탁 화면 한 벌 (2026-12-10 시안). /parent/[token]과 /demo/parent가 같이 쓴다.
 *
 * 한 화면에: 어떤 공고에 필요한지(이름은 알림함과 같은 규칙으로 가림) → 떼야 할 서류 →
 * 서류마다 「어디서 떼나요」(정부24·카카오톡·네이버·토스) → 떼서 어디에 내나(공식 신청처) →
 * 「다 했어요」 표시. 부모님 이름·연락처·주민등록번호는 묻지 않고, 서류를 올리는 칸도 없다.
 */

export type ParentDocsProps = {
  /** 보여도 되는 공고 이름 — 가려야 하면 null (lib/safe-titles.ts) */
  safeName: string | null;
  /** 이름을 가릴 때 붙여도 되는 분류 (예: 「공모전·대회」) */
  safeCategory: string | null;
  /** 이름을 보일 때만 — 기관 이름도 사정을 드러낼 수 있어서 같이 가린다 */
  org: string | null;
  items: DocItem[];
  doneKeys: string[];
  programLink: string | null;
  expiresAt: string;
  /** 진짜 링크면 그 글자, 시연이면 null(누르면 화면에서만 바뀐다) */
  token: string | null;
};

export default function ParentDocsView(p: ParentDocsProps) {
  const what = p.safeName
    ? `「${p.safeName}」`
    : `아이가 신청하려는 ${p.safeCategory ? `${p.safeCategory} ` : ""}공고`;

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pt-6 pb-10">
      <section className="space-y-2 rounded-card bg-seed-900 px-5 py-5 text-white">
        <p className="text-[12px] font-semibold text-seed-mint">씨드온 · 서류 부탁</p>
        <h1 className="text-[19px] font-bold leading-snug">부모님이 떼 주셔야 하는 서류가 있어요</h1>
        <p className="text-[13px] leading-relaxed text-white/85">
          {what}에 내는 서류예요.
          {p.safeName && p.org ? ` 운영하는 곳은 ${p.org}이에요.` : ""}
          {!p.safeName && " 어떤 공고인지는 아이에게 물어봐 주세요."}
        </p>
      </section>

      <ParentDoneList
        token={p.token}
        items={p.items.map((i) => ({
          key: i.key,
          name: i.name,
          when: i.when ?? null,
          how: i.parentHow ?? i.how,
          sources: i.cert ? <EcertSources kind={i.cert} forParent /> : null,
          links: [
            ...(i.links ?? []),
            ...(i.formOnProgramPage && p.programLink ? [{ label: "양식이 있는 공고 페이지", href: p.programLink }] : []),
          ],
        }))}
        initialDone={p.doneKeys}
      />

      <section aria-labelledby="where-title" className="space-y-2.5 rounded-card border border-sage-border bg-white p-5">
        <h2 id="where-title" className="text-[15px] font-bold text-ink">
          떼서 어디에 내나요?
        </h2>
        <p className="text-[13px] leading-relaxed text-body">
          뗀 서류는 아이가 신청하는 곳에 같이 내요. 내는 방법(온라인·방문·메일)은 그 공고에 적힌 대로 해요.
        </p>
        {p.programLink ? (
          <a
            href={p.programLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center rounded-full bg-primary-deep px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:opacity-90"
          >
            신청하는 곳 공식 페이지 열기 ↗<span className="sr-only"> (새 창)</span>
          </a>
        ) : (
          <p className="text-[12.5px] text-ink-60">신청하는 곳은 아이에게 물어봐 주세요.</p>
        )}
        <p className="text-[11.5px] leading-relaxed text-ink-60">
          뗀 서류는 씨드온에 올리지 않아요. 씨드온은 서류를 받거나 보관하지 않아요.
        </p>
      </section>

      <section className="space-y-1.5 rounded-xl bg-sage px-4 py-3.5 text-[11.5px] leading-relaxed text-ink-60">
        <p className="font-semibold text-body">{untilLabel(p.expiresAt)} · 아이가 언제든 끌 수 있어요</p>
        <p>
          씨드온은 청소년이 받을 수 있는 지원을 쉬운 말로 알려주는 곳이에요. 이 링크는 아이가 직접 만들어 보냈어요.
          부모님 이름·연락처·주민등록번호는 묻지 않아요.
        </p>
      </section>
    </div>
  );
}

/** 없거나 끝났거나 꺼진 링크 — 어떤 공고였는지 말하지 않는다 */
export function EndedLink() {
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 pt-10 pb-10">
      <section className="space-y-2.5 rounded-card border border-sage-border bg-white p-6 text-center">
        <p className="text-[28px]" aria-hidden>
          🌱
        </p>
        <h1 className="text-[17px] font-bold text-ink">이 링크는 끝났어요</h1>
        <p className="text-[13px] leading-relaxed text-body">
          서류 부탁 링크는 14일이 지나거나 아이가 끄면 끝나요. 아직 서류가 필요하면 아이에게 새 링크를 부탁해 주세요.
        </p>
      </section>
    </div>
  );
}
