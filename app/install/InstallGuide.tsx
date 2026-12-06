"use client";

import { useEffect, useState, type ReactNode } from "react";
import { detectInstallEnv, kakaoOpenExternalUrl, type InstallEnv } from "@/lib/install-guide";

/** 안드로이드 크롬이 "설치할 수 있어요" 하고 넘겨주는 신호. 표준 타입에 아직 없다. */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type GuideKey = "ios" | "android" | "kakao";

const ENV_TO_GUIDE: Record<InstallEnv, GuideKey | null> = {
  installed: null,
  kakao: "kakao",
  inapp: "kakao",
  "ios-safari": "ios",
  "ios-other": "ios",
  android: "android",
  desktop: null,
};

export default function InstallGuide() {
  const [env, setEnv] = useState<InstallEnv | null>(null);
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [copied, setCopied] = useState(false);
  const [pageUrl, setPageUrl] = useState("https://seedon.vercel.app/install");

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // 브라우저에서만 알 수 있는 값이라 화면이 뜬 직후 한 번 읽는다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnv(detectInstallEnv(navigator.userAgent, standalone, navigator.maxTouchPoints));
    setPageUrl(`${location.origin}/install`);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setPrompt(null);
      setEnv("installed");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function installNow() {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }

  const mine = env ? ENV_TO_GUIDE[env] : null;

  const guides: Record<GuideKey, { title: string; body: ReactNode }> = {
    ios: {
      title: "아이폰 (사파리)",
      body: (
        <>
          {env === "ios-other" && (
            <Note>
              아이폰은 <b>사파리</b>에서 하는 게 제일 확실해요. 아래 주소를 복사해서 사파리 주소창에 붙여 넣어 주세요.
              <CopyRow url={pageUrl} copied={copied} onCopy={copyUrl} />
            </Note>
          )}
          <Steps
            items={[
              <>
                화면 아래쪽 <b>공유 버튼</b>
                <ShareIcon />을 눌러요. 안 보이면 점 세 개(⋯)를 먼저 눌러요.
              </>,
              <>
                나온 메뉴를 위로 올려서 <b>「홈 화면에 추가」</b>를 눌러요.
              </>,
              <>
                오른쪽 위 <b>「추가」</b>를 누르면 끝이에요. 홈 화면에 씨드온 아이콘이 생겨요.
              </>,
            ]}
          />
        </>
      ),
    },
    android: {
      title: "안드로이드 (크롬)",
      body: (
        <>
          {prompt && (
            <button
              type="button"
              onClick={installNow}
              className="mb-4 w-full rounded-2xl bg-primary-deep px-5 py-4 text-sm font-bold text-white hover:brightness-110"
            >
              홈 화면에 바로 추가하기
            </button>
          )}
          <Steps
            items={[
              <>
                오른쪽 위 <b>점 세 개(⋮)</b>를 눌러요.
              </>,
              <>
                <b>「홈 화면에 추가」</b>나 <b>「앱 설치」</b>를 눌러요.
              </>,
              <>
                <b>「설치」</b> 또는 <b>「추가」</b>를 누르면 끝이에요.
              </>,
            ]}
          />
          <p className="mt-3 text-xs leading-relaxed text-meta">
            삼성 인터넷을 쓰면: 아래쪽 줄 세 개(≡) → 「현재 페이지 추가」 → 「홈 화면」을 눌러요.
          </p>
        </>
      ),
    },
    kakao: {
      title: "카카오톡에서 열었을 때",
      body: (
        <>
          <p className="mb-3 text-sm leading-relaxed">
            카카오톡(또는 인스타그램 같은 다른 앱) 안에서 열린 화면에서는 홈 화면에 추가할 수 없어요.
            먼저 <b>사파리</b>(아이폰)나 <b>크롬</b>(안드로이드)으로 열어 주세요.
          </p>
          {env === "kakao" && (
            <a
              href={kakaoOpenExternalUrl(pageUrl)}
              className="mb-4 block w-full rounded-2xl bg-primary-deep px-5 py-4 text-center text-sm font-bold text-white hover:brightness-110"
            >
              사파리·크롬으로 열기
            </a>
          )}
          <Steps
            items={[
              <>
                화면 구석의 <b>점 세 개(⋯ 또는 ⋮)</b>를 눌러요.
              </>,
              <>
                <b>「다른 브라우저로 열기」</b>나 <b>「Safari로 열기」</b>를 눌러요.
              </>,
              <>새로 열린 화면에서 이 페이지의 아이폰·안드로이드 방법대로 하면 돼요.</>,
            ]}
          />
          <p className="mt-3 text-xs leading-relaxed text-meta">메뉴가 안 보이면 이 주소를 복사해서 직접 붙여 넣어도 돼요.</p>
          <CopyRow url={pageUrl} copied={copied} onCopy={copyUrl} />
        </>
      ),
    },
  };

  const order: GuideKey[] = mine
    ? [mine, ...(["ios", "android", "kakao"] as GuideKey[]).filter((k) => k !== mine)]
    : ["ios", "android", "kakao"];

  return (
    <div className="space-y-4">
      {env === "installed" && (
        <Note>
          <b>이미 홈 화면에서 열었어요.</b> 다음부터도 홈 화면의 씨드온 아이콘을 누르면 바로 열려요.
        </Note>
      )}
      {env === "desktop" && (
        <Note>
          홈 화면 추가는 <b>휴대폰</b>에서 해요. 휴대폰으로 아래 주소를 열어 주세요.
          <CopyRow url={pageUrl} copied={copied} onCopy={copyUrl} />
        </Note>
      )}

      {order.map((key) => {
        const g = guides[key];
        const isMine = key === mine;
        if (isMine) {
          return (
            <section key={key} className="rounded-2xl border-2 border-primary bg-white p-5">
              <p className="mb-1 text-[11px] font-bold text-primary-deep">지금 이 폰은 이렇게 해요</p>
              <h2 className="mb-4 text-base font-bold text-ink">{g.title}</h2>
              {g.body}
            </section>
          );
        }
        return (
          <details key={key} className="group rounded-2xl border border-sage-border bg-white p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-ink">
              {g.title}
              <span className="text-meta transition-transform group-open:rotate-90">›</span>
            </summary>
            <div className="mt-4">{g.body}</div>
          </details>
        );
      })}
    </div>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-sm leading-relaxed">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-mint text-xs font-bold text-primary-deep">
            {i + 1}
          </span>
          <span className="pt-0.5">{item}</span>
        </li>
      ))}
    </ol>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl bg-mint p-4 text-sm leading-relaxed text-body">{children}</div>;
}

function CopyRow({ url, copied, onCopy }: { url: string; copied: boolean; onCopy: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate rounded-xl border border-sage-border bg-white px-3 py-2 text-xs text-body">
        {url}
      </span>
      <button
        type="button"
        onClick={onCopy}
        className="shrink-0 rounded-xl border border-primary px-3 py-2 text-xs font-semibold text-primary-deep"
      >
        {copied ? "복사했어요" : "주소 복사"}
      </button>
    </div>
  );
}

/** 아이폰 사파리의 공유 버튼 모양(네모 위로 화살표). */
function ShareIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mx-1 inline-block h-4 w-4 -translate-y-0.5 text-primary-deep"
      aria-label="공유 버튼"
      role="img"
    >
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5v10h14V11h-1" />
    </svg>
  );
}
