import DemoShell from "@/app/demo/_components/DemoShell";
import TeacherView from "@/app/demo/teacher/TeacherView";

export default function Page() {
  return (
    <DemoShell role="teacher">
      <TeacherView />
    </DemoShell>
  );
}
