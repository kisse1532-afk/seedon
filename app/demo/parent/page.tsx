import DemoShell from "@/app/demo/_components/DemoShell";
import ParentView from "@/app/demo/parent/ParentView";

export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string | string[] }> }) {
  const { s } = await searchParams;
  // 주소에 든 글자는 정해진 모양(영문 소문자·숫자 8자)일 때만 쓴다
  const linkSession = typeof s === "string" && /^[a-z0-9]{8}$/.test(s) ? s : undefined;
  return (
    <DemoShell role="parent" linkSession={linkSession}>
      <ParentView linkSession={linkSession} />
    </DemoShell>
  );
}
