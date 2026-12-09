import { requirePagePermission } from "@/lib/auth";
import { ExportsWorkspace } from "@/features/finance/components/exports-workspace";
import { getExportsWorkspace } from "@/features/finance/queries";

export const dynamic = "force-dynamic";

export default async function DashboardExportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  await requirePagePermission("exports:run");
  const params = await searchParams;
  const workspace = await getExportsWorkspace({ month: params.month ?? "" });

  return <ExportsWorkspace workspace={workspace} />;
}
