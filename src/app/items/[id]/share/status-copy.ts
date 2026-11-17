import { TOKEN_REJECTED } from "../chat/status-copy";
import type { SendActionResult } from "./actions";
import type { ShareEnd } from "./use-share-stream";

// DESIGN-GAP 15: SCREENS.md has no wording for the share states below; the sentences are the run's proposal (change.md lists them).
export const REFUSAL_TEXT: Record<string, string> = {
  run_active: "Notatka wstrzymana: biegnie przebieg z harmonogramu.",
  window: "Notatka wstrzymana przed zaplanowanym przebiegiem.",
  paused: "Notatka wstrzymana: limit subskrypcji.",
  limit: "Notatka wstrzymana: limit subskrypcji.",
  budget: "Dzisiejszy limit rozmów wykorzystany.",
  // DESIGN-GAP 17: change.md decision 10 wording, as a note sentence.
  pool_day: "Notatka wstrzymana: dzisiejsza pula czatu wykorzystana. Odnowi się o północy.",
  pool_thread: "Notatka wstrzymana: pula tej rozmowy wykorzystana.",
  busy: "Trwa inna odpowiedź modelu. Spróbuj za chwilę.",
  disabled: "Notatka niedostępna: portal nie ma dostępu do subskrypcji.",
  // G2: the same sentence as the chat's.
  auth: TOKEN_REJECTED,
};

export const SEND_FAILED = "Nie udało się wysłać wiadomości. Szkic i adresy zachowano.";
export const SEND_RUNNING = "Wysyłka tej notatki już trwa.";
// DESIGN-GAP 7 (G7): the draft could not be stored; research's proposed sentence.
export const DRAFT_NOT_SAVED = "Nie zapisano szkicu. Zmiany są tylko w tej karcie.";
// DESIGN-GAP 5 (G5): a partial send; research's proposed sentences (the list of refused addresses is only shown right after the send).
export const PARTIAL_AFTER_REFRESH = "Serwer odrzucił część adresów.";
export const partialSentence = (accepted: number, total: number, rejected: string[]): string =>
  `Przekazano do wysyłki do ${accepted} z ${total} adresów. Serwer odrzucił: ${rejected.join(", ")}.`;

export function endText(end: ShareEnd, reason: string | null): string {
  if (end === "done") return "Szkic gotowy.";
  if (end === "stopped") return "Generowanie zatrzymane. Zachowano otrzymany tekst.";
  if (end === "interrupted") return "Połączenie przerwane. Zachowano otrzymany tekst.";
  return (reason && REFUSAL_TEXT[reason]) || "Nie udało się przygotować notatki.";
}

export function sendProblem(r: SendActionResult): string | null {
  switch (r.status) {
    case "sent":
    case "partial":
    case "uncertain":
      return null;
    case "invalid":
      if (r.field === "subject") return "Temat jest pusty albo za długi.";
      if (r.field === "markdown") return "Treść jest pusta albo za długa.";
      if (r.reason === "empty") return "Podaj co najmniej jeden adres odbiorcy.";
      if (r.reason === "too_many") return "Za dużo odbiorców w jednej wiadomości.";
      return r.invalid && r.invalid.length > 0
        ? `Niepoprawne adresy: ${r.invalid.join(", ")}.`
        : "Adresy odbiorców są niepoprawne.";
    case "cap":
      return "Dzienny limit wysyłek wykorzystany. Spróbuj jutro albo skopiuj treść.";
    case "smtp_unconfigured":
      return `Wysyłka niedostępna: brakuje konfiguracji SMTP (${r.names.join(", ")}).`;
    case "failed":
    case "unavailable": // the outcome is unknown when the store cannot be read: the composer refreshes and shows the stored state
      return SEND_FAILED;
    case "busy":
      return SEND_RUNNING;
    case "closed":
      return "Ta notatka została już wysłana. Wygeneruj nową, aby wysłać kolejną.";
    case "not_found":
      return "Nie znaleziono notatki.";
  }
}

/**
 * What to say after a send action that threw or answered `unavailable`: the outcome is unknown, so the stored row
 * decides (read again by the refresh). `uncertain` has its own block; a row still `draft` failed for certain; `sending`
 * is still running.
 */
export function lostSendText(rowStatus: string | undefined): string | null {
  if (rowStatus === "draft") return SEND_FAILED;
  if (rowStatus === "sending") return SEND_RUNNING;
  return null;
}
