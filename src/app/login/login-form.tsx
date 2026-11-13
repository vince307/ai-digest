"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { requestLink, type RequestState } from "./actions";

// DESIGN-GAP: designs/docs/SCREENS.md § Login describes a password field; the owner logs in by a one-time e-mailed
// link, so there is no field and the copy of every state below is chosen here (change.md DESIGN-GAPs 1, 2, 4).
const ERRORS = {
  throttled: "Zbyt wiele próśb o link. Spróbuj ponownie za kilka minut.",
  not_configured: "Logowanie nie jest skonfigurowane na serwerze.",
  failed: "Nie udało się wysłać linku. Spróbuj ponownie za chwilę.",
  busy: "Nie udało się wysłać linku. Spróbuj ponownie za chwilę.",
} as const;

// `children` carries the hidden `next` field: it streams in behind a Suspense boundary (search params are request data)
// while the form itself stays in the static shell, so a click before the stream settles never loses the form state.
export function LoginForm({ children }: { children: ReactNode }) {
  const [state, action, pending] = useActionState<RequestState, FormData>(requestLink, null);
  const result = state?.result;
  const error = result && result !== "sent" ? ERRORS[result] : null;
  return (
    <form action={action} className="mx-auto w-full max-w-sm border-y py-8">
      {/* eslint-disable-next-line @next/next/no-img-element -- static kit SVG, no optimisation needed */}
      <img src="/reading-desk-mark.svg" alt="" width={32} height={32} />
      <h1 className="mt-4 font-display text-h2">Wróć do czytelni</h1>
      <p className="my-4 text-small text-text-muted">AI Digest · dostęp prywatny</p>
      {children}
      <Button type="submit" className="w-full" disabled={pending} aria-describedby={error ? "login-error" : undefined}>
        {pending ? "Wysyłanie…" : "Wyślij link logowania"}
      </Button>
      {error && (
        <p id="login-error" role="alert" className="mt-3 text-small text-destructive">
          {error}
        </p>
      )}
      {result === "sent" && (
        <p role="status" className="mt-3 text-small text-text-muted">
          Jeśli logowanie jest dozwolone, link jest już w drodze. Sprawdź skrzynkę — link działa 15 minut i tylko raz.
        </p>
      )}
    </form>
  );
}
