import { requirePagePermission } from "@/lib/auth";
import { FinanceWorkspace } from "@/features/finance/components/finance-workspace";
import { getFinanceWorkspace } from "@/features/finance/queries";

export const dynamic = "force-dynamic";

export default async function DashboardFinancePage({
  searchParams,
}: {
  searchParams: Promise<{
    month?: string;
    status?: string;
    category?: string;
  }>;
}) {
  await requirePagePermission("finance:manage");
  const params = await searchParams;
  const month = params.month ?? "";
  const status = params.status ?? "all";
  const categoryId = params.category ?? "";

  const workspace = await getFinanceWorkspace({ month, status, categoryId });

  return (
    <FinanceWorkspace
      workspace={workspace}
      currentFilters={{
        month: workspace.selectedMonth,
        status,
        categoryId,
      }}
    />
  );
}
