import type { Metadata } from "next";
import InstallGuide from "./InstallGuide";

export const metadata: Metadata = {
  title: "홈 화면에 추가하기",
  description: "씨드온을 휴대폰 홈 화면에 추가해서 앱처럼 쓰는 방법이에요.",
};

export default function InstallPage() {
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div>
        <h1 className="text-xl font-bold text-ink">씨드온을 앱처럼 쓰기</h1>
        <p className="mt-2 text-sm leading-relaxed text-body">
          홈 화면에 추가하면 아이콘을 눌러서 바로 열 수 있어요. 따로 내려받을 파일도 없고 돈도 안 들어요.
        </p>
      </div>
      <InstallGuide />
    </div>
  );
}
