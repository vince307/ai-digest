import type { SourceFormState } from "./types";

// DESIGN-GAP: the kit has no source messages; every line below is chosen here, one per action code (change.md DESIGN-GAP 10).
const CODE: Record<Exclude<NonNullable<SourceFormState>["code"], "stale">, string> = {
  added: "Dodano źródło. Pierwsze wpisy pojawią się po najbliższym pobieraniu.",
  removed: "Usunięto źródło.",
  invalid_input: "Podaj @nazwę kanału YouTube albo adres kanału RSS/Atom.",
  not_channel: "Podaj adres kanału, nie filmu ani innej strony YouTube.",
  duplicate: "To źródło już jest na liście.",
  alias: "Ten kanał jest już na liście pod inną nazwą.",
  not_feed: "Pod tym adresem nie ma kanału RSS ani Atom.",
  http_status: "Serwer pod tym adresem odpowiedział błędem. Sprawdź adres.",
  channel_not_found: "Nie znaleziono takiego kanału YouTube.",
  no_handle: "Ten kanał nie ma @nazwy. Podaj adres z @nazwą.",
  blocked_address: "Ten adres nie jest publicznym adresem internetowym i nie można go dodać.",
  not_listed: "Tego źródła już nie ma na liście.",
  last_channel: "Nie można usunąć ostatniego kanału YouTube.",
  no_key: "Kanały YouTube są niedostępne: portal nie ma klucza YouTube.",
  temporary: "Źródło chwilowo nie odpowiada. Spróbuj ponownie później.",
  busy: "Lista źródeł jest właśnie zmieniana. Spróbuj ponownie za chwilę.",
  failed: "Nie udało się wykonać operacji. Spróbuj ponownie.",
  unavailable: "Lista źródeł jest niedostępna.",
};

const WARNING = {
  duplicate_check_incomplete: "Nie udało się sprawdzić wszystkich obecnych kanałów pod kątem duplikatu.",
  no_videos: "Kanał nie ma jeszcze żadnych filmów.",
  cache_not_updated: "Pamięć podręczna kanałów nie została zaktualizowana.",
} as const;

/** The Polish lines a result shows: the code's sentence, then one per warning. A stale page has none: it shows the refresh notice. */
export function messageLines(state: NonNullable<SourceFormState>): string[] {
  if (state.code === "stale") return [];
  return [CODE[state.code], ...(state.warnings ?? []).map((w) => WARNING[w])];
}

export const channelsUnavailableNote =
  "Kanały YouTube są niedostępne: portal nie ma klucza YouTube. Blogi można dodawać bez zmian.";

/**
 * The line a failed removal shows: the list being unavailable has its own sentence, every other failure the caller's
 * `fallback` (the kit's line; passed in because `confirm-outcome` is client-only and this module is read by the server page).
 */
export function confirmFailureMessage(state: SourceFormState, fallback: string): string {
  return state && state.code === "unavailable" ? CODE.unavailable : fallback;
}
