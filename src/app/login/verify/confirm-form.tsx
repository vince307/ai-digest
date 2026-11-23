"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/reading-desk/brand-mark";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { guardAction } from "@/lib/guard-action";
import { confirmLogin, type ConfirmState } from "../actions";

// DESIGN-GAP: the kit has no confirm or invalid-link state; the copy is chosen here (change.md DESIGN-GAP 3). The
// GET page only renders this form: opening a link (a mail scanner prefetch) never consumes the token.
const ERRORS = {
  invalid: "Ten link jest nieważny, wygasł albo został już użyty.",
  not_configured: "Logowanie nie jest skonfigurowane na serwerze.",
  busy: "Nie udało się zalogować. Spróbuj ponownie za chwilę.",
} as const;

export function ConfirmForm({ token, next }: { token: string; next: string }) {
  const [state, action, pending] = useActionState<ConfirmState, FormData>(
    guardAction(confirmLogin, (kind): ConfirmState => ({ reason: kind === "skew" ? "stale" : "busy" })),
    null,
  );
  const reason = token === "" ? "invalid" : state?.reason;
  // A dead link shows one state whether the token was missing or refused: no confirm text, no button that cannot work.
  const confirmable = token !== "" && reason !== "invalid";
  return (
    <form action={action} className="mx-auto w-full max-w-sm rounded-2xl border bg-surface p-8 shadow-card">
      <BrandMark />
      <h1 className="mt-4 font-display text-h2">Wróć do czytelni</h1>
      <p className="my-4 text-small text-text-muted">AI Digest · dostęp prywatny</p>
      {confirmable && (
        <>
          <p className="mb-4 text-small">Potwierdź logowanie do AI Digest.</p>
          <input type="hidden" name="token" value={token} />
          <input type="hidden" name="next" value={next} />
          <Button
            type="submit"
            className="w-full"
            disabled={pending}
            aria-describedby={reason && reason !== "stale" ? "confirm-error" : undefined}
          >
            {pending ? "Logowanie…" : "Zaloguj"}
          </Button>
        </>
      )}
      {reason === "stale" && <StalePageNotice />}
      {reason && reason !== "stale" && (
        <p id="confirm-error" role="alert" className="mt-3 text-small text-destructive">
          {ERRORS[reason]}
        </p>
      )}
      {reason === "invalid" && (
        <p className="mt-3 text-small">
          <Link href="/login" className="underline">
            Poproś o nowy link
          </Link>
        </p>
      )}
    </form>
  );
}
