import { BrandMark } from "@/components/reading-desk/brand-mark";
import { Button } from "@/components/ui/button";

// The frame of the two mailed-link pages. No `src/core` import (newsletter-imports.test.ts): the pages show a fixed
// word the door put into the URL, never data. A GET changes nothing; the button posts to the door.
// DESIGN-GAP 2 / DESIGN-GAP 3: the kit has no confirm or unsubscribe screen; the copy and the frame (the `/login/verify`
// card) are ours, awaiting acceptance (change.md).

export type Kind = "confirm" | "unsubscribe";

const MAX_TOKEN_LENGTH = 200;
const INVALID = "Ten link wygasł albo jest nieznany. Zapisz się ponownie na stronie startowej.";
const ERROR = "Nie udało się. Spróbuj ponownie za chwilę.";

const COPY: Record<Kind, { title: string; lead: string; button: string; states: Record<string, string> }> = {
  confirm: {
    title: "Potwierdź zapis",
    lead: "Potwierdź zapis na digest AI Digest.",
    button: "Potwierdź zapis",
    states: {
      ok: "Zapis potwierdzony. Najbliższe wydanie przyjdzie we wtorek albo w piątek.",
      invalid: INVALID,
      full: "Lista jest pełna. Spróbuj później.",
      error: ERROR,
    },
  },
  unsubscribe: {
    title: "Wypisz się",
    lead: "Wypisz ten adres z digestu AI Digest.",
    button: "Wypisz mnie",
    states: {
      done: "Adres usunięty. Nie dostaniesz więcej maili.",
      invalid: INVALID,
      error: ERROR,
    },
  },
};

export function NewsletterPage({ kind, token, state }: { kind: Kind; token?: string; state?: string }) {
  const copy = COPY[kind];
  // A state wins over a token; an unknown state word or an unusable token is the invalid text, and nothing is echoed.
  const known = state !== undefined && Object.hasOwn(copy.states, state) ? state : undefined;
  const usable = token !== undefined && token !== "" && token.length <= MAX_TOKEN_LENGTH;
  const showForm = state === undefined && usable;
  const text = showForm ? null : copy.states[known ?? "invalid"];
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <section className="mx-auto w-full max-w-sm rounded-2xl border bg-surface p-8 shadow-card">
        <BrandMark />
        <h1 className="mt-4 font-display text-h2">{copy.title}</h1>
        <p className="my-4 text-small text-text-muted">AI Digest · newsletter</p>
        {showForm ? (
          <form method="post" action={`/api/newsletter/${kind}`}>
            <p className="mb-4 text-small">{copy.lead}</p>
            <input type="hidden" name="token" value={token} />
            <Button type="submit" className="w-full">
              {copy.button}
            </Button>
          </form>
        ) : (
          <p role="status" className="text-small">
            {text}
          </p>
        )}
      </section>
    </main>
  );
}
