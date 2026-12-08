import { requirePagePermission } from "@/lib/auth";
import { MentorWorkspace } from "@/features/teaching/components/mentor-workspace";
import { getMentorTeachingWorkspace } from "@/features/teaching/queries";

export const dynamic = "force-dynamic";

export default async function MyClassesPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; classGroup?: string }>;
}) {
  await requirePagePermission("teaching:write_own");
  const params = await searchParams;
  const month = params.month ?? "";
  const classGroupId = params.classGroup ?? "";

  const workspace = await getMentorTeachingWorkspace({ month, classGroupId });

  return (
    <MentorWorkspace
      workspace={workspace}
      currentFilters={{
        month: workspace.selectedMonth,
        classGroupId,
      }}
      initialTab="overview"
    />
  );
}
