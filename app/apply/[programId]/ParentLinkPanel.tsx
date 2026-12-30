"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  PARENT_LINKS_EVENT,
  PARENT_LINKS_KEY,
  SHARE_TEXT,
  SHARE_TITLE,
  dropExpired,
  mergeParentDone,
  parentLinkPath,
  parseLocalLinks,
  untilLabel,
  type LocalLinks,
} from "@/lib/parent-request";
import { updateTrackerInBrowser } from "@/lib/tracker-local";
import { checkParentLink, makeParentLink, stopParentLink } from "./parent-link-actions";

/**
 * 「필요한 서류」 아래 「부모님께 부탁하기」 (2026-12-10, 화면 1벌 시안).
 *
 * 누르면 링크를 하나 만들고, 학생이 자기 카톡·문자로 직접 보낸다(폰 공유 버튼 또는 복사).
 * 씨드온은 아무에게도 보내지 않는다. 부모님이 링크에서 「다 했어요」를 누르면, 이 화면을
 * 다시 열 때 그 서류가 「준비했어요」로 바뀐다. 링크는 14일 뒤 끝나고 학생이 언제든 끈다.
 * 링크 글자는 이 폰에만 기억한다(lib/parent-request.ts).
 *
 * `preview`가 있으면 서버를 부르지 않고 그 링크를 이미 만든 것처럼 그린다(/demo/parent 시연용).
 */

const noSubscribe = () => () => {};

function readLinksRaw(): string | null {
  try {
    return localStorage.getItem(PARENT_LINKS_KEY);
  } catch {
    return null;
  }
}

function subscribeLinks(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === PARENT_LINKS_KEY) onChange();
  };
  window.addEventListener(PARENT_LINKS_EVENT, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(PARENT_LINKS_EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function writeLinks(change: (l: LocalLinks) => LocalLinks): boolean {
  try {
    const next = change(dropExpired(parseLocalLinks(readLinksRaw()), new Date()));
    if (Object.keys(next).length === 0) localStorage.removeItem(PARENT_LINKS_KEY);
    else localStorage.setItem(PARENT_LINKS_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(PARENT_LINKS_EVENT));
    return true;
  } catch {
    return false;
  }
}

/** 부모님이 「다 했어요」 누른 서류를 이 폰 체크리스트에 더한다(더하기만) */
function mergeInto(programId: string, parentDone: string[]) {
  if (parentDone.length === 0) return;
  updateTrackerInBrowser((t, now) => {
    const cur = t[programId] ?? { docs: [], at: now };
    const merged = mergeParentDone(cur.docs, parentDone);
    return merged ? { ...t, [programId]: { ...cur, docs: merged, at: now } } : t;
  });
}

type Props = {
  programId: string;
  /** 부모님이 준비하는 서류 이름들 — 버튼 위 안내에 쓴다 */
  parentDocNames: string[];
  preview?: { url: string; expiresAt: string; doneCount: number };
};

export default function ParentLinkPanel({ programId, parentDocNames, preview }: Props) {
  const raw = useSyncExternalStore(subscribeLinks, readLinksRaw, () => null);
  // 끝난 링크는 서버에 물어본 뒤(아래 효과) 이 폰에서 잊는다
  const link = useMemo(() => parseLocalLinks(raw)[programId], [raw, programId]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");

  // 부모님이 「다 했어요」 누른 서류를 체크리스트에 더한다 (열 때 한 번)
  useEffect(() => {
    if (!link || preview) return;
    let alive = true;
    checkParentLink(link.token, link.manage)
      .then((r) => {
        // null = 못 읽음(인터넷·서버 문제) — 링크를 잊지 않고 다음에 다시 본다
        if (!alive || !r) return;
        if (r.state !== "active") {
          // 끝났거나 꺼진 링크는 이 폰에서도 잊는다
          writeLinks((l) => {
            const next = { ...l };
            delete next[programId];
            return next;
          });
          if (r.state === "expired") setMsg("14일이 지나서 링크가 끝났어요. 필요하면 새로 만들어요.");
          // 끝나기 전에 부모님이 해 둔 건 그대로 체크리스트에 더한다
          mergeInto(programId, r.doneKeys);
          return;
        }
        setDoneCount(r.doneKeys.length);
        mergeInto(programId, r.doneKeys);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [link, preview, programId]);

  const shown =
    preview ??
    (link && origin
      ? { url: origin + parentLinkPath(link.token), expiresAt: link.expiresAt, doneCount: doneCount ?? 0 }
      : null);

  async function onMake() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await makeParentLink(programId);
      if (!r) {
        setMsg("지금은 링크를 만들 수 없어요. 잠시 뒤에 다시 해 봐요.");
        return;
      }
      if (!writeLinks((l) => ({ ...l, [programId]: r }))) {
        setMsg("이 브라우저에서는 링크를 기억할 수 없어요. 사생활 보호 모드라면 일반 창에서 열어 보세요.");
      }
    } catch {
      setMsg("지금은 링크를 만들 수 없어요. 잠시 뒤에 다시 해 봐요.");
    } finally {
      setBusy(false);
    }
  }

  async function onShare(url: string) {
    setMsg(null);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await onCopy(url);
  }

  async function onCopy(url: string) {
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT}\n${url}`);
      setMsg("복사했어요. 카톡이나 문자 창에 붙여 넣어 보내요.");
    } catch {
      setMsg("복사가 안 돼요. 위 링크를 길게 눌러 복사해요.");
    }
  }

  async function onStop() {
    if (!link || preview) return;
    setBusy(true);
    setMsg(null);
    try {
      const ok = await stopParentLink(link.token, link.manage);
      if (!ok) {
        setMsg("끄지 못했어요. 인터넷을 확인하고 다시 눌러 봐요.");
        return;
      }
      writeLinks((l) => {
        const next = { ...l };
        delete next[programId];
        return next;
      });
      setDoneCount(null);
      setMsg("링크를 껐어요. 이제 그 링크를 열어도 서류 안내가 안 보여요.");
    } catch {
      setMsg("끄지 못했어요. 인터넷을 확인하고 다시 눌러 봐요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-primary/30 bg-mint px-4 py-3.5">
      <p className="text-[14px] font-bold text-ink">👪 부모님께 부탁하기</p>

      {!shown ? (
        <>
          <p className="text-[12.5px] leading-relaxed text-body">
            {parentDocNames.join("·")}처럼 부모님이 떼는 서류가 있어요. 링크를 만들어 부모님께 보내면, 부모님 폰에서 어디서
            떼는지 바로 볼 수 있어요. 앱을 깔지 않아도 돼요.
          </p>
          <button
            type="button"
            onClick={onMake}
            disabled={busy}
            className="w-full rounded-full bg-primary-deep px-4 py-2.5 text-[13.5px] font-bold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {busy ? "만드는 중…" : "부탁 링크 만들기"}
          </button>
        </>
      ) : (
        <>
          <p className="break-all rounded-lg border border-sage-border bg-white px-3 py-2 font-mono text-[11.5px] text-ink-60">
            {shown.url}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onShare(shown.url)}
              className="rounded-full bg-primary-deep px-3 py-2.5 text-[13px] font-bold text-white transition hover:opacity-90"
            >
              카톡·문자로 보내기
            </button>
            <button
              type="button"
              onClick={() => onCopy(shown.url)}
              className="rounded-full border-[1.5px] border-primary-deep bg-white px-3 py-2.5 text-[13px] font-bold text-primary-deep transition hover:bg-mint"
            >
              링크 복사
            </button>
          </div>
          <p className="text-[12px] leading-relaxed text-body">
            {shown.doneCount > 0
              ? `부모님이 ${shown.doneCount}개를 다 했다고 표시했어요. 위 체크리스트에 반영했어요.`
              : "부모님이 「다 했어요」를 누르면 위 체크리스트에 자동으로 체크돼요."}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11.5px] text-meta">{untilLabel(shown.expiresAt)}</span>
            <button
              type="button"
              onClick={onStop}
              disabled={busy}
              className="text-[12px] font-semibold text-sos-num underline underline-offset-2 disabled:opacity-60"
            >
              링크 끄기
            </button>
          </div>
        </>
      )}

      <p className="text-[11px] leading-relaxed text-meta">
        씨드온은 링크를 대신 보내지 않아요. 부모님 이름·연락처도 받지 않고, 뗀 서류도 씨드온에 오지 않아요.
      </p>
      {msg && (
        <p className="text-[11.5px] font-semibold text-primary-deep" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}
