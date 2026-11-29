"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandMark } from "@/components/reading-desk/brand-mark";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { guardAction } from "@/lib/guard-action";
import { requestLink, type RequestState } from "./actions";

// DESIGN-GAP: the Reading Desk kit docs (Login) describes a password field; the owner logs in by a one-time e-mailed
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
  const [state, action, pending] = useActionState<RequestState, FormData>(
    guardAction(requestLink, (kind): RequestState => ({ result: kind === "skew" ? "stale" : "failed" })),
    null,
  );
  const result = state?.result;
  const error = result && result !== "sent" && result !== "stale" ? ERRORS[result] : null;
  return (
    <form action={action} className="mx-auto w-full max-w-sm rounded-2xl border bg-surface p-8 shadow-card">
      <BrandMark />
      <h1 className="mt-4 font-display text-h2">Wróć do czytelni</h1>
      <p className="my-4 text-small text-text-muted">AI Digest · dostęp prywatny</p>
      {children}
      {/* DESIGN-GAP 1 (guest-access): the kit has no guest door; the optional address field and its copy are chosen here.
          The owner leaves it empty and the form behaves exactly as before. */}
      <label htmlFor="login-address" className="mb-1 block text-small font-medium">
        Adres e-mail (dla gości)
      </label>
      <Input
        id="login-address"
        name="address"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        aria-describedby="login-address-hint"
      />
      <p id="login-address-hint" className="mt-1 mb-4 text-small text-text-muted">
        Właściciel zostawia pole puste.
      </p>
      <Button type="submit" className="w-full" disabled={pending} aria-describedby={error ? "login-error" : undefined}>
        {pending ? "Wysyłanie…" : "Wyślij link logowania"}
      </Button>
      {result === "stale" && <StalePageNotice />}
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
