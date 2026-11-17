import { formatTokens } from "@/lib/usage-format";
import type { AvailabilityView } from "./types";

const DISABLED_TEXT = {
  no_token: "Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.",
  api_key: "Rozmowa niedostępna: portal ma ustawiony klucz API zamiast subskrypcji.",
  no_binary: "Rozmowa niedostępna: w obrazie portalu brakuje programu Claude.",
} as const;

// DESIGN-GAP 8: the board has no chat screen and SCREENS.md has no wording for the refusal states; the headings and
// sentences below are the run's proposal (change.md lists them).
/** The refusal heading and sentence of the chat pane and the share page; null when nothing is refused. */
export function stateBlock(a: AvailabilityView): { title: string; text: string } | null {
  switch (a.state) {
    case "ok":
      return null;
    case "disabled":
      // DESIGN-GAP 8 (G3): one sentence per reason; `no_token` keeps the sentence the owner accepted, the other two are research's proposal.
      return { title: "Rozmowa niedostępna", text: DISABLED_TEXT[a.reason] };
    case "no_context":
      return {
        title: "Brak gotowego kontekstu",
        text: "Zapisane rozmowy pozostają dostępne. Nowa rozmowa wymaga gotowego streszczenia i tekstu materiału.",
      };
    case "run_active":
      return { title: "Rozmowa wstrzymana", text: "Rozmowa wstrzymana: biegnie przebieg z harmonogramu." };
    case "window":
      return {
        title: "Rozmowa wstrzymana",
        text: `Rozmowa wstrzymana przed zaplanowanym przebiegiem${a.until ? ` (do ${a.until})` : ""}.`,
      };
    case "paused":
      return {
        title: "Rozmowa wstrzymana",
        text: `Rozmowa wstrzymana: limit subskrypcji${a.until ? ` (do ${a.until})` : ""}.`,
      };
    case "budget":
      return { title: "Limit rozmów", text: "Dzisiejszy limit rozmów wykorzystany." };
    case "pool_thread":
      // DESIGN-GAP 17: no wording exists for the token pools; the sentences are change.md decision 10.
      return {
        title: "Pula rozmowy wykorzystana",
        text: `Ta rozmowa wykorzystała swoją pulę${a.size !== null ? ` (${formatTokens(a.size)} tokenów)` : ""}. Zacznij nową rozmowę albo zwiększ pulę w Ustawieniach.`,
      };
    case "pool_day":
      return {
        title: "Pula czatu wykorzystana",
        text: `Dzisiejsza pula czatu wykorzystana${a.size !== null ? ` (${formatTokens(a.size)} tokenów)` : ""}. Odnowi się o północy.`,
      };
    case "unavailable":
      // DESIGN-GAP 10: no wording exists for a chat store that cannot be read; the sentence is the run's proposal.
      return { title: "Rozmowa niedostępna", text: "Rozmowa niedostępna: nie można odczytać zapisanych rozmów." };
  }
}
