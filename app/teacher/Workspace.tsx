"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DemoBadge from "@/app/_components/DemoBadge";
import { Badge, ddayTone } from "@/app/_components/DdayBadge";
import NoticeTool from "@/app/notices/NoticeTool";
import { parseDemoRequests, readDemoRequestsRaw, saveDemoRequests, subscribeDemoRequests } from "@/lib/pilot/client";
import type { TeacherRequest } from "@/lib/pilot/demo";
import {
  HELP_KIND_LABEL,
  REQUEST_STATUSES,
  REQUEST_STATUS_LABEL,
  TEACHER_ROLE_LABEL,
  type RequestStatus,
  type TeacherRole,
} from "@/lib/pilot/rules";
import { daysUntil } from "@/lib/program-filter";
import LetterTool from "./LetterTool";

const TABS = [
  ["requests", "받은 요청"],
  ["notice", "안내문 올리기"],
  ["letter", "추천서 초안"],
] as const;
type Tab = (typeof TABS)[number][0];
type ListProps = { today: string; onLetter: (title: string) => void };

export default function Workspace({
  mode,
  role,
  teacherNo,
  demoRequests,
  demoNotice,
  today,
}: {
  mode: "demo" | "live";
  role: TeacherRole;
  teacherNo: string;
  demoRequests: TeacherRequest[];
  demoNotice: string;
  today: string;
}) {
  const router = useRouter();
  const demo = mode === "demo";
  const [tab, setTab] = useState<Tab>("requests");
  const [letterFor, setLetterFor] = useState("");
  const [copied, setCopied] = useState(false);
  const toLetter = (title: string) => {
    setLetterFor(title);
    setTab("letter");
  };

  async function leave() {
    await fetch("/api/pilot/teacher-session", { method: "DELETE" }).catch(() => null);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-card border border-sage-border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="text-[19px] font-extrabold text-ink">{TEACHER_ROLE_LABEL[role]} 선생님</h1>
            {demo && <DemoBadge>시연용 예시 자료</DemoBadge>}
          </div>
          <button type="button" onClick={leave} className="text-[12.5px] font-semibold text-ink-60 underline">
            {demo ? "나가기 · 역할 바꾸기" : "이 브라우저에서 나가기"}
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-mint px-3.5 py-2.5">
          <p className="text-[13px] leading-relaxed text-ink">
            내 선생님 번호 <b className="ml-1 text-[17px] tracking-wider text-primary-deep">{teacherNo}</b>
            <span className="block text-[12px] text-ink-60">도와줄 학생에게만 알려주세요. 학생이 이 번호를 적어야 요청이 와요.</span>
          </p>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(teacherNo).then(() => setCopied(true), () => setCopied(false))}
            className="shrink-0 rounded-full border border-primary-deep bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-primary-deep"
          >
            {copied ? "복사했어요" : "번호 복사"}
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="선생님 도구" className="grid grid-cols-3 gap-1 rounded-2xl bg-sage-line p-1">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="panel"
            onClick={() => setTab(id)}
            className={`rounded-xl px-2 py-2.5 text-[13.5px] font-bold ${tab === id ? "bg-white text-primary-deep shadow-card" : "text-ink-60"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
        {tab === "requests" &&
          (demo ? (
            <DemoRequests teacherNo={teacherNo} seed={demoRequests} today={today} onLetter={toLetter} />
          ) : (
            <LiveRequests today={today} onLetter={toLetter} />
          ))}
        {tab === "notice" && <NoticeTool seat={mode} sample={demo ? demoNotice : undefined} />}
        {tab === "letter" && <LetterTool key={letterFor} programTitle={letterFor} />}
      </div>
    </div>
  );
}

/** 예시 요청 + 이 브라우저에서 학생 화면으로 직접 보내 본 시연 요청 */
function DemoRequests({ teacherNo, seed, today, onLetter }: ListProps & { teacherNo: string; seed: TeacherRequest[] }) {
  const raw = useSyncExternalStore(subscribeDemoRequests, readDemoRequestsRaw, () => null);
  const mine = useMemo(() => parseDemoRequests(raw).filter((r) => r.teacherNo === teacherNo), [raw, teacherNo]);
  const [over, setOver] = useState<Record<string, RequestStatus>>({});
  const rows = [...mine, ...seed.map((r) => ({ ...r, status: over[r.id] ?? r.status }))];
  const change = (id: string, status: RequestStatus) => {
    if (mine.some((r) => r.id === id)) saveDemoRequests(parseDemoRequests(raw).map((r) => (r.id === id ? { ...r, status } : r)));
    else setOver((o) => ({ ...o, [id]: status }));
  };
  return (
    <>
      <RequestList rows={rows} today={today} onChange={change} onLetter={onLetter} />
      <p className="mt-3 text-[12.5px] leading-relaxed text-ink-60">
        직접 해보기:{" "}
        <Link href="/apply/demo-textbook#help" className="font-semibold text-primary-deep underline underline-offset-2">
          학생 화면에서 선생님께 요청 보내기 →
        </Link>
      </p>
    </>
  );
}

function LiveRequests({ today, onLetter }: ListProps) {
  const [rows, setRows] = useState<TeacherRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/pilot/teacher-requests")
      .then(async (res) => {
        const d = await res.json();
        if (!alive) return;
        if (res.ok) setRows(d.requests);
        else setError(d.error);
      })
      .catch(() => alive && setError("불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
    return () => {
      alive = false;
    };
  }, []);
  const change = async (id: string, status: RequestStatus) => {
    const res = await fetch("/api/pilot/teacher-requests", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, status }),
    }).catch(() => null);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "바꾸지 못했어요. 다시 눌러 주세요.");
    setError(null);
    setRows((r) => r?.map((x) => (x.id === id ? { ...x, status } : x)) ?? r);
  };
  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-xl bg-sos-tile px-3.5 py-2.5 text-[13px] text-sos-ink">
          {error}
        </p>
      )}
      {rows ? (
        <RequestList rows={rows} today={today} onChange={change} onLetter={onLetter} />
      ) : (
        !error && <p className="py-10 text-center text-[13px] text-meta">불러오는 중이에요…</p>
      )}
    </div>
  );
}

function RequestList({ rows, today, onChange, onLetter }: ListProps & { rows: TeacherRequest[]; onChange: (id: string, s: RequestStatus) => void }) {
  const left = rows.filter((r) => r.status !== "done").length;
  return (
    <section aria-label="받은 요청" className="space-y-3">
      <p className="text-[13px] leading-relaxed text-ink-60">
        <b className="text-ink">아직 남은 요청 {left}개</b> · 학생이 나에게 직접 보낸 공고만 보여요. 학생의 맞춤 설정이나 다른 신청은 안 보여요.
      </p>
      {rows.length === 0 && (
        <p className="rounded-card bg-white px-4 py-10 text-center text-[13.5px] leading-relaxed text-ink-60 shadow-card">
          아직 온 요청이 없어요. 위의 선생님 번호를 도와줄 학생에게 알려주세요.
        </p>
      )}
      <ul className="space-y-3">
        {rows.map((r) => {
          const d = r.deadline ? daysUntil(r.deadline, today) : null;
          return (
            <li key={r.id} className="space-y-3 rounded-card border border-sage-border bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12.5px] font-semibold text-ink-60">
                    {r.nameTag} · {Number(r.createdAt.slice(5, 7))}월 {Number(r.createdAt.slice(8))}일에 보냄
                  </p>
                  <Link href={`/apply/${r.programId}`} className="mt-0.5 block text-[15.5px] font-bold leading-snug text-ink hover:text-primary-deep">
                    {r.programTitle}
                  </Link>
                </div>
                {d !== null && <Badge tone={d < 0 ? "quiet" : ddayTone(d)}>{d < 0 ? "마감 지남" : d === 0 ? "오늘 마감" : `D-${d}`}</Badge>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {r.kinds.map((k) => (
                  <span key={k} className="rounded-full bg-mint px-2.5 py-1 text-[12px] font-bold text-primary-deep">
                    {HELP_KIND_LABEL[k]}
                  </span>
                ))}
                {r.kinds.includes("recommend") && r.status !== "done" && (
                  <button
                    type="button"
                    onClick={() => onLetter(r.programTitle)}
                    className="ml-1 text-[12.5px] font-semibold text-primary-deep underline underline-offset-2"
                  >
                    추천서 초안 만들기 →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="진행 상태">
                {REQUEST_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={s === r.status}
                    onClick={() => onChange(r.id, s)}
                    className={`rounded-xl border px-2 py-2 text-[12.5px] font-semibold ${s === r.status ? "border-primary-deep bg-primary-deep text-white" : "border-sage-border bg-white text-body hover:border-primary/50"}`}
                  >
                    {REQUEST_STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
