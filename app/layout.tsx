import type { Metadata } from "next";
import { createPageMetadata } from "./siteMetadata";
import "./globals.css";

export const metadata: Metadata = {
  ...createPageMetadata(
    "/",
    "Stichting Steun de Jeugd | Geef de jeugd een kans",
    "Sinds 2014 zet Stichting Steun de Jeugd zich in voor educatie, cultuur, sport, talentontwikkeling, preventie, opvang en werk. Geef jongeren een eerlijke kans.",
  ),
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
