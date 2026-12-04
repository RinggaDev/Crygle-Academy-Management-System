// Standalone public layout: must never import from (dashboard) so public registration stays isolated.
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <main>{children}</main>;
}
