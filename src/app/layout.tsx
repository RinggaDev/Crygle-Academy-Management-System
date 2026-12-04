import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Crygle Academy",
  description: "Crygle Academy management system",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
