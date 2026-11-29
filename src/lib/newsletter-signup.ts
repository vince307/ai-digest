// The client-safe words of the landing newsletter form. No src/core import: the landing stays database-free.
// Kit strings (designs/signal) are used as written; the rest is DESIGN-GAP 1, awaiting the owner's acceptance.

export const SIGNUP_ENDPOINT = "/api/newsletter/subscribe";

export const SIGNUP_COPY = {
  idle: "Potwierdzenie zapisu otrzymasz e-mailem.",
  sending: "Wysyłanie zgłoszenia…",
  sent: "Zgłoszenie przyjęte. Sprawdź skrzynkę i potwierdź zapis.",
  error: "Nie udało się wysłać zgłoszenia. Spróbuj ponownie za chwilę.",
  // DESIGN-GAP 1: not in the kit.
  privacy:
    "Adres zapisuję tylko po to, żeby wysyłać digest. Wypiszesz się jednym linkiem z każdego maila; niepotwierdzony zapis znika po 7 dniach.",
  limit: "Za dużo zgłoszeń. Spróbuj ponownie później.",
  invalid: "Sprawdź adres e-mail.",
  noscript: "Zapis wymaga włączonego JavaScriptu.",
} as const;

export type SignupStatus = "sent" | "invalid" | "limit" | "error";

/** The JSON the route reads; the honeypot `website` is always sent (a human leaves it empty). */
export function signupBody(email: string, consent: boolean, website: string): string {
  return JSON.stringify({ email: email.trim(), consent, website });
}

/** The state a route answer maps to; anything not listed is the generic error. */
export function statusFor(httpStatus: number): SignupStatus {
  if (httpStatus === 202) return "sent";
  if (httpStatus === 400) return "invalid";
  if (httpStatus === 429) return "limit";
  return "error";
}

export function messageFor(status: SignupStatus): string {
  return status === "sent"
    ? SIGNUP_COPY.sent
    : status === "invalid"
      ? SIGNUP_COPY.invalid
      : status === "limit"
        ? SIGNUP_COPY.limit
        : SIGNUP_COPY.error;
}
