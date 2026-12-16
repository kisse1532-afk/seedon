"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { TEACHER_ROLES, TEACHER_ROLE_LABEL, type TeacherRole } from "@/lib/pilot/rules";

export default function JoinForm({ demoCode, live }: { demoCode: string; live: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [role, setRole] = useState<TeacherRole | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (!role) return setError("맡은 역할을 골라 주세요.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/pilot/teacher-session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, role }),
    }).catch(() => null);
    const data = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(data?.error ?? "들어가지 못했어요. 인터넷 연결을 확인해 주세요.");
    router.refresh();
  }

  return (
    <form onSubmit={join} className="mx-auto max-w-md space-y-5 rounded-card border border-sage-border bg-white p-5">
      <div>
        <h1 className="text-[22px] font-extrabold tracking-[-0.02em] text-ink">10초면 들어와요</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink-60">가입·이름·전화번호 없이 학교 초대 코드와 역할만 있으면 돼요.</p>
      </div>
      <label className="block space-y-1.5">
        <span className="text-[13px] font-bold text-ink">학교 초대 코드</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder={live ? "학교 담당자에게 받아요" : demoCode}
          className="w-full rounded-control border border-sage-border px-4 py-3 text-[17px] font-bold tracking-wider text-ink focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
      </label>
      <button
        type="button"
        onClick={() => {
          setCode(demoCode);
          setRole(role ?? "homeroom");
        }}
        className="flex w-full items-center justify-between rounded-xl bg-sos-tile px-3.5 py-2.5 text-left text-[13px] text-sos-ink ring-1 ring-sos-line"
      >
        <span>
          처음이라면 시연용 코드 <b>{demoCode}</b>로 둘러보세요
        </span>
        <span className="font-bold underline">채우기</span>
      </button>
      <fieldset>
        <legend className="mb-2 text-[13px] font-bold text-ink">맡은 역할</legend>
        <div className="grid grid-cols-2 gap-2">
          {TEACHER_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === role}
              onClick={() => setRole(r)}
              className={`rounded-xl border px-3 py-2.5 text-[13.5px] font-semibold ${r === role ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body hover:border-primary/50"}`}
            >
              {TEACHER_ROLE_LABEL[r]}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-[13px] text-sos-num">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy || !code.trim()} className="w-full rounded-2xl bg-primary-deep px-4 py-3.5 text-[15px] font-bold text-white disabled:opacity-50">
        {busy ? "들어가는 중…" : "들어가기"}
      </button>
      <p className="text-[12px] leading-relaxed text-meta">같은 코드를 써도 선생님마다 자리가 따로예요. 다른 선생님에게 온 요청은 안 보여요.</p>
    </form>
  );
}
