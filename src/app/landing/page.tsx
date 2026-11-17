import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/reading-desk/brand-mark";

// DESIGN-GAP: neither the board (2026-11-14) nor designs/docs/SCREENS.md has a landing view. The layout reuses the quiet
// single-column frame of /login; the copy is limited to the lines sourced in change.md § Design sources, and both
// await the owner's acceptance (plan row 2.9). Static on purpose: no request data, nothing from src/core
// (landing-imports.test.ts), so the logged-out `/` can never show engine state.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const STEPS = [
  { title: "Zbieranie", text: "Codziennie nowe filmy z YouTube i wpisy z blogów wybranych twórców." },
  { title: "Streszczenie", text: "Claude streszcza każdy materiał po polsku i wydaje werdykt: watch, skim albo skip." },
  { title: "Digest", text: "W piątek tygodniowy digest trafia do Ciebie jako Markdown i e-mail." },
] as const;

export default function LandingPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
      <div className="mx-auto w-full max-w-lg rounded-2xl border bg-surface p-8 shadow-card">
        <BrandMark />
        <h1 className="mt-4 font-display text-h2">AI Digest</h1>
        <p className="my-4 text-text-muted">
          Osobisty tygodniowy digest nowych filmów (YouTube) i wpisów (blogi) od wybranych twórców AI / dev-tooling,
          streszczonych po polsku z werdyktem watch/skim/skip.
        </p>
        <ol className="mb-6 list-decimal space-y-3 pl-5">
          {STEPS.map((step) => (
            <li key={step.title}>
              <span className="font-medium">{step.title}</span>
              <span className="text-small text-text-muted"> — {step.text}</span>
            </li>
          ))}
        </ol>
        <Button asChild className="w-full">
          <Link href="/login">Zaloguj</Link>
        </Button>
      </div>
    </main>
  );
}
