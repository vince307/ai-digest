import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "AI Digest · Reading Desk" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pl" className="dark">
      <body>{children}</body>
    </html>
  );
}
