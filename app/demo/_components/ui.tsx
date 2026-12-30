"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DEMO_LABEL } from "@/lib/demo/program";

const BASE = "inline-flex min-h-12 items-center justify-center rounded-control px-5 py-2.5 text-center text-[16px] font-bold transition-colors";
const LOOK = {
  /** 화면에서 지금 할 일 하나 — 한 화면에 하나만 쓴다 */
  cta: "bg-cta text-ink hover:brightness-95",
  plain: "border border-primary-deep bg-white text-primary-deep hover:bg-mint",
} as const;
const OFF = "cursor-not-allowed bg-sage-line text-ink-60";

export function Btn({
  look = "plain",
  href,
  onClick,
  disabled = false,
  className = "",
  children,
}: {
  look?: keyof typeof LOOK;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const cls = `${BASE} ${disabled ? OFF : LOOK[look]} ${className}`;
  // 브라우저 검수에서 주 버튼이 화면당 하나인지 세는 표시
  const mark = look === "cta" ? { "data-cta": "" } : {};
  if (href)
    return (
      <Link href={href} onClick={onClick} className={cls} {...mark}>
        {children}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls} {...mark}>
      {children}
    </button>
  );
}

/** 글자로 된 작은 버튼 */
export const TextBtn = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="mt-2 min-h-11 font-semibold text-primary-deep underline underline-offset-4">
    {children}
  </button>
);

export const Card = ({ children, className = "bg-white" }: { children: ReactNode; className?: string }) => (
  <section className={`rounded-card border border-sage-border p-5 ${className}`}>{children}</section>
);
export const H1 = ({ children }: { children: ReactNode }) => <h1 className="text-[24px] font-extrabold leading-snug text-ink">{children}</h1>;
export const H2 = ({ children }: { children: ReactNode }) => <h2 className="text-[18px] font-extrabold leading-snug text-ink">{children}</h2>;

export const DemoBadge = ({ dark = false }: { dark?: boolean }) => (
  <span className={`inline-block whitespace-nowrap rounded-md border px-2 py-0.5 text-[13px] font-bold ${dark ? "border-seed-mint text-white" : "border-primary-deep bg-white text-primary-deep"}`}>
    {DEMO_LABEL}
  </span>
);

export const Chip = ({ on, children }: { on: boolean; children: ReactNode }) => (
  <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-bold ${on ? "bg-mint text-primary-deep" : "bg-sage-line text-ink-60"}`}>{children}</span>
);

/** 큰 체크 줄 — 줄 전체가 눌린다 */
export function CheckRow({ checked, onChange, title, body, disabled = false }: { checked: boolean; onChange: (on: boolean) => void; title: string; body?: string; disabled?: boolean }) {
  return (
    <label className={`flex min-h-12 gap-3 rounded-control border p-3.5 ${checked ? "border-primary-deep bg-mint" : "border-sage-border bg-white"} ${disabled ? "" : "cursor-pointer"}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary-deep" />
      <span>
        <span className="block font-bold text-ink">{title}</span>
        {body && <span className="mt-0.5 block">{body}</span>}
      </span>
    </label>
  );
}

/** 접어 두는 안내 */
export const Fold = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="rounded-card border border-sage-border bg-white">
    <summary className="min-h-12 cursor-pointer px-5 py-3.5 font-bold text-ink">{title}</summary>
    <div className="border-t border-sage-line px-5 py-4">{children}</div>
  </details>
);

export function CopyButton({ text, label, look }: { text: string; label: string; look?: keyof typeof LOOK }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("복사했어요");
    } catch {
      setNote("복사가 안 돼요. 글을 길게 눌러 복사해 주세요");
    }
    setTimeout(() => setNote(""), 2500);
  }
  return (
    <div className="flex flex-col gap-1">
      <Btn look={look} onClick={copy}>
        {label}
      </Btn>
      <span role="status" className="text-center text-[13px] font-semibold text-primary-deep">
        {note}
      </span>
    </div>
  );
}

/** 다른 사람에게 보낼 주소: 주소를 눈으로 볼 수 있게 두고 복사 버튼을 붙인다 */
export function LinkBox({ path, label, look }: { path: string; label: string; look?: keyof typeof LOOK }) {
  const url = `${window.location.origin}${path}`;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <p data-testid="share-url" className="break-all rounded-control bg-cream px-3 py-2.5 text-[14px] text-ink">
        {url}
      </p>
      <CopyButton text={url} label={label} look={look} />
    </div>
  );
}
