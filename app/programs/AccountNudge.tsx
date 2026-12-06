"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { categories } from "@/lib/data";
import {
  accountToDevice,
  describeAccount,
  isEmptyFilters,
  sameFilters,
  type AccountSettings,
  type ProgramFilters,
} from "@/lib/program-filter";
import { loadSettings, loadStudent } from "@/lib/student-settings";

const label = (slug: string) => categories.find((c) => c.slug === slug)?.label ?? slug;

/**
 * 공고 목록 위에서 기기 거르기와 계정 맞춤 설정을 잇는 한 줄.
 * 저절로 옮기지 않고 물어본다 (lib/student-settings.ts 맨 위 설명).
 * 로그인 안 했거나, 청소년 계정이 아니거나, 맞춤 설정 표가 아직 없으면 아무것도 안 그린다.
 */
export default function AccountNudge({
  filters,
  onApply,
}: {
  filters: ProgramFilters;
  onApply: (f: ProgramFilters) => void;
}) {
  const [account, setAccount] = useState<AccountSettings | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const student = await loadStudent();
      if (student.state !== "ok") return;
      const s = await loadSettings(student.userId);
      if (alive) setAccount(s);
    })().catch(() => {
      /* 맞춤 설정 표가 아직 없거나 인터넷이 끊겼으면 조용히 넘어간다 */
    });
    return () => {
      alive = false;
    };
  }, []);

  if (account === undefined) return null;

  const box = "flex items-center justify-between gap-3 rounded-card border border-primary/30 bg-mint/60 px-4 py-3";

  if (account === null || !account.grade) {
    if (isEmptyFilters(filters)) return null;
    return (
      <div className={box}>
        <p className="text-[12.5px] leading-relaxed text-body">
          고른 조건을 계정에 저장해 둘까요? 폰을 바꿔도 그대로예요.
        </p>
        <Link href="/alerts/settings" className="shrink-0 text-xs font-bold text-primary-deep hover:underline">
          저장하러 가기
        </Link>
      </div>
    );
  }

  const fromAccount = accountToDevice(account);
  if (sameFilters(fromAccount, filters)) {
    return (
      <Link href="/alerts" className="block text-right text-xs font-semibold text-primary-deep hover:underline">
        나에게 맞는 공고 보기 ›
      </Link>
    );
  }
  return (
    <div className={box}>
      <p className="text-[12.5px] leading-relaxed text-body">
        계정에 저장한 조건({describeAccount(account, label)})으로 볼까요?
      </p>
      <button
        type="button"
        onClick={() => onApply(fromAccount)}
        className="shrink-0 text-xs font-bold text-primary-deep hover:underline"
      >
        그 조건으로 보기
      </button>
    </div>
  );
}
