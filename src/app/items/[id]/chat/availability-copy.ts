import type { AvailabilityView } from "./types";

// DESIGN-GAP 8: the board has no chat screen and SCREENS.md has no wording for the refusal states; the headings and
// sentences below are the run's proposal (change.md lists them).
/** The refusal heading and sentence of the chat pane and the share page; null when nothing is refused. */
export function stateBlock(a: AvailabilityView): { title: string; text: string } | null {
  switch (a.state) {
    case "ok":
      return null;
    case "disabled":
      return { title: "Rozmowa niedostępna", text: "Rozmowa niedostępna: portal nie ma dostępu do subskrypcji." };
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
    case "unavailable":
      // DESIGN-GAP 10: no wording exists for a chat store that cannot be read; the sentence is the run's proposal.
      return { title: "Rozmowa niedostępna", text: "Rozmowa niedostępna: nie można odczytać zapisanych rozmów." };
  }
}
