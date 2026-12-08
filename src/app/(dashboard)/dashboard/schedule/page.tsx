import { AuthorizationError, requireAuth } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ScheduleWorkspace } from "@/features/schedule/components/schedule-workspace";
import { getScheduleWorkspace } from "@/features/schedule/queries";

export const dynamic = "force-dynamic";

export default async function DashboardSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    classGroup?: string;
    mentor?: string;
    q?: string;
  }>;
}) {
  const user = await requireAuth();
  const canManage = can(user.role, "schedule:manage");
  const canReadOwn = can(user.role, "teaching:write_own");

  if (!canManage && !canReadOwn) {
    throw new AuthorizationError(
      "Anda tidak memiliki izin untuk mengakses jadwal kelas.",
      "FORBIDDEN"
    );
  }

  const params = await searchParams;
  const month = params.month ?? "";
  const classGroupId = params.classGroup ?? "";
  const mentorId = params.mentor ?? "";
  const q = params.q ?? "";

  const workspace = await getScheduleWorkspace({
    month,
    classGroupId,
    mentorId,
    q,
  });

  return (
    <ScheduleWorkspace
      workspace={workspace}
      currentFilters={{
        month: workspace.selectedMonth,
        classGroupId,
        mentorId,
        q,
      }}
    />
  );
}
