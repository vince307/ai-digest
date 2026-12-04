// Client-safe: no src/core import. The copy and the states of the demo sample control (FR-032).
// DESIGN-GAP 8 (demo-account): the kit has no sample control; every line below is the plan's proposal, pending the
// owner's accept-or-replace (a [human] row).
import type { MessageTone } from "./action-message";

export type DemoSampleCode =
  "sent" | "contact" | "global" | "none" | "session" | "busy" | "failed" | "uncertain" | "stale";
export type DemoSampleState = { tone: MessageTone; code: DemoSampleCode } | null;

export const DEMO_SAMPLE_LABEL = "Wyślij mi próbkę";
export const DEMO_SAMPLE_PENDING = "Wysyłanie…";

const TEXT: Record<DemoSampleCode, string> = {
  sent: "Próbka digestu wysłana na Twój adres.",
  contact: "Próbka już wysłana dziś — następna jutro.",
  global: "Demo chwilowo pełne, spróbuj jutro.",
  none: "Jeszcze nie ma wysłanego wydania.",
  session: "Sesja demo wygasła. Wejdź ponownie z adresem e-mail.",
  busy: "Portal jest chwilowo zajęty. Spróbuj za chwilę.",
  failed: "Nie udało się wysłać próbki. Spróbuj ponownie.",
  uncertain: "Nie wiemy, czy próbka dotarła. Sprawdź skrzynkę — następna jutro.",
  stale: "Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.",
};

export function demoSampleMessage(state: NonNullable<DemoSampleState>): string {
  return TEXT[state.code];
}
