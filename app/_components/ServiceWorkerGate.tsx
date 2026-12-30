"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const RegisterServiceWorker = dynamic(() => import("./RegisterServiceWorker"), { ssr: false });

/** 시연 화면(/demo)에서는 서비스워커 등록을 하지 않는다. 그 부품이 Supabase를 같이 불러와서, 시연은 DB와 완전히 떨어뜨린다. */
export default function ServiceWorkerGate() {
  const pathname = usePathname() ?? "";
  return pathname === "/demo" || pathname.startsWith("/demo/") ? null : <RegisterServiceWorker />;
}
