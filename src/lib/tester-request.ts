// The client-safe words of the landing tester-request form. No src/core import: the landing stays database-free.
// Kit strings (designs/signal) are used as written (heading, eyebrow, lead); everything below is DESIGN-GAP 1 and 2:
// the kit shows a mailto button there, not a form, so the labels and status lines are ours until the owner accepts them.

export const TESTER_ENDPOINT = "/api/tester-request";
/** Mirrors `NOTE_MAX` of `src/core/tester/door.ts` (the `maxLength` attribute); the door is the real limit. */
export const NOTE_MAX = 500;

export const TESTER_COPY = {
  // DESIGN-GAP 1: labels (the address label must not contain the newsletter's „Twój adres e-mail”).
  addressLabel: "Adres do odpowiedzi",
  noteLabel: "Kilka słów o sobie (opcjonalnie)",
  consent: "Zgadzam się, żeby użyć tego adresu tylko do odpowiedzi w sprawie testów. To nie jest zapis na newsletter.",
  submit: "Wyślij prośbę",
  noscript: "Formularz wymaga włączonego JavaScriptu. Napisz na hello@ariom.cloud.",
  // DESIGN-GAP 2: status lines.
  idle: "Odpowiem na podany adres.",
  sending: "Wysyłanie prośby…",
  sent: "Prośba wysłana. Odpowiem na podany adres.",
  invalid: "Sprawdź adres e-mail i długość wiadomości.",
  limit: "Za dużo próśb w ostatniej godzinie. Spróbuj później albo napisz na hello@ariom.cloud.",
  error: "Nie udało się wysłać prośby. Spróbuj za chwilę albo napisz na hello@ariom.cloud.",
} as const;

export type TesterStatus = "sent" | "invalid" | "limit" | "error";

/** The JSON the route reads; the honeypot `website` is always sent (a human leaves it empty). */
export function testerBody(email: string, note: string, consent: boolean, website: string): string {
  return JSON.stringify({ email: email.trim(), note, consent, website });
}

/** The state a route answer maps to; anything not listed is the generic error. */
export function statusFor(httpStatus: number): TesterStatus {
  if (httpStatus === 202) return "sent";
  if (httpStatus === 400) return "invalid";
  if (httpStatus === 429) return "limit";
  return "error";
}

export function messageFor(status: TesterStatus): string {
  return TESTER_COPY[status];
}
