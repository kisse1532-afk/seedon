import DemoShell from "@/app/demo/_components/DemoShell";
import ApplyView from "@/app/demo/student/apply/ApplyView";

export default async function Page({ searchParams }: { searchParams: Promise<{ parentDone?: string | string[] }> }) {
  const { parentDone } = await searchParams;
  return (
    <DemoShell role="student">
      <ApplyView parentDone={typeof parentDone === "string" ? parentDone : undefined} />
    </DemoShell>
  );
}
