import { requirePagePermission } from "@/lib/auth";
import { StudentImportView } from "@/features/students/components/student-import-view";
import { getStudentImportWorkspace } from "@/features/students/queries";

export const dynamic = "force-dynamic";

export default async function DashboardStudentImportPage() {
  await requirePagePermission("students:import");
  const workspace = await getStudentImportWorkspace();

  return <StudentImportView workspace={workspace} />;
}
