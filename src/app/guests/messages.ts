import type { GuestFormState } from "./types";

// DESIGN-GAP 2 (guest-access): the kit has no guests view; every line below is the plan's proposal, one per action code.
const CODE: Record<NonNullable<GuestFormState>["code"], string> = {
  invited: "Zaproszenie wysłane.",
  reinvited: "Zaproszenie wysłane ponownie.",
  disabled: "Gość wyłączony.",
  enabled: "Gość włączony.",
  removed: "Gość usunięty.",
  // DESIGN-GAP 11 (demo-account): the contacts section copy is the plan's proposal.
  contact_removed: "Kontakt usunięty.",
  contact_not_found: "Tego kontaktu już nie ma na liście.",
  invalid: "Podaj jeden poprawny adres e-mail.",
  owner: "To jest adres właściciela portalu.",
  exists: "Ten adres jest już na liście gości.",
  cap: "Limit 10 gości.",
  config: "Poczta portalu nie jest skonfigurowana, więc zaproszenie nie może wyjść.",
  not_found: "Tego gościa już nie ma na liście.",
  state: "Ta operacja nie pasuje do obecnego stanu gościa.",
  send_failed: "Nie udało się wysłać zaproszenia. Spróbuj ponownie.",
  busy: "Lista gości jest właśnie zmieniana. Spróbuj ponownie za chwilę.",
  failed: "Nie udało się wykonać operacji. Spróbuj ponownie.",
  stale: "Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.",
};

export function guestMessage(state: NonNullable<GuestFormState>): string {
  return CODE[state.code];
}

/** The line a failed removal shows in the confirm dialog. */
export function removeFailureMessage(state: GuestFormState, fallback: string): string {
  return state && state.code !== "failed" ? CODE[state.code] : fallback;
}
