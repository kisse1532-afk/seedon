import type { Metadata } from "next";
import Link from "next/link";
import PushSettings from "./PushSettings";

export const metadata: Metadata = {
  title: "알림 설정",
  robots: { index: false, follow: false },
};

export default function NotificationSettingsPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <Link href="/mypage" className="text-xs text-meta hover:text-primary-deep">
          ‹ 내 정보
        </Link>
        <h1 className="mt-1 text-xl font-bold text-ink">알림 설정</h1>
      </div>
      <PushSettings />
    </div>
  );
}
