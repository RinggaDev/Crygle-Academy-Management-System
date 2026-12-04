// Standalone dashboard layout: must never import from (public) so public registration stays isolated.
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <main>{children}</main>;
}
