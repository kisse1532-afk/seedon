"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { markCurrentAccount, syncPushOnSignIn } from "@/lib/push-client";

/**
 * 서비스워커(public/sw.js) 등록. 인터넷이 끊겼을 때 안내 화면 보여 주기와, 휴대폰 알림 띄우기를 한다.
 *
 * 개발 중(npm run dev)에는 등록하지 않는다. 등록되면 고친 화면이 바로 안 보이는
 * 것처럼 헷갈릴 수 있어서다. 배포본(npm run build && npm run start, Vercel)에서만 켠다.
 *
 * 로그인할 때마다 한 번, 이 폰에 다른 계정의 휴대폰 알림이 남아 있으면 지운다(조각 5).
 * 앞사람이 로그아웃 버튼을 안 누르고 나갔어도(세션 만료 등) 앞사람 알림이 이 폰에 계속 오지 않게.
 * 그리고 로그인 상태가 바뀔 때마다 「지금 로그인한 계정」을 폰에 표시한다 — 서비스워커는 이 표시가
 * 「구독할 때 계정」과 같을 때만 알림을 띄운다(PR #129 재검사 P1, 계정 전환 뒤 늦게 온 알림 막기).
 */
export default function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // 등록에 실패해도 사이트는 평소처럼 돌아간다. 오프라인 안내만 안 뜰 뿐이다.
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id ?? null;
      if (event === "SIGNED_IN" && userId) void syncPushOnSignIn(userId);
      else void markCurrentAccount(userId);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}
