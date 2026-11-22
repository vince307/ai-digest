"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/reading-desk/primitives";

/**
 * The error boundary of every route segment. DESIGN-GAP 8: the Reading Desk kit docs have no error page; the Polish
 * copy below is chosen here (change.md). No `AppShell`: an error on `/login` must not show the navigation. The
 * message and digest are never rendered (the server log carries the `portal: request_error` line).
 */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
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
              <Link href="/" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
                Przegląd
              </Link>
            </div>
          }
        />
      </Card>
    </main>
  );
}
