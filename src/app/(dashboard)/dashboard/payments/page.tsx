import { requirePagePermission } from "@/lib/auth";
import { PaymentsWorkspace } from "@/features/payments/components/payments-workspace";
import { listPaymentsWorkspace } from "@/features/payments/queries";

export const dynamic = "force-dynamic";

export default async function DashboardPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    classGroup?: string;
    status?: string;
    billType?: string;
    q?: string;
    page?: string;
  }>;
}) {
  const user = await requirePagePermission("payments:record");
  const params = await searchParams;

  const month = params.month ?? "";
  const classGroupId = params.classGroup ?? "";
  const status = params.status ?? "all";
  const billType = params.billType ?? "all";
  const q = params.q ?? "";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const workspace = await listPaymentsWorkspace({
    month,
    classGroupId,
    status,
    billType,
    q,
    page,
  });

  return (
    <PaymentsWorkspace
      workspace={workspace}
      currentFilters={{
        month: workspace.selectedMonth,
        classGroupId,
        status,
        billType,
        q,
      }}
      isFounder={user.role === "founder"}
    />
  );
}
