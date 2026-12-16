import { discardCollected, draftCollectedCard, publishCollectedCard } from "./actions";
import type { fetchCollectedForReview } from "@/lib/queries-admin";

type Item = Awaited<ReturnType<typeof fetchCollectedForReview>>[number];

const SOURCE_LABEL: Record<string, string> = {
  shsf: "신한장학재단 모집 목록",
  gwysc: "강원 청소년활동진흥센터 공지",
  gov24: "공공데이터 · 보조금24",
  bokjiro: "공공데이터 · 복지로",
  "youth-go": "공공데이터 · e청소년",
};

/** 공공데이터에서 같이 옮긴 초안 재료 (scripts/lib/public-programs.mjs plainDraft) */
type PlainDraft = { description?: string; who?: string; apply_method?: string; phone?: string; must_rewrite?: string[] };

/** 원문에서 옮긴 재료. 카드에 저절로 들어가지 않고, 「고치기」에서 보고 풀어 쓰라고 보여만 준다 */
function PlainDraftNote({ draft }: { draft: PlainDraft | null | undefined }) {
  if (!draft) return null;
  const rows = [["내용", draft.description], ["누가", draft.who], ["방법", draft.apply_method], ["문의", draft.phone]].filter(([, v]) => v);
  return (
    <details className="rounded-xl bg-neutral-50 px-3 py-2 text-xs text-neutral-700">
      <summary className="cursor-pointer font-semibold">공공데이터에서 옮긴 초안 재료</summary>
      <dl className="mt-2 space-y-1.5">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-neutral-400">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {draft.must_rewrite?.length ? <p className="mt-2 font-semibold text-orange-700">꼭 풀어 써야 하는 말: {draft.must_rewrite.join(", ")}</p> : null}
    </details>
  );
}

/**
 * 자동으로 모은 공고 — 운영자가 보고 「고치기」「게시」「버리기」.
 * 선생님 안내문과 같은 흐름: 카드는 'pending'으로 만들어지고 「게시」 전에는 학생에게 안 보인다.
 * 기본 설명([자동 수집 초안])이 그대로면 게시 버튼이 잠긴다.
 */
export default function CollectedReview({ items }: { items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-neutral-500">
        자동으로 모은 공고 — 확인 기다림 ({items.length})
      </h2>
      <p className="text-xs text-neutral-500">
        공식 기관 목록에서 제목·링크·날짜만 가져왔어요. 「고치기」에서 공고 원문을 열어 쉬운 설명·대상·신청 방법을 채운 뒤
        「게시」를 눌러주세요. 누르기 전에는 학생에게 보이지 않아요.
      </p>
      <div className="space-y-3">
        {items.map((c) => (
          <div key={c.id} className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-sm break-words">{c.title}</p>
                <p className="text-xs text-neutral-400">
                  {c.org} · {SOURCE_LABEL[c.source] ?? c.source}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  c.status === "new" ? "bg-orange-100 text-orange-700" : "bg-emerald-50 text-emerald-700"
                }`}
              >
                {c.status === "new" ? "새로 모음" : c.cardReady ? "게시 준비됨" : "고치는 중"}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs text-neutral-700">
              {(c.period_start || c.period_end) && (
                <div className="col-span-2">
                  <dt className="text-neutral-400">접수 기간 (목록에 적힌 그대로)</dt>
                  <dd>
                    {c.period_start ?? "?"} ~ {c.period_end ?? "?"}
                  </dd>
                </div>
              )}
              {c.posted_on && (
                <div>
                  <dt className="text-neutral-400">기관 게시일</dt>
                  <dd>{c.posted_on}</dd>
                </div>
              )}
            </dl>
            <PlainDraftNote draft={c.plain_draft as PlainDraft | null} />
            <a href={c.url} target="_blank" rel="noreferrer" className="inline-block text-xs text-sky-600 hover:underline break-all">
              공고 원문 열기 ↗
            </a>
            <div className="flex items-center gap-2">
              {c.status === "drafted" && (
                <form action={publishCollectedCard} className="flex-1">
                  <input type="hidden" name="id" value={c.id} />
                  <button
                    disabled={!c.cardReady}
                    className="w-full rounded-full bg-emerald-600 py-2 text-xs font-bold text-white hover:brightness-110 disabled:bg-neutral-200 disabled:text-neutral-500"
                  >
                    {c.cardReady ? "확인했어요, 게시" : "설명을 고쳐야 게시할 수 있어요"}
                  </button>
                </form>
              )}
              <form action={draftCollectedCard} className={c.status === "new" ? "flex-1" : ""}>
                <input type="hidden" name="id" value={c.id} />
                <button
                  className={
                    c.status === "new"
                      ? "w-full rounded-full bg-emerald-600 py-2 text-xs font-bold text-white hover:brightness-110"
                      : "text-xs text-neutral-500 hover:text-emerald-600 px-2"
                  }
                >
                  {c.status === "new" ? "고치기 (카드 초안 만들기)" : "고치기"}
                </button>
              </form>
              <form action={discardCollected}>
                <input type="hidden" name="id" value={c.id} />
                <button className="text-xs text-neutral-400 hover:text-red-500 px-2">버리기</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
