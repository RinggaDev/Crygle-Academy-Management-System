import { requirePagePermission } from "@/lib/auth";
import { TeachingMonitorWorkspace } from "@/features/teaching/components/teaching-monitor-workspace";
import { getTeachingMonitorWorkspace } from "@/features/teaching/queries";

export const dynamic = "force-dynamic";

export default async function TeachingMonitorPage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    mentor?: string;
    classGroup?: string;
  }>;
}) {
  await requirePagePermission("teaching:monitor");
  const params = await searchParams;
  const month = params.month ?? "";
  const mentorId = params.mentor ?? "";
  const classGroupId = params.classGroup ?? "";

  const workspace = await getTeachingMonitorWorkspace({
    month,
    mentorId,
    classGroupId,
  });

  return (
    <TeachingMonitorWorkspace
      workspace={workspace}
      currentFilters={{
        month: workspace.selectedMonth,
        mentorId,
        classGroupId,
      }}
    />
  );
}
