"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/client-error";
import "./landing.css";

// The error boundary of the public landing: it replaces the page, so it brings its own root and stylesheet and imports
// nothing from src/core, the session or the portal's ErrorView (landing-imports.test.ts). The login link is a plain
// anchor on purpose: a full navigation leaves the broken tree, a Next link would stay inside it.
// DESIGN-GAP: the kit has no landing error state; the sentence below is chosen here (change.md). The title and the
// button label are the portal boundary's accepted copy. No „Zgłoszenie trafiło…” promise: a visitor has no use for it.
export default function LandingError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    void reportClientError({ kind: "boundary", error });
  }, [error]);
  return (
    <div className="dark signal-landing">
      <main className="wrap boundary">
        <h1>Coś poszło nie tak</h1>
        <p className="lead">Nie udało się wyświetlić tej strony. Odśwież ją albo przejdź do logowania.</p>
        <div className="actions">
          <a className="button primary" href="/login">
            Zaloguj
          </a>
          <button type="button" className="button secondary" onClick={() => retry()}>
            Spróbuj ponownie
          </button>
        </div>
      </main>
    </div>
  );
}
