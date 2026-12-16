"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { DEMO_TEACHER_NO, isDemoId } from "@/lib/pilot/demo";
import { bearer, parseDemoRequests, readDemoRequestsRaw, saveDemoRequests, shareLink } from "@/lib/pilot/client";
import { PARENT_LINK_DAYS, PARENT_SHARE_TEXT, makeParentToken } from "@/lib/pilot/parent-link";
import { HELP_KINDS, HELP_KIND_LABEL, NAME_TAG_MAX, TEACHER_ROLES, cleanCode, cleanNameTag, type HelpKind } from "@/lib/pilot/rules";
import { markHelp, parseTracker, readTrackerRaw, subscribeTracker, updateTrackerInBrowser } from "@/lib/tracker-local";

type Note = { ok: boolean; text: string } | null;

/**
 * 「도움 받기」 — 부모님께 링크 보내기, 선생님께 요청하기.
 *  - 부모님 링크에는 어느 공고인지만 들어 있다(lib/pilot/parent-link.ts). 학생이 직접 보낸다.
 *  - 선생님 요청은 학생이 번호를 받은 선생님 한 명에게만 간다. 맞춤 설정은 보내지 않는다.
 */
export default function HelpPanel({
  programId,
  title,
  deadline,
  today,
  live,
}: {
  programId: string;
  title: string;
  deadline: string | null;
  today: string;
  /** 선생님 요청을 실제로 보낼 수 있는지(서버 설정) */
  live: boolean;
}) {
  const demo = isDemoId(programId);
  const raw = useSyncExternalStore(subscribeTracker, readTrackerRaw, () => null);
  const help = useMemo(() => parseTracker(raw)[programId]?.help, [raw, programId]);
  const [parentNote, setParentNote] = useState<Note>(null);
  const [teacherNote, setTeacherNote] = useState<Note>(null);
  const [open, setOpen] = useState(false);
  const [no, setNo] = useState("");
  const [tag, setTag] = useState("");
  const [kinds, setKinds] = useState<HelpKind[]>(["recommend"]);
  const [busy, setBusy] = useState(false);

  const token = makeParentToken(programId, today);
  const remember = (who: "parent" | "teacher") => updateTrackerInBrowser((t, now) => markHelp(t, programId, who, now));

  async function sendParent() {
    const r = await shareLink(`${location.origin}/help/parent/${token}`, PARENT_SHARE_TEXT);
    if (r === "cancelled") return;
    if (r === "failed") return setParentNote({ ok: false, text: "링크를 복사하지 못했어요. 「미리 보기」를 눌러 주소를 복사해 주세요." });
    remember("parent");
    setParentNote({ ok: true, text: r === "copied" ? "링크를 복사했어요. 부모님께 카톡이나 문자로 붙여 넣어 보내요." : "보냈어요. 부모님이 다 준비하면 링크로 알려주실 거예요." });
  }

  async function shareToTeacher() {
    const r = await shareLink(`${location.origin}/apply/${programId}`, "선생님, 이거 신청하고 싶은데 도와주실 수 있어요?");
    if (r === "cancelled") return;
    if (r === "failed") return setTeacherNote({ ok: false, text: "복사하지 못했어요. 이 화면을 선생님께 보여드려요." });
    remember("teacher");
    setTeacherNote({ ok: true, text: r === "copied" ? "부탁하는 말과 링크를 복사했어요. 선생님께 붙여 넣어 보내요." : "보냈어요." });
  }

  async function sendTeacher(e: React.FormEvent) {
    e.preventDefault();
    const teacherNo = cleanCode(no);
    const nameTag = cleanNameTag(tag);
    if (!teacherNo) return setTeacherNote({ ok: false, text: "선생님께 받은 번호를 적어 주세요." });
    if (!nameTag) return setTeacherNote({ ok: false, text: `선생님이 알아볼 별명을 ${NAME_TAG_MAX}자 안으로 적어 주세요. 전화번호는 안 돼요.` });
    if (!kinds.length) return setTeacherNote({ ok: false, text: "부탁할 것을 하나 이상 골라 주세요." });

    if (demo) {
      const role = TEACHER_ROLES.find((r) => DEMO_TEACHER_NO[r] === teacherNo);
      if (!role) return setTeacherNote({ ok: false, text: `예시 공고에서는 시연용 번호(${DEMO_TEACHER_NO.homeroom})만 쓸 수 있어요.` });
      const rest = parseDemoRequests(readDemoRequestsRaw()).filter((r) => !(r.teacherNo === teacherNo && r.programId === programId));
      const ok = saveDemoRequests([
        { id: `demo-mine-${role}-${programId}`, teacherNo, nameTag, programId, programTitle: title, deadline, kinds, status: "new", createdAt: today },
        ...rest,
      ]);
      if (ok) remember("teacher");
      return setTeacherNote(ok ? { ok: true, text: "시연용 요청을 남겼어요. 이 브라우저에서 선생님 화면을 열면 보여요." } : { ok: false, text: "이 브라우저에서는 저장이 안 돼요." });
    }

    setBusy(true);
    try {
      const res = await fetch("/api/pilot/requests", {
        method: "POST",
        headers: { ...(await bearer()), "content-type": "application/json" },
        body: JSON.stringify({ teacherNo, nameTag, kinds, programId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setTeacherNote({ ok: false, text: data.error ?? "보내지 못했어요. 다시 눌러 주세요." });
      remember("teacher");
      setTeacherNote({ ok: true, text: "보냈어요. 이 선생님 한 분에게만 보여요." });
    } catch {
      setTeacherNote({ ok: false, text: "인터넷 연결을 확인하고 다시 눌러 주세요." });
    } finally {
      setBusy(false);
    }
  }

  async function takeBack() {
    if (demo) {
      saveDemoRequests(parseDemoRequests(readDemoRequestsRaw()).filter((r) => r.programId !== programId));
      return setTeacherNote({ ok: true, text: "요청을 거뒀어요." });
    }
    const res = await fetch("/api/pilot/requests", {
      method: "DELETE",
      headers: { ...(await bearer()), "content-type": "application/json" },
      body: JSON.stringify({ programId }),
    }).catch(() => null);
    setTeacherNote(res?.ok ? { ok: true, text: "요청을 거뒀어요. 선생님 화면에서도 사라졌어요." } : { ok: false, text: "거두지 못했어요. 다시 눌러 주세요." });
  }

  const note = (n: Note) =>
    n && (
      <p role={n.ok ? "status" : "alert"} className={`text-[12.5px] leading-relaxed ${n.ok ? "font-semibold text-primary-deep" : "text-sos-num"}`}>
        {n.text}
      </p>
    );
  const outline = "w-full rounded-2xl border-[1.5px] border-primary-deep bg-white px-4 py-3 text-[14.5px] font-bold text-primary-deep hover:bg-mint";
  const input = "w-full rounded-control border border-sage-border bg-white px-3.5 py-2.5 text-[14px] text-ink";

  return (
    <section id="help" aria-labelledby="help-title" className="scroll-mt-4 space-y-4 rounded-card border border-sage-border bg-white p-5">
      <div>
        <h2 id="help-title" className="text-[15px] font-bold text-ink">
          도움 받기
        </h2>
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-60">내가 누른 공고만 보내요. 내 학년·맞춤 설정은 안 가요.</p>
      </div>

      <div className="space-y-2">
        <p className="text-[13.5px] font-bold text-ink">
          부모님 {help?.parent && <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-[11px] text-primary-deep">부탁했어요</span>}
        </p>
        <p className="text-[12.5px] leading-relaxed text-body">어떤 서류를 어디서 떼는지 적힌 링크예요. 앱을 안 깔아도 열리고, {PARENT_LINK_DAYS}일 뒤에 닫혀요.</p>
        <button type="button" onClick={sendParent} disabled={!token} className={outline}>
          부모님께 링크 보내기
        </button>
        {token && (
          <Link href={`/help/parent/${token}`} className="inline-block text-[12.5px] font-semibold text-primary-deep underline underline-offset-2">
            부모님께 보이는 화면 미리 보기
          </Link>
        )}
        {note(parentNote)}
      </div>

      <div className="space-y-2 border-t border-sage-line pt-4">
        <p className="text-[13.5px] font-bold text-ink">
          선생님 {help?.teacher && <span className="ml-1 rounded-full bg-mint px-2 py-0.5 text-[11px] text-primary-deep">부탁했어요</span>}
        </p>
        {!live && !demo ? (
          <>
            <p className="text-[12.5px] leading-relaxed text-body">추천서나 학교 서류가 필요하면 선생님께 이 공고를 보내서 부탁해 봐요.</p>
            <button type="button" onClick={shareToTeacher} className={outline}>
              선생님께 보낼 말과 링크 복사
            </button>
          </>
        ) : !open ? (
          <button type="button" onClick={() => setOpen(true)} className={outline}>
            선생님께 요청하기
          </button>
        ) : (
          <form onSubmit={sendTeacher} className="space-y-3 rounded-xl bg-sage p-3.5">
            <label className="block space-y-1">
              <span className="text-[12.5px] font-bold text-ink">선생님 번호</span>
              <input value={no} onChange={(e) => setNo(e.target.value)} placeholder={demo ? `시연용: ${DEMO_TEACHER_NO.homeroom}` : "선생님께 직접 받아요"} autoComplete="off" className={input} />
            </label>
            <label className="block space-y-1">
              <span className="text-[12.5px] font-bold text-ink">선생님이 알아볼 내 별명</span>
              <input value={tag} onChange={(e) => setTag(e.target.value)} maxLength={NAME_TAG_MAX} placeholder="예: 3반 초록이" autoComplete="off" className={input} />
            </label>
            <fieldset>
              <legend className="mb-1.5 text-[12.5px] font-bold text-ink">무엇을 부탁할까요</legend>
              <div className="flex flex-wrap gap-1.5">
                {HELP_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={kinds.includes(k)}
                    onClick={() => setKinds(kinds.includes(k) ? kinds.filter((x) => x !== k) : [...kinds, k])}
                    className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold ${kinds.includes(k) ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body"}`}
                  >
                    {HELP_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="text-[12px] leading-relaxed text-ink-60">선생님께 가는 것: 별명, 이 공고, 부탁할 것. 이 셋만 가요.</p>
            <button type="submit" disabled={busy} className="w-full rounded-2xl bg-primary-deep px-4 py-3 text-[14.5px] font-bold text-white disabled:opacity-60">
              {busy ? "보내는 중…" : demo ? "시연용으로 보내기" : "이 선생님께 보내기"}
            </button>
          </form>
        )}
        {note(teacherNote)}
        {help?.teacher && (live || demo) && (
          <button type="button" onClick={takeBack} className="text-[12px] font-semibold text-ink-60 underline">
            보낸 요청 거두기
          </button>
        )}
        {demo && help?.teacher && (
          <Link href="/teacher" className="block text-[12.5px] font-semibold text-primary-deep underline underline-offset-2">
            시연: 선생님 화면에서 확인하기 →
          </Link>
        )}
      </div>
    </section>
  );
}
