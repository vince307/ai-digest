"use client";

import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { DEFAULT_THEME } from "@/components/reading-desk/theme";
import { ThemeScript } from "@/components/reading-desk/theme-script";
import { useStoredTheme } from "@/components/reading-desk/theme-toggle";
import "./globals.css";

/**
 * The error page for a failure in the root layout; it replaces the layout, so it owns `<html>` and `<body>`.
 * DESIGN-GAP 8: same copy as `error.tsx`, chosen here (change.md). The server renders `dark`, like the root layout;
 * the head script (server-rendered) and `useStoredTheme` (client-rendered) swap in the stored theme.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  useStoredTheme();
  return (
    // suppressHydrationWarning: the head script may swap the theme class before hydration.
    <html lang="pl" className={DEFAULT_THEME} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <main className="mx-auto max-w-xl px-4 py-16">
          <Card>
            <EmptyState
              title="Coś poszło nie tak"
              description="Portal nie mógł wyświetlić tej strony. Błąd został zapisany w dzienniku serwera."
              action={
                <div className="flex flex-wrap items-center gap-4">
                  <Button type="button" onClick={() => retry()}>
                    Spróbuj ponownie
                  </Button>
                  {/* A plain anchor on purpose: the layout (and the router context) failed, a full load is the way out. */}
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                  <a href="/" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
                    Przegląd
                  </a>
                </div>
              }
            />
          </Card>
        </main>
      </body>
    </html>
  );
}
