import type { Metadata } from "next";
import { ThemeScript } from "@/components/reading-desk/theme-script";
import { DEFAULT_THEME } from "@/components/reading-desk/theme";
import "./globals.css";

export const metadata: Metadata = { title: "AI Digest" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the head script may swap the theme class before hydration.
    <html lang="pl" className={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>{children}</body>
    </html>
  );
}
