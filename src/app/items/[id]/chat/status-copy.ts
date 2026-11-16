export type AnswerStatus = "complete" | "streaming" | "stopped" | "interrupted" | "error" | "paused";

// DESIGN-GAP 5: SCREENS.md names the states but not their wording; the sentences below are the run's proposal.
/** The one label of a running answer (the pane shows it once, under the live text). */
export const STREAMING_LABEL = "Generowanie odpowiedzi…";

/**
 * The line under an answer in a given state, for the saved history and the live copy alike. A sentence about kept text
 * is only true when some text was kept.
 */
export function statusLine(status: AnswerStatus, hasContent: boolean): string | null {
  switch (status) {
    case "stopped":
      return hasContent ? "Zatrzymano. Zachowano częściową odpowiedź." : "Zatrzymano.";
    case "interrupted":
      return hasContent ? "Połączenie przerwane. Zachowano otrzymany tekst." : "Połączenie przerwane.";
    case "paused":
      return hasContent ? "Rozmowa wstrzymana. Zachowano otrzymany tekst." : "Rozmowa wstrzymana.";
    case "error":
      return "Nie udało się dokończyć odpowiedzi.";
    case "streaming":
      return STREAMING_LABEL;
    default:
      return null;
  }
}
