"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { detectInstallEnv, type InstallEnv } from "@/lib/install-guide";
import { PUSH_TITLE, enableFailMessage, pushUiState, type EnableFailure, type PushUiState } from "@/lib/web-push";
import {
  VAPID_PUBLIC_KEY,
  currentSubscription,
  disablePush,
  enablePush,
  pushSupported,
  sendPushDiag,
  serverPushStatus,
} from "@/lib/push-client";

/** 잠금화면에 실제로 뜨는 모습 — 글자는 lib/web-push.ts의 고정 문구 그대로 */
function LockScreenPreview() {
  return (
    <div className="rounded-2xl bg-ink/85 p-3">
      <div className="flex items-center gap-3 rounded-xl bg-white/95 px-3 py-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-[11px] text-meta">
            <span>씨드온</span>
            <span>지금</span>
          </div>
          <p className="text-sm font-bold text-ink">{PUSH_TITLE}</p>
        </div>
      </div>
    </div>
  );
}

function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-sage-border bg-white p-4">
      <p className="text-sm font-bold text-ink">{title}</p>
      {children && <div className="mt-1.5 space-y-2 text-xs leading-relaxed text-body">{children}</div>}
    </div>
  );
}

export default function PushSettings() {
  const [env, setEnv] = useState<InstallEnv | null>(null);
  const [ios, setIos] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  /** 서버에도 켜져 있는지. null = 확인하지 못함 */
  const [subscribed, setSubscribed] = useState<boolean | null>(false);
  /** 켜져 있어도 실제로 안 보내는 중이면 false (발송 꺼짐, 또는 시범 허용 목록에 없음) */
  const [sending, setSending] = useState(true);
  const [busy, setBusy] = useState(false);
  /** 방금 누른 「켜기」의 결과. "on"은 서버 저장까지 다시 확인됐을 때만 들어간다 */
  const [enableResult, setEnableResult] = useState<"on" | EnableFailure | null>(null);
  /** 끄기가 실패했으면, 다시 성공할 때까지 「꺼짐」 카드 대신 「끄지 못했어요」를 보여준다 */
  const [offFailed, setOffFailed] = useState(false);

  /** 화면 상태를 다시 읽는다. 돌려주는 값 = 서버에도 켜져 있는지(null = 확인 못 함) */
  const refresh = useCallback(async (): Promise<boolean | null> => {
    const { data } = await supabase.auth.getUser();
    const user = Boolean(data.user);
    let on: boolean | null = false;
    let willSend = true;
    if (user && pushSupported()) {
      // 조회 실패는 「구독 없음(꺼짐)」이 아니라 「확인 못 함」이다(PR #125 재검사 P1).
      let sub: PushSubscription | null | undefined;
      try {
        sub = await currentSubscription();
      } catch {
        sub = undefined;
      }
      if (sub === undefined) {
        on = null;
      } else if (sub) {
        const st = await serverPushStatus(sub);
        on = st.state === "unknown" ? null : st.state === "on";
        if (st.state === "on") willSend = st.sending;
      }
    }
    setLoggedIn(user);
    setSubscribed(on);
    setSending(willSend);
    if (pushSupported()) setPermission(Notification.permission);
    return on;
  }, []);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ua = navigator.userAgent;
    // 브라우저에서만 알 수 있는 값이라 화면이 뜬 직후 한 번 읽는다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnv(detectInstallEnv(ua, standalone, navigator.maxTouchPoints));
    setIos(/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1));
    refresh();
  }, [refresh]);

  const baseState: PushUiState = env
    ? pushUiState({
        env,
        ios,
        supported: pushSupported(),
        ready: Boolean(VAPID_PUBLIC_KEY),
        loggedIn,
        permission,
        subscribed,
      })
    : "checking";
  const state: PushUiState | "off-failed" =
    offFailed && (baseState === "on" || baseState === "off" || baseState === "unknown") ? "off-failed" : baseState;

  async function turnOn() {
    setBusy(true);
    setEnableResult(null);
    let thrown: unknown;
    const r = await enablePush().catch((e) => {
      thrown = e;
      return "save-failed" as const;
    });
    const on = await refresh();
    // 「켜졌어요」는 서버(DB)에 저장된 걸 다시 확인했을 때만. 저장했다는 답만으로는 믿지 않는다.
    const final = r === "on" ? (on === true ? "on" : "not-confirmed") : r;
    setEnableResult(final);
    // 결과를 서버 로그로(성공은 "ok") — 개발자가 폰을 직접 못 봐도 어디서 멈췄는지 알 수 있게
    void sendPushDiag(thrown !== undefined ? "exception" : final === "on" ? "ok" : final, thrown);
    setBusy(false);
  }

  async function turnOff() {
    setBusy(true);
    setEnableResult(null);
    const r = await disablePush().catch(() => "failed" as const);
    // 서버 줄은 지워졌는데 폰 구독 해지만 실패한 경우 서버 상태는 「꺼짐」이다.
    // 그래도 「꺼졌어요」로 보이면 안 되니(둘 다 성공해야 꺼짐), 실패 화면을 따로 유지한다.
    setOffFailed(r === "failed");
    await refresh();
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-60">휴대폰 알림</h2>
        <p className="text-sm leading-relaxed text-body">
          계정에 저장한 공고의 마감이 3일 남으면, 알림함에 더해 휴대폰으로도 알려줘요. 처음엔 꺼져 있고, 켜고 싶을
          때만 켜면 돼요.
        </p>

        {state === "checking" && <div className="h-20 animate-pulse rounded-2xl bg-sage-line" />}

        {state === "not-ready" && (
          <Notice title="휴대폰 알림은 아직 준비 중이에요">
            <p>그동안은 내 정보 → 알림함에서 확인해 주세요.</p>
          </Notice>
        )}

        {state === "inapp" && (
          <Notice title="카카오톡 같은 앱 안에서는 알림을 켤 수 없어요">
            <p>사파리나 크롬으로 씨드온을 열고, 홈 화면에 추가한 다음 여기로 다시 와 주세요.</p>
            <Link href="/install" className="inline-block font-bold text-primary-deep hover:underline">
              홈 화면에 추가하는 법 보기 →
            </Link>
          </Notice>
        )}

        {state === "ios-install" && (
          <Notice title="아이폰은 홈 화면에 추가한 다음에 켤 수 있어요">
            <p>
              아이폰은 사파리에서 씨드온을 <b>홈 화면에 추가</b>하고, 홈 화면의 씨드온 아이콘으로 열었을 때만 알림을
              받을 수 있어요(iOS 16.4 이상).
            </p>
            <p>추가한 다음 아이콘으로 열고 내 정보 → 알림 설정으로 오면 켜기 버튼이 보여요.</p>
            <Link href="/install" className="inline-block font-bold text-primary-deep hover:underline">
              홈 화면에 추가하는 법 보기 →
            </Link>
          </Notice>
        )}

        {state === "unsupported" && (
          <Notice title="이 브라우저에서는 휴대폰 알림을 받을 수 없어요">
            <p>크롬이나 삼성 인터넷으로 열면 받을 수 있어요. 그동안은 알림함에서 확인해 주세요.</p>
          </Notice>
        )}

        {state === "guest" && (
          <Notice title="로그인하면 켤 수 있어요">
            <p>계정에 저장한 공고를 보고 알려주기 때문이에요.</p>
            <Link
              href="/login"
              className="mt-1 block rounded-xl bg-primary-deep px-4 py-3 text-center text-sm font-bold text-white hover:brightness-110"
            >
              로그인하기
            </Link>
          </Notice>
        )}

        {state === "denied" && (
          <Notice title="이 폰에서 씨드온 알림이 막혀 있어요">
            <p>
              휴대폰 <b>설정 → 알림</b>에서 씨드온(또는 쓰는 브라우저)을 찾아 &lsquo;허용&rsquo;으로 바꾼 다음, 이 화면을
              다시 열어 주세요.
            </p>
          </Notice>
        )}

        {state === "unknown" && (
          <Notice title="켜져 있는지 확인하지 못했어요">
            <p>인터넷 연결을 확인하고 다시 확인해 주세요.</p>
            <button
              onClick={async () => {
                setBusy(true);
                await refresh();
                setBusy(false);
              }}
              disabled={busy}
              className="mt-1 block w-full rounded-xl border border-sage-border bg-white px-4 py-3 text-center text-sm font-bold text-body hover:border-primary/40 disabled:opacity-60"
            >
              {busy ? "확인하는 중…" : "다시 확인하기"}
            </button>
          </Notice>
        )}

        {state === "off-failed" && (
          <div className="space-y-2 rounded-2xl border border-primary/40 bg-mint/40 p-4">
            <p className="text-sm font-bold text-ink">끄지 못했어요</p>
            <p className="text-xs leading-relaxed text-body">
              이 폰으로 알림이 아직 올 수 있어요. 인터넷 연결을 확인하고 다시 눌러 주세요. 계속 안 되면 휴대폰{" "}
              <b>설정 → 알림</b>에서 씨드온(또는 쓰는 브라우저)을 꺼도 돼요.
            </p>
            <button
              onClick={turnOff}
              disabled={busy}
              className="block w-full rounded-xl border border-sage-border bg-white px-4 py-3 text-center text-sm font-bold text-body hover:border-primary/40 disabled:opacity-60"
            >
              {busy ? "끄는 중…" : "다시 끄기"}
            </button>
          </div>
        )}

        {state === "off" && (
          <div className="space-y-2 rounded-2xl border border-sage-border bg-white p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-ink">꺼져 있어요</p>
              <span className="rounded-full bg-sage-line px-2.5 py-0.5 text-[11px] font-bold text-meta">꺼짐</span>
            </div>
            <button
              onClick={turnOn}
              disabled={busy}
              className="block w-full rounded-xl bg-primary-deep px-4 py-3 text-center text-sm font-bold text-white hover:brightness-110 disabled:opacity-60"
            >
              {busy ? "켜는 중…" : "휴대폰 알림 켜기"}
            </button>
            <p className="text-xs leading-relaxed text-meta">
              누르면 휴대폰이 &lsquo;알림을 보내도 될까요?&rsquo;라고 물어봐요. &lsquo;허용&rsquo;을 눌러 주세요.
            </p>
          </div>
        )}

        {state === "on" && (
          <div className="space-y-2 rounded-2xl border border-primary/40 bg-mint/40 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-ink">이 휴대폰에서 켜져 있어요</p>
              <span className="rounded-full bg-primary-deep px-2.5 py-0.5 text-[11px] font-bold text-white">켜짐</span>
            </div>
            {!sending && (
              <p className="text-xs font-bold leading-relaxed text-primary-deep">
                이 계정에는 아직 휴대폰 알림을 보내지 않아요. 이 계정이 받게 되면 다시 켜지 않아도 이 폰으로 와요.
                그전까지는 알림함에서 확인해 주세요.
              </p>
            )}
            <p className="text-xs leading-relaxed text-body">
              다른 폰에서도 받고 싶으면 그 폰에서 한 번 더 켜 주세요. 로그아웃하거나 이 폰에서 다른 계정으로
              로그인하면 이 폰의 알림은 꺼져요.
            </p>
            <button
              onClick={turnOff}
              disabled={busy}
              className="block w-full rounded-xl border border-sage-border bg-white px-4 py-3 text-center text-sm font-bold text-body hover:border-primary/40 disabled:opacity-60"
            >
              {busy ? "끄는 중…" : "끄기"}
            </button>
          </div>
        )}

        {enableResult === "on" && state === "on" && (
          <p role="status" className="rounded-xl bg-mint/60 px-3 py-2 text-sm font-bold text-primary-deep">
            켜졌어요. 저장한 공고의 마감이 다가오면 이 폰으로 알려줄게요.
          </p>
        )}

        {enableResult && enableResult !== "on" && (
          <div role="alert" className="space-y-1 rounded-xl border border-primary/40 bg-white px-3 py-2.5">
            <p className="text-sm font-bold text-ink">켜지 못했어요</p>
            <p className="text-xs leading-relaxed text-body">{enableFailMessage(enableResult, { ios })}</p>
            {enableResult === "login" && (
              <Link href="/login" className="inline-block text-xs font-bold text-primary-deep hover:underline">
                다시 로그인하기 →
              </Link>
            )}
          </div>
        )}

      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink-60">잠금화면에는 이렇게만 떠요</h2>
        <LockScreenPreview />
        <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-body">
          <li>어떤 공고인지, 무슨 분야인지는 알림에 안 나와요. 옆 사람이 봐도 괜찮아요.</li>
          <li>알림을 누르면 씨드온 알림함이 열려요. 무슨 공고인지는 거기서 봐요.</li>
          <li>하루에 한 번까지만 보내요.</li>
          <li>&lsquo;신청했어요&rsquo;만 누른 공고는 이 폰에만 기록돼서 휴대폰 알림이 안 가요. 알림함에서 확인해 주세요.</li>
        </ul>
      </section>
    </div>
  );
}
