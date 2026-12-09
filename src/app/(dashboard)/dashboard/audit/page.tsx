import { requirePagePermission } from "@/lib/auth";
import { AuditLogViewer } from "@/features/audit/components/audit-log-viewer";
import { listAuditLogsWorkspace } from "@/features/audit/queries";

export const dynamic = "force-dynamic";

export default async function DashboardAuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    action?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}) {
  await requirePagePermission("audit:read");
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const action = params.action ?? "";
  const dateFrom = params.dateFrom ?? "";
  const dateTo = params.dateTo ?? "";

  const workspace = await listAuditLogsWorkspace({
    page,
    action,
    dateFrom,
    dateTo,
  });

  return (
    <AuditLogViewer
      workspace={workspace}
      currentFilters={{ action, dateFrom, dateTo }}
    />
  );
}
