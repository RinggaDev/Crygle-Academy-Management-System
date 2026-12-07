import { requirePagePermission } from "@/lib/auth";
import { StudentsDirectory } from "@/features/students/components/students-directory";
import { listStudentsWorkspace } from "@/features/students/queries";

export const dynamic = "force-dynamic";

export default async function DashboardStudentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    classGroup?: string;
    program?: string;
    needsReview?: string;
    page?: string;
  }>;
}) {
  const user = await requirePagePermission("students:write");
  const params = await searchParams;

  const q = params.q ?? "";
  const status = params.status ?? "all";
  const classGroupId = params.classGroup ?? "";
  const programId = params.program ?? "";
  const needsReview =
    params.needsReview === "1" || params.needsReview === "true";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const workspace = await listStudentsWorkspace({
    q,
    status,
    classGroupId,
    programId,
    needsReview,
    page,
  });

  return (
    <StudentsDirectory
      workspace={workspace}
      currentFilters={{
        q,
        status,
        classGroupId,
        programId,
        needsReview,
      }}
      isFounder={user.role === "founder"}
    />
  );
}
