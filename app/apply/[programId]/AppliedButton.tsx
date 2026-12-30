"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { parseApplied, readAppliedRaw, subscribeApplied, toggleAppliedInBrowser } from "@/lib/applied-local";
import { countOnceQuietly } from "@/lib/metrics-client";

/**
 * 「신청했어요」 — 공식 페이지에서 신청을 마친 학생이 스스로 눌러 두는 표시.
 * 표시는 이 기기에만 저장한다 (lib/applied-local.ts 설명 참고).
 *
 * 2026-12-16 안내문 정리: 큰 상자 대신 주 버튼 아래의 글자 버튼 하나다. 누르면 그 자리에
 * 「내 신청 보기」가 나와서 다음 길로 이어진다.
 *
 * 조각 6(시범 지표): **로그인한 학생만**(로드 결정 2026.12.07) 「이 공고 신청 +1」, 「이 공고 열어 봄 +1」을
 * 씨드온으로 보낸다. 합계에는 누가 눌렀는지 안 남는다(lib/metrics.ts). 끄는 스위치는 「내 정보」에 있다
 * (app/mypage/AnonCountSwitch.tsx). 상세 화면마다 이 버튼이 있어서, 「열어 봄」도 여기서 센다.
 */
export default function AppliedButton({
  programId,
  canMark = true,
}: {
  programId: string;
  /** 끝난 공고나 신청 없이 쓰는 공고면 새로 누르는 버튼을 숨긴다. 전에 눌러 둔 표시는 그대로 보이고 지울 수 있다 */
  canMark?: boolean;
}) {
  const raw = useSyncExternalStore(subscribeApplied, readAppliedRaw, () => null);
  const mark = useMemo(() => parseApplied(raw).find((m) => m.id === programId), [raw, programId]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    countOnceQuietly("program_view", programId);
  }, [programId]);

  const onToggle = () => {
    const wasMarked = Boolean(mark);
    const ok = toggleAppliedInBrowser(programId);
    setFailed(!ok);
    if (ok && !wasMarked) countOnceQuietly("applied", programId);
  };

  if (mark) {
    const d = new Date(mark.at);
    return (
      <>
        <Link href="/mypage/applications" className="py-2 font-semibold text-primary-deep underline underline-offset-4">
          ✓ {d.getMonth() + 1}월 {d.getDate()}일 신청 · 내 신청 보기
        </Link>
        <button type="button" onClick={onToggle} aria-label="신청했다는 표시 지우기" className="py-2 text-meta underline underline-offset-4">
          지우기
        </button>
      </>
    );
  }

  if (!canMark) return null;

  return (
    <>
      <button type="button" onClick={onToggle} className="py-2 text-ink-60 underline underline-offset-4 hover:text-ink">
        신청을 마쳤어요
      </button>
      {failed && (
        <span className="order-last basis-full text-center text-sos-num" role="alert">
          이 브라우저에서는 저장이 안 돼요. 일반 창에서 열어 보세요.
        </span>
      )}
    </>
  );
}
