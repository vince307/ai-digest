"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { errorCodeLine, errorDigest, reportClientError } from "@/lib/client-error";

/**
 * The card both error boundaries render. DESIGN-GAP 8: the Reading Desk kit docs have no error page; the Polish copy
 * below is chosen here (change.md; the owner confirms it in row 2.7 of the plan). DESIGN-GAP: „Kod błędu: <kod>” and
 * „Zgłoszenie trafiło do dziennika serwera.” have no kit text either. It reports the error once through the client
 * channel and says „Zgłoszenie trafiło…” only after the server answered 2xx. A client error has no digest, so no code
 * line. The message is never rendered.
 */
export function ErrorView({
  error,
  kind,
  retry,
  homeLink,
}: {
  error: unknown;
  kind: "boundary" | "global";
  retry: () => void;
  homeLink: ReactNode;
}) {
  const digest = errorDigest(error);
  const codeLine = errorCodeLine(error);
  const [reported, setReported] = useState(false);
  useEffect(() => {
    let live = true;
    void reportClientError({ kind, error, digest }).then((ok) => {
      if (live && ok) setReported(true);
    });
    return () => {
      live = false;
    };
  }, [kind, error, digest]);
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <Card>
        <EmptyState
          title="Coś poszło nie tak"
          description="Portal nie mógł wyświetlić tej strony. Spróbuj ponownie albo odśwież stronę."
          action={
            <div className="grid gap-4">
              {codeLine && <p className="font-mono text-small text-text-muted">{codeLine}</p>}
              {reported && <p className="text-small text-text-muted">Zgłoszenie trafiło do dziennika serwera.</p>}
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" onClick={() => retry()}>
                  Spróbuj ponownie
                </Button>
                {homeLink}
              </div>
            </div>
          }
        />
      </Card>
    </main>
  );
}
