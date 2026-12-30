"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, ddayTone } from "@/app/_components/DdayBadge";
import { loadInboxWithMeta, markRead, onInboxChange } from "@/lib/alert-inbox";
import { subscribeApplied } from "@/lib/applied-local";
import { subscribeTracker } from "@/lib/tracker-local";
import { onBookmarksChange } from "@/lib/bookmarks";
import { inboxEmptyView, type InboxMeta } from "@/lib/inbox-empty";
import {
  alertTitle,
  daysLeft,
  displayBody,
  itemBadgeLabel,
  itemHref,
  kstToday,
  reasonLine,
  type InboxItem,
} from "@/lib/deadline-alerts";

/**
 * /alerts/inbox — 알림함 (조각 3).
 *
 * 「신청했어요」 표시하거나 저장한 공고의 마감이 3일 안으로 다가오면 여기 쌓인다.
 * 로그인 안 해도 이 폰에서 계산한 알림은 보인다. 휴대폰 알림·메일·문자는 아직 안 보낸다.
 * 문구는 lib/deadline-alerts.ts 것만 쓴다(공고 이름은 기본으로 숨기고, 허용 목록에 있는 것만 보인다).
 */
export default function Inbox() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [today, setToday] = useState(kstToday);
  // 빈 알림함 문구를 사실대로 고르는 데 쓴다: 챙기는 공고(「신청했어요」·저장) 수, 그중 못 불러온 수.
  // "failed"는 알림함 자체를 못 불러온 경우.
  const [meta, setMeta] = useState<InboxMeta>({ tracked: 0, missing: 0 });

  useEffect(() => {
    let alive = true;
    let day = kstToday();
    const load = () =>
      // 저장 목록은 loadInboxWithMeta 안에서 한 번만 읽는다 (검사 #130 P2 — 예전엔 두 번 읽었다).
      loadInboxWithMeta()
        .then((r) => {
          if (!alive) return;
          setItems(r.items);
          setMeta({ tracked: r.tracked, missing: r.missing });
        })
        .catch(() => {
          if (!alive) return;
          setItems([]);
          setMeta("failed");
        });
    load();
    // 한국 날짜가 바뀌면(자정을 넘겨 켜 둔 경우) 다시 계산한다. 다시 화면에 돌아왔을 때도.
    const recheck = () => {
      const now = kstToday();
      if (now === day) return;
      day = now;
      setToday(now);
      load();
    };
    const timer = window.setInterval(recheck, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") recheck();
    };
    document.addEventListener("visibilitychange", onVisible);
    const offs = [onInboxChange(load), onBookmarksChange(load), subscribeApplied(load), subscribeTracker(load)];
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      offs.forEach((off) => off());
    };
  }, []);

  const unread = (items ?? []).filter((i) => !i.read).length;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <Link href="/mypage" className="text-[13px] font-medium text-meta transition hover:text-ink">
          ← 내 정보
        </Link>
        <h1 className="mt-2 text-xl font-extrabold tracking-tight text-ink">
          알림함
          {unread > 0 && (
            <span className="ml-2 align-middle text-[13px] font-bold text-primary-deep">안 읽음 {unread}개</span>
          )}
        </h1>
        <p className="mt-1 text-[13px] leading-relaxed text-meta">
          「신청했어요」 표시하거나 저장한 공고의 마감이 3일 남으면 여기에 알려드려요. 공고에 결과 발표일이 적혀 있으면
          그날 결과를 확인해 보라고도 알려드려요.
        </p>
      </div>

      {items === null && <p className="py-10 text-center text-sm text-ink-60">불러오고 있어요…</p>}

      {items !== null && items.length === 0 && (
        <div className="space-y-4 rounded-card border border-sage-border bg-white p-6 text-center shadow-card">
          <p className="text-[15px] font-bold text-ink">{inboxEmptyView(meta).title}</p>
          {/* 이미 「신청했어요」를 누른 학생에게 「눌러 두면 알려드려요」라고 하면 안 된 줄 안다 (2026-12-08 한 흐름).
              챙기는 공고가 있는데 비어 있으면, 마감이 아직 멀거나 마감 없는 공고라서다. */}
          <p className="text-sm leading-relaxed text-body">{inboxEmptyView(meta).body}</p>
          <Link
            href="/programs"
            className="inline-block rounded-full bg-primary-deep px-5 py-2.5 text-xs font-bold text-white"
          >
            공고 보러 가기
          </Link>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => {
            const left = daysLeft(item.deadline, today);
            const tone = item.kind === "result" ? (item.read ? "quiet" : "later") : left < 0 ? "quiet" : ddayTone(left);
            return (
              <li key={item.key}>
                <Link
                  href={itemHref(item)}
                  onClick={() => {
                    if (!item.read) void markRead(item);
                  }}
                  className={`block rounded-card border p-4 shadow-card transition hover:border-primary/40 ${
                    item.read ? "border-sage-border bg-white" : "border-primary/40 bg-mint"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-bold text-primary-deep">
                      {alertTitle(item, today)}
                      {!item.read && (
                        <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primary-deep align-middle" aria-label="안 읽음" />
                      )}
                    </p>
                    <Badge tone={tone}>{itemBadgeLabel(item, today)}</Badge>
                  </div>
                  <p className="mt-1.5 text-[15px] font-bold leading-snug text-ink">{displayBody(item)}</p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-body">{reasonLine(item, today)}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* 알림함 → 내 신청으로 이어지는 길 (2026-12-08 한 흐름). 알림을 보고 「어디까지 했지?」를 바로 볼 수 있게. */}
      <Link
        href="/mypage/applications"
        className="flex items-center justify-between rounded-card border border-sage-border bg-white px-4 py-3.5 text-sm hover:border-primary/40"
      >
        <span>
          <span className="block font-bold text-ink">내 신청</span>
          <span className="mt-0.5 block text-xs text-meta">공고마다 어디까지 했는지, 서류는 몇 개 챙겼는지 봐요</span>
        </span>
        <span className="text-sage-border" aria-hidden>
          ›
        </span>
      </Link>

      <p className="text-center text-[11.5px] leading-relaxed text-meta">
        휴대폰 알림을 받을 수 있는지는{" "}
        <Link href="/mypage/notifications" className="font-medium underline">
          알림 설정
        </Link>
        에서 볼 수 있어요. 문자로는 안 보내요.
      </p>
    </div>
  );
}

