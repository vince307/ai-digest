// The client-safe words of the landing „Wypróbuj demo” block. No src/core import: the landing stays database-free.
// The kit (designs/signal) has no demo screen, so everything here is DESIGN-GAP 1 (block copy), 2 (consent, OQ6: the
// owner accepts it in a [human] row) and the PRD strings (heading from US-04, the full line from FR-030).

export const DEMO_ENDPOINT = "/api/demo/request";

export const DEMO_COPY = {
  // DESIGN-GAP 1: block copy (the labels must not contain the newsletter's „Twój adres e-mail” nor the tester's „Adres do odpowiedzi”).
  eyebrow: "DEMO",
  heading: "Wypróbuj demo",
  lead: "Zobacz AI Digest od środka: podgląd tylko do odczytu. Podaj adres, a dostaniesz link do wejścia. To nie jest zapis na newsletter.",
  addressLabel: "Adres do linku demo",
  submit: "Wyślij link do demo",
  noscript: "Formularz wymaga włączonego JavaScriptu. Napisz na hello@ariom.cloud.",
  // DESIGN-GAP 2 (OQ6): the consent notice, pending the owner's acceptance.
  consent:
    "Zgadzam się, by ARIOM (administrator danych, hello@ariom.cloud) przechowywał mój adres przez 12 miesięcy od ostatniego wejścia, by wysłać mi link do demo i skontaktować się ze mną w sprawie AI Digest. Mogę w każdej chwili poprosić o usunięcie adresu.",
  idle: "Link działa 15 minut.",
  sending: "Wysyłanie linku…",
  sent: "Sprawdź skrzynkę — link działa 15 minut.",
  // PRD FR-030.
  full: "Demo chwilowo pełne, spróbuj jutro",
  invalid: "Sprawdź adres e-mail i zgodę.",
  error: "Nie udało się wysłać linku. Spróbuj za chwilę albo napisz na hello@ariom.cloud.",
} as const;

export type DemoStatus = "sent" | "full" | "invalid" | "error";

/** The JSON the route reads; the honeypot `website` is always sent (a human leaves it empty). */
export function demoBody(email: string, consent: boolean, website: string): string {
  return JSON.stringify({ email: email.trim(), consent, website });
}

/** The state a route answer maps to; anything not listed (a closed door, a fault) is the generic error. */
export function statusFor(httpStatus: number): DemoStatus {
  if (httpStatus === 202) return "sent";
  if (httpStatus === 429) return "full";
  if (httpStatus === 400) return "invalid";
  return "error";
}

export function messageFor(status: DemoStatus): string {
  return DEMO_COPY[status];
}
