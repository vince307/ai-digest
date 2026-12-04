import type { ReactNode } from "react";
import { POOL_TITLE, RECIPIENTS_TITLE, SUBSCRIBERS_TITLE } from "./copy";

// DESIGN-GAP: the Signal package draws three sections; the production page has six (Adresy digestu is
// production-only, Pula czatu and the second prompt too), so the index keeps seven entries (the newsletter card is 07), numbered 01-07 like the
// section cards (change.md DESIGN-GAP S-07 layout).
const SECTIONS = [
  { id: "recipients", label: RECIPIENTS_TITLE },
  { id: "filters", label: "Filtry" },
  { id: "model", label: "Model" },
  { id: "pool", label: POOL_TITLE },
  { id: "prompt-summarise", label: "Prompt filmów" },
  { id: "prompt-summarise-post", label: "Prompt wpisów" },
  { id: "subscribers", label: SUBSCRIBERS_TITLE },
] as const;

/** The section index and the column of cards, shared by the owner's page and the demo view. */
export function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5 nav:flex-row nav:items-start wide:gap-8">
      <nav
        aria-label="Sekcje ustawień"
        className="nav:sticky nav:top-6 nav:max-h-dvh nav:w-section-index-narrow nav:shrink-0 nav:overflow-y-auto wide:w-section-index"
      >
        <ul className="flex gap-1.5 overflow-x-auto whitespace-nowrap nav:flex-col nav:overflow-visible">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex min-h-11 items-center rounded-sm px-3 py-2.5 text-small text-text-muted hover:bg-watch-background hover:text-accent focus-visible:bg-watch-background focus-visible:text-accent"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 space-y-5">{children}</div>
    </div>
  );
}
