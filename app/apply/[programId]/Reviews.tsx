"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { loadReviews, submitReview, type Review } from "@/lib/reviews";
import { loadMyProfile } from "@/lib/consent";
import { parseApplied, readAppliedRaw, subscribeApplied } from "@/lib/applied-local";
import Fold from "./Fold";

/**
 * 이 프로그램을 해본 사람들의 한마디 + 남기는 칸.
 *
 * 남긴 글은 바로 올라가지 않는다. 그 사실을 미리 말해준다 — 썼는데 안 보이면
 * 고장난 줄 알고 다시 쓰거나, 씨드온이 지웠다고 오해한다.
 *
 * 2026-12-16 안내문 정리: 이야기가 없으면 칸을 그리지 않는다. 다만 「신청했어요」를 눌러 둔 사람에게는
 * 접힌 채로 보인다 — 그것마저 없으면 첫 이야기를 쓸 길이 아예 사라진다.
 */
export default function Reviews({ programId }: { programId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 마이페이지에 적어둔 이름을 미리 채운다. 매번 다시 적게 하면 받아둔 의미가 없다.
  const [myName, setMyName] = useState("");

  const appliedRaw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const applied = useMemo(() => parseApplied(appliedRaw).some((m) => m.id === programId), [appliedRaw, programId]);

  useEffect(() => {
    let alive = true;
    loadReviews(programId).then((r) => alive && setReviews(r));
    loadMyProfile().then((p) => alive && p?.nickname && setMyName(p.nickname));
    return () => {
      alive = false;
    };
  }, [programId]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSaving(true);
    setError(null);

    const result = await submitReview(
      programId,
      String(form.get("body") || ""),
      String(form.get("nickname") || "")
    );

    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setDone(true);
    setOpen(false);
  }

  if (reviews.length === 0 && !applied && !open && !done) return null;

  return (
    <Fold title="해본 사람들 이야기" aside={reviews.length > 0 ? `${reviews.length}개` : undefined}>
      {reviews.length > 0 && (
        <ul className="divide-y divide-sage-line">
          {reviews.map((r) => (
            <li key={r.id} className="py-3 first:pt-0">
              <p>{r.body}</p>
              <p className="mt-1 text-[13px] text-meta">
                {r.nickname || "이름 없이"} · {r.created_at.slice(0, 10)}
              </p>
            </li>
          ))}
        </ul>
      )}

      {done && (
        <p className="text-[13px] text-primary-deep">
          남겨줘서 고마워요. 씨드온이 한 번 읽어보고 올릴게요. 그래서 바로 보이지는
          않아요.
        </p>
      )}

      {!open && !done && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-[13px] font-semibold text-primary-deep underline underline-offset-2"
        >
          나도 해봤어요. 한마디 남기기
        </button>
      )}

      {open && (
        <form onSubmit={handleSubmit} className="space-y-2.5 pt-1">
          <textarea
            name="body"
            rows={4}
            required
            maxLength={500}
            placeholder="어땠는지, 신청할 때 헷갈렸던 게 있었는지 편하게 적어주세요."
            className="w-full rounded-control border border-sage-border p-3.5 text-[15px] text-body transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 placeholder:text-meta"
          />
          <input
            name="nickname"
            type="text"
            maxLength={20}
            defaultValue={myName}
            placeholder="이름 또는 닉네임 (안 적어도 돼요)"
            className="w-full rounded-control border border-sage-border px-3.5 py-2.5 text-[15px] text-body transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 placeholder:text-meta"
          />

          {/* 오류 안내 — 빨강은 브랜드 색 밖이라 긴급 안내에 쓰는 주황 계열로 통일 (제작 점검 2026.08.26) */}
          {error && (
            <p className="rounded-control bg-sos-tile px-3.5 py-2.5 text-[13px] leading-relaxed text-sos-ink">
              {error}
            </p>
          )}

          <p className="text-[13px] leading-relaxed text-meta">
            이름이나 연락처, 다니는 학교처럼 누구인지 알 수 있는 건 적지 말아주세요.
            남긴 글은 씨드온이 읽어본 뒤에 올라가요.
          </p>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-control bg-primary-deep py-2.5 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? "보내는 중..." : "남기기"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-control border border-sage-border px-4 text-[15px] font-medium text-meta transition hover:text-body"
            >
              그만두기
            </button>
          </div>
        </form>
      )}
    </Fold>
  );
}
