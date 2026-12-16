import DemoShell from "@/app/demo/_components/DemoShell";
import StudentHome from "@/app/demo/student/StudentHome";

export default function Page() {
  return (
    <DemoShell role="student">
      <StudentHome />
    </DemoShell>
  );
}
