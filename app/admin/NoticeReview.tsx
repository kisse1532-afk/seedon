import { approveNoticeCard, rejectNoticeCard } from "./actions";
import type { fetchNoticesAwaitingReview } from "@/lib/queries-admin";

type Item = Awaited<ReturnType<typeof fetchNoticesAwaitingReview>>[number];

/**
 * 선생님이 보낸 공고 — 운영자가 원문과 맞춰 보고 게시한다 (시범 동안, 2026.12.06 대표 결정).
 * 여기서 「게시」를 누르기 전에는 학생에게 보이지 않는다(programs는 'published'만 공개).
 */
export default function NoticeReview({ items }: { items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-neutral-500">
        선생님이 보낸 공고 — 확인 기다림 ({items.length})
      </h2>
      <p className="text-xs text-neutral-500">
        원문과 날짜·금액·링크·전화번호를 맞춰 본 뒤 「확인했어요, 게시」를 눌러주세요. 누르기 전에는 학생에게 보이지 않아요.
      </p>
      <div className="space-y-3">
        {items.map((n) => (
          <div key={n.id} className="rounded-2xl border border-amber-200 bg-white p-4 space-y-3">
            <div>
              <p className="font-medium text-sm">{n.title}</p>
              <p className="text-xs text-neutral-400">{n.org}</p>
            </div>
            <dl className="space-y-2 text-xs text-neutral-700">
              <Row label="무엇을 해주나" value={n.description} />
              <Row label="누가 신청할 수 있나" value={n.who_text} />
              <Row label="신청 방법" value={n.apply_method} />
              <Row label="마감" value={n.apply_deadline ?? n.enrollment_status} />
              <Row label="전화" value={n.phone} />
              <Row label="링크" value={n.link} />
            </dl>
            <details className="rounded-xl bg-neutral-50 p-3 text-xs">
              <summary className="cursor-pointer font-medium text-neutral-600">원문 보기</summary>
              {n.sourcePurged ? (
                <p className="mt-2 text-neutral-500">30일이 지나 원문을 지웠어요. 공식 링크로 확인해주세요.</p>
              ) : (
                <>
                  {n.sourceText && (
                    <p className="mt-2 whitespace-pre-wrap text-neutral-600">{n.sourceText}</p>
                  )}
                  {n.fileUrl && (
                    <a href={n.fileUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sky-600 hover:underline">
                      올린 파일(PDF·사진) 열기 (10분 동안 열려요)
                    </a>
                  )}
                  {!n.sourceText && !n.fileUrl && <p className="mt-2 text-neutral-500">남은 원문이 없어요.</p>}
                </>
              )}
            </details>
            <div className="flex items-center gap-2">
              <form action={approveNoticeCard} className="flex-1">
                <input type="hidden" name="id" value={n.id} />
                <button className="w-full rounded-full bg-emerald-600 py-2 text-xs font-bold text-white hover:brightness-110">
                  확인했어요, 게시
                </button>
              </form>
              <a href={`/admin/programs/${n.id}/edit`} className="text-xs text-neutral-500 hover:text-emerald-600 px-2">
                고치기
              </a>
              <form action={rejectNoticeCard}>
                <input type="hidden" name="id" value={n.id} />
                <button className="text-xs text-neutral-400 hover:text-red-500 px-2">게시 안 함</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-neutral-400">{label}</dt>
      <dd className="whitespace-pre-wrap break-words">{value}</dd>
    </div>
  );
}
