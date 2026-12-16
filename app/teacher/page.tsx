import type { Metadata } from "next";
import Logo from "@/app/_components/Logo";
import { DEMO_SCHOOL_CODE, DEMO_TEACHER_NO, demoNoticeText, demoRequests } from "@/lib/pilot/demo";
import { pilotLive, teacherSession } from "@/lib/pilot/server";
import { todayKST } from "@/lib/program-filter";
import JoinForm from "./JoinForm";
import Workspace from "./Workspace";

/** 선생님 화면 — 학교 초대 코드와 역할만으로 들어온다. 요청은 학생이 나에게 직접 보낸 것만 보인다. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "선생님 화면", robots: { index: false, follow: false } };

export default async function TeacherPage() {
  const me = await teacherSession();
  const today = todayKST();
  return (
    <div className="min-h-screen bg-sage pb-14">
      <header className="bg-seed-950 px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <Logo tone="dark" height={28} />
          <span className="text-[12.5px] font-semibold text-seed-mint">선생님</span>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 pt-6">
        {me ? (
          <Workspace
            mode={me.mode}
            role={me.role}
            teacherNo={me.mode === "live" ? me.teacherNo : DEMO_TEACHER_NO[me.role]}
            demoRequests={me.mode === "demo" ? demoRequests(me.role, today) : []}
            demoNotice={demoNoticeText(today)}
            today={today}
          />
        ) : (
          <JoinForm demoCode={DEMO_SCHOOL_CODE} live={pilotLive()} />
        )}
      </div>
    </div>
  );
}
