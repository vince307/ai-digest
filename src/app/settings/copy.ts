import { errorText, pausedText } from "../items/[id]/chat/status-copy";

// DESIGN-GAP: the board and the kit have no settings screen, so no wording exists for these controls. The labels use
// FR-011's words (filtry, długość, wiek, prompty streszczania, model, podgląd, przywróć); every other sentence below is
// this run's proposal and is listed in change.md (DESIGN-GAP S-07 copy).

export const PAGE_TITLE = "Ustawienia";
// DESIGN-GAP 18 (usage-metering, change.md): the kit has no „Pula czatu” card and no wording for it; the title, the labels,
// the hints and the not-a-bill note are this run's proposal. The USD figure is the SDK's API-price estimate, never a bill.
export const POOL_TITLE = "Pula czatu";
export const POOL_INTRO =
  "Pula to liczba tokenów (wejście, wyjście i pamięć podręczna), jaką czat, notatka dla zespołu i podgląd mogą zużyć. Dzienna pula odnawia się o północy czasu warszawskiego; pula wątku dotyczy jednej rozmowy. Nocne streszczanie nie jest nią ograniczane.";
export const USD_NOTE = "równowartość ceny API, subskrypcja nie nalicza opłat za wywołanie";
export const UNAVAILABLE_TEXT = "Niedostępne: nie można odczytać zapisanych ustawień.";

// DESIGN-GAP G1/G2 (digest-recipients-test-mail, change.md): the kit has no „Adresy digestu” card and no test-mail control;
// the hint and „Przekazano do wysyłki” come from the kit (SCREENS.md), every other sentence is this run's proposal.
export const RECIPIENTS_TITLE = "Adresy digestu";
export const RECIPIENTS_INTRO =
  "Na te adresy silnik wysyła piątkowy digest. Adres logowania i adres alertów ustawia się tylko na serwerze.";
export const RECIPIENTS_HINT = "Kolejne oddziel przecinkiem lub średnikiem.";
export const RECIPIENTS_SERVER = "Obowiązuje adres z serwera (MAIL_TO).";
export const TEST_TRANSPORT_NOTE =
  "Mail testowy idzie przez konfigurację SMTP portalu. Piątkowy digest wysyła silnik z własną kopią tej konfiguracji, którą codziennie sprawdza poranny przebieg.";

// DESIGN-GAP (OB-231, portal-client-errors change.md): a word the copy does not know is not „nie udało się zapisać”; the
// neutral sentence sends the owner to the page's real state. This run's proposal.
export const NEUTRAL_TEXT = "Nie udało się ustalić wyniku. Odśwież stronę, żeby sprawdzić stan.";

const FORM_TEXT: Record<string, string> = {
  filters_saved: "Zapisano filtry. Obowiązują od następnego pobierania.",
  model_saved: "Zapisano model. Obowiązuje od następnego przebiegu.",
  pool_saved: "Zapisano pulę. Obowiązuje od następnej wiadomości w czacie.",
  prompt_saved: "Zapisano nową wersję promptu. Obowiązuje od następnego przebiegu.",
  restored: "Przywrócono wybraną wersję jako nową. Obowiązuje od następnego przebiegu.",
  reset: "Przywrócono domyślny prompt. Obowiązuje od następnego przebiegu.",
  out_of_range: "Wartość poza dozwolonym zakresem.",
  invalid_input: "Podaj liczby całkowite.",
  empty: "Prompt jest pusty.",
  too_long: "Prompt jest za długi.",
  nul: "Prompt zawiera niedozwolony znak.",
  unchanged: "Bez zmian: ten tekst jest już aktywny.",
  not_found: "Nie znaleziono tej wersji.",
  unknown_model: "Nieznany model.",
  busy: "Zapis jest zajęty. Spróbuj za chwilę.",
  unavailable: "Niedostępne: nie można odczytać ustawień.",
  failed: "Nie udało się zapisać.",
  recipients_saved: "Zapisano. Piątkowy digest pójdzie na te adresy.",
  recipients_default: "Przywrócono adres z serwera. Piątkowy digest pójdzie na niego.",
};

const RECIPIENT_TEXT: Record<string, string> = {
  empty: "Podaj co najmniej jeden poprawny adres.",
  invalid: "Podaj co najmniej jeden poprawny adres.",
  too_many: "Najwyżej 10 adresów.",
  unchanged: "Te adresy są już zapisane.",
};

/** The recipients form's sentence; a refused `invalid` names the addresses the owner typed. */
export function recipientsText(code: string, invalid?: string[]): string {
  const base = RECIPIENT_TEXT[code] ?? formText(code);
  return code === "invalid" && invalid && invalid.length > 0 ? `${base} Niepoprawne: ${invalid.join(", ")}.` : base;
}

const TEST_TEXT: Record<string, string> = {
  sent: "Przekazano do wysyłki. Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie dostarczenia.",
  partial: "Serwer SMTP odrzucił część adresów",
  failed: "Nie udało się wysłać. Spróbuj później.",
  uncertain: "Nie wiadomo, czy wiadomość wyszła. Sprawdź skrzynkę przed kolejną próbą.",
  cap: "Wyczerpano dzisiejszy limit maili testowych (5).",
  no_list: "Najpierw zapisz adresy: portal nie widzi adresu z serwera.",
  smtp_config: "Portal nie ma konfiguracji SMTP.",
  store: UNAVAILABLE_TEXT,
  busy: "Mail testowy jest już wysyłany. Poczekaj na wynik.",
};

export function testMailText(code: string, rejected?: string[]): string {
  if (code === "partial")
    return `${TEST_TEXT.partial}${rejected && rejected.length > 0 ? `: ${rejected.join(", ")}` : ""}.`;
  return TEST_TEXT[code] ?? NEUTRAL_TEXT;
}

export const formText = (code: string): string => FORM_TEXT[code] ?? NEUTRAL_TEXT;

const PREVIEW_TEXT: Record<string, string> = {
  invalid: "Nie można uruchomić podglądu: sprawdź tekst promptu i model.",
  no_text: "Ten materiał nie ma tekstu do streszczenia.",
  unavailable: "Podgląd niedostępny: nie można odczytać ustawień ani materiału.",
  busy: "Trwa inna odpowiedź modelu. Spróbuj za chwilę.",
};

export type PreviewEnd = "done" | "stopped" | "paused" | "error" | "interrupted";

/** The one announcement of how a preview ended; refusals reuse the chat's sentences. */
export function previewEndText(end: PreviewEnd, reason: string | null, untilIso: string | null): string {
  switch (end) {
    case "done":
      return "Podgląd gotowy. Nic nie zostało zapisane.";
    case "stopped":
      return "Podgląd zatrzymany.";
    case "interrupted":
      return "Połączenie przerwane.";
    case "paused":
      return pausedText(reason, untilIso) ?? "Podgląd wstrzymany.";
    case "error":
      // `disabled` (no token, API key, no binary) arrives as an error frame; it keeps the chat's refusal sentence.
      if (reason === "disabled") return pausedText(reason, untilIso) ?? errorText(reason);
      return (reason && PREVIEW_TEXT[reason]) || errorText(reason);
  }
}

// DESIGN-GAP 4 (newsletter-signup, change.md): the kit has no „Subskrybenci” card; the title, tile labels, the cap aside,
// the removal field, the dialog note and the result sentences are this run's proposal.
export const SUBSCRIBERS_TITLE = "Subskrybenci";
export const SUBSCRIBERS_INTRO =
  "Osoby zapisane z publicznej strony. Lista adresów nie jest tu pokazywana: widać tylko liczby, a usunąć można jeden adres po wpisaniu go.";
export const SUBSCRIBERS_NOTE = "Usunięty adres traci zapis i nie dostanie kolejnych wiadomości.";
const SUBSCRIBER_TEXT: Record<string, string> = {
  not_found: "Nie ma takiego subskrybenta.",
  invalid: "Podaj poprawny adres e-mail.",
  busy: "Zapis jest zajęty. Spróbuj za chwilę.",
  failed: "Nie udało się usunąć.",
};
export const subscriberText = (code: string): string => SUBSCRIBER_TEXT[code] ?? NEUTRAL_TEXT;
