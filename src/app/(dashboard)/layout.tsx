import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { requireAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Standalone dashboard layout: must never import from (public) so public registration stays isolated.
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();

  return (
    <Suspense fallback={null}>
      <DashboardShell user={user}>{children}</DashboardShell>
    </Suspense>
  );
}
