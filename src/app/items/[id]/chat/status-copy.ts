import { warsawClock } from "@/lib/warsaw-clock";
import { stateBlock } from "./availability-copy";
import type { AvailabilityView } from "./types";

export type AnswerStatus = "complete" | "streaming" | "stopped" | "interrupted" | "error" | "paused";

// DESIGN-GAP 5: SCREENS.md names the states but not their wording; the sentences below are the run's proposal.
/** The one label of a running answer (the pane shows it once, under the live text). */
export const STREAMING_LABEL = "Generowanie odpowiedzi…";

/**
 * The line under an answer in a given state, for the saved history and the live copy alike. A sentence about kept text
 * is only true when some text was kept. A saved answer the subscription refused (`reason` `auth`) keeps the G2 sentence
 * the live turn announced, so a reload never turns it into the generic failure.
 */
export function statusLine(status: AnswerStatus, hasContent: boolean, reason: string | null = null): string | null {
  switch (status) {
    case "stopped":
      return hasContent ? "Zatrzymano. Zachowano częściową odpowiedź." : "Zatrzymano.";
    case "interrupted":
      return hasContent ? "Połączenie przerwane. Zachowano otrzymany tekst." : "Połączenie przerwane.";
    case "paused":
      return hasContent ? "Rozmowa wstrzymana. Zachowano otrzymany tekst." : "Rozmowa wstrzymana.";
    case "error":
      return reason === "auth" ? TOKEN_REJECTED : GENERIC_ERROR;
    case "streaming":
      return STREAMING_LABEL;
    default:
      return null;
  }
}

// DESIGN-GAP 9 (G2): the revoked or rejected subscription token has no wording in the kit; the sentence is research's proposal (change.md).
export const TOKEN_REJECTED = "Rozmowa niedostępna: subskrypcja odrzuciła token portalu.";
// G1: the busy sentence is the share page's existing one.
export const BUSY_TEXT = "Trwa inna odpowiedź modelu. Spróbuj za chwilę.";
export const GENERIC_ERROR = "Nie udało się dokończyć odpowiedzi.";

/** The refusal sentence for a `paused` frame's fixed word (the same sentences as the page's state block), or null. */
export function pausedText(reason: string | null, untilIso: string | null): string | null {
  const until = untilIso ? warsawClock(untilIso) : null;
  let view: AvailabilityView;
  switch (reason) {
    case "limit":
    case "paused":
      view = { state: "paused", until };
      break;
    case "window":
      view = { state: "window", until };
      break;
    case "pool_thread":
      view = { state: "pool_thread", size: null };
      break;
    case "pool_day":
      view = { state: "pool_day", size: null, until };
      break;
    case "run_active":
    case "budget":
    case "no_context":
    case "unavailable":
      view = { state: reason };
      break;
    case "disabled":
      view = { state: "disabled", reason: "no_token" };
      break;
    default:
      return null;
  }
  return stateBlock(view)?.text ?? null;
}

/** The sentence of an `error` frame's fixed word. */
export function errorText(reason: string | null): string {
  if (reason === "auth") return TOKEN_REJECTED;
  if (reason === "busy") return BUSY_TEXT;
  return GENERIC_ERROR;
}

/** The one announcement of how a live turn ended, from the end and the fixed word the route sent with it. */
export function endAnnouncement(
  end: "done" | "stopped" | "interrupted" | "error" | "paused",
  reason: string | null,
  untilIso: string | null,
): string {
  switch (end) {
    case "done":
      return "Odpowiedź gotowa.";
    case "stopped":
      return "Generowanie zatrzymane.";
    case "interrupted":
      return "Połączenie przerwane.";
    case "error":
      return errorText(reason);
    case "paused":
      return pausedText(reason, untilIso) ?? "Rozmowa wstrzymana.";
  }
}
