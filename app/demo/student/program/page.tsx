import DemoShell from "@/app/demo/_components/DemoShell";
import ProgramView from "@/app/demo/student/program/ProgramView";

export default function Page() {
  return (
    <DemoShell role="student">
      <ProgramView />
    </DemoShell>
  );
}
