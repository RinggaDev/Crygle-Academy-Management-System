import { requirePagePermission } from "@/lib/auth";
import { AdmissionsInbox } from "@/features/admissions/components/admissions-inbox";
import { listAdmissionsWorkspace } from "@/features/admissions/queries";

export const dynamic = "force-dynamic";

export default async function DashboardAdmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const user = await requirePagePermission("admissions:approve");
  const params = await searchParams;

  const statusFilter = params.status ?? "all";
  const searchQuery = params.q ?? "";
  const pageNumber = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const workspace = await listAdmissionsWorkspace({
    status: statusFilter,
    q: searchQuery,
    page: pageNumber,
  });

  return (
    <AdmissionsInbox
      workspace={workspace}
      currentStatusFilter={statusFilter}
      currentQuery={searchQuery}
      isFounder={user.role === "founder"}
    />
  );
}
