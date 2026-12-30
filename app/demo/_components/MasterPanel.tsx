"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ROLES, SCENES } from "@/lib/demo/state";
import { jumpTo, resetDemo, setMaster, useMaster } from "@/lib/demo/store";

const BTN = "min-h-11 rounded-lg border border-seed-mint px-3 text-[14px] font-semibold text-white hover:bg-dark-surface";

/**
 * 발표자용 도구. 켜기 전에는 아무것도 안 보인다.
 * 시작 화면에서는 펼쳐진 채로, 역할 화면에서는 접힌 채로 나온다.
 * 로그인·비밀번호가 없다 — 이 브라우저의 시연 상태만 바꾸고, 감춰야 할 정보를 열어 주지 않기 때문이다.
 */
export default function MasterPanel({ startOpen }: { startOpen: boolean }) {
  const on = useMaster();
  const router = useRouter();
  const [open, setOpen] = useState(startOpen);
  if (!on) return null;
  const go = (href: string, before?: () => void) => () => {
    before?.();
    setOpen(false); // 같은 주소로 가면 화면이 새로 안 그려져서 직접 접는다
    router.push(href);
  };
  return (
    <section aria-label="마스터 시연 모드" className="border-t border-dark-surface">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center justify-between text-[14px] font-bold">
        마스터 시연 모드
        <span className="text-seed-mint">{open ? "접기" : "펼치기"}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 pb-3">
          <div>
            <p className="mb-1.5 text-[13px] text-seed-mint">역할 바꾸기</p>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((r) => (
                <button key={r.id} type="button" onClick={go(r.href)} className={BTN}>
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[13px] text-seed-mint">장면으로 바로 가기</p>
            <div className="flex flex-wrap gap-2">
              {SCENES.map((x, i) => (
                <button key={x.id} type="button" data-scene={x.id} onClick={go(x.href, () => jumpTo(x.id))} className={BTN}>
                  {i + 1}. {x.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={go("/demo", resetDemo)} className={BTN}>
              처음부터 초기화
            </button>
            <button type="button" onClick={() => setMaster(false)} className={BTN}>
              마스터 모드 끄기
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
