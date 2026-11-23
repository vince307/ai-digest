"use client";

import { ErrorView } from "@/components/reading-desk/error-view";
import { DEFAULT_THEME } from "@/components/reading-desk/theme";
import { ThemeScript } from "@/components/reading-desk/theme-script";
import { useStoredTheme } from "@/components/reading-desk/theme-toggle";
import "./globals.css";

/**
 * The error page for a failure in the root layout; it replaces the layout, so it owns `<html>` and `<body>`.
 * Same card as `error.tsx` (`ErrorView`: copy and DESIGN-GAP 8 notes). The server renders `dark`, like the root layout;
 * the head script (server-rendered) and `useStoredTheme` (client-rendered) swap in the stored theme.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useStoredTheme();
  return (
    // suppressHydrationWarning: the head script may swap the theme class before hydration.
    <html lang="pl" className={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <ErrorView
          error={error}
          kind="global"
          retry={retry}
          homeLink={
            <>
              {/* A plain anchor on purpose: the layout (and the router context) failed, a full load is the way out. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
                Przegląd
              </a>
            </>
          }
        />
      </body>
    </html>
  );
}
