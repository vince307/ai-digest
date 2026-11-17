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
};

export const formText = (code: string): string => FORM_TEXT[code] ?? FORM_TEXT.failed!;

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
