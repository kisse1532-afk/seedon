"use client";

import { useEffect } from "react";

/**
 * 서비스워커(public/sw.js) 등록. 하는 일은 "인터넷이 끊겼을 때 안내 화면 보여 주기" 하나뿐이다.
 *
 * 개발 중(npm run dev)에는 등록하지 않는다. 등록되면 고친 화면이 바로 안 보이는
 * 것처럼 헷갈릴 수 있어서다. 배포본(npm run build && npm run start, Vercel)에서만 켠다.
 */
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // 등록에 실패해도 사이트는 평소처럼 돌아간다. 오프라인 안내만 안 뜰 뿐이다.
    });
  }, []);
  return null;
}
