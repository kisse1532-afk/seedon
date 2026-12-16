"use client";

import { useState, useSyncExternalStore } from "react";
import { detectInstallEnv, kakaoOpenExternalUrl } from "@/lib/install-guide";
import { noSubscribe } from "@/lib/pilot/client";

/**
 * 카카오톡·인스타그램 같은 앱 안에서 열렸을 때만 나오는 띠.
 * 거기서는 홈 화면에 추가도, 휴대폰 알림도 안 되니 사파리·크롬으로 옮겨 열게 돕는다.
 */
export default function InAppBanner() {
  const env = useSyncExternalStore(noSubscribe, () => detectInstallEnv(navigator.userAgent), () => null);
  const [closed, setClosed] = useState(false);
  const [copied, setCopied] = useState(false);
  if (closed || (env !== "kakao" && env !== "inapp")) return null;

  const copy = () =>
    navigator.clipboard.writeText(location.href).then(
      () => setCopied(true),
      () => setCopied(false),
    );

  return (
    <div role="region" aria-label="브라우저로 열기 안내" className="border-b border-sos-line bg-sos-tile">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-2.5">
        <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-sos-ink">
          <b>여기서는 알림을 켤 수 없어요.</b>{" "}
          {env === "kakao" ? "사파리·크롬으로 열면 돼요." : "오른쪽 위 점 세 개 → 「브라우저로 열기」를 눌러요."}
        </p>
        {env === "kakao" ? (
          <button
            type="button"
            onClick={() => location.assign(kakaoOpenExternalUrl(location.href))}
            className="shrink-0 rounded-full bg-primary-deep px-3.5 py-2 text-[12.5px] font-bold text-white"
          >
            사파리·크롬으로 열기
          </button>
        ) : (
          <button type="button" onClick={copy} className="shrink-0 rounded-full bg-primary-deep px-3.5 py-2 text-[12.5px] font-bold text-white">
            {copied ? "복사했어요" : "주소 복사"}
          </button>
        )}
        <button type="button" onClick={() => setClosed(true)} aria-label="안내 닫기" className="shrink-0 px-1 text-lg leading-none text-sos-ink">
          ×
        </button>
      </div>
    </div>
  );
}
