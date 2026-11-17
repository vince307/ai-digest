// Serialisable shapes handed from the share page (server) to the composer (client); no Date, no functions.
import type { AvailabilityView } from "../chat/types";

export type ShareStatusView = "generating" | "draft" | "generation_failed" | "sending" | "sent" | "uncertain";

export interface ShareView {
  id: number;
  status: ShareStatusView;
  /** A fixed word of the failed generation (`interrupted`, `error`, …), or null. */
  reason: string | null;
  subject: string;
  markdown: string;
  edited: boolean;
  language: "en" | "pl";
  /** The saved recipients as the field's text. */
  recipientsText: string;
  sentAt: string | null;
}

export interface ShareComposerProps {
  itemId: string;
  threadId: number;
  source: { title: string; url: string };
  /** The newest share of this thread, or null: the page then starts one generation when `canGenerate`. */
  share: ShareView | null;
  /** The chat guards allow a model call now. */
  canGenerate: boolean;
  /** The refusal to show when `canGenerate` is false. */
  availability: AvailabilityView;
  /** The owner's own recently sent recipients. */
  recent: string[];
  /** Names of the missing or invalid SMTP variables; empty when sending is configured. */
  smtpMissing: string[];
}

/** What the share page shows for one item and thread. */
export type SharePageView =
  | { kind: "unavailable" }
  | { kind: "no_answer" }
  | { kind: "refused"; availability: AvailabilityView }
  | ({ kind: "composer" } & ShareComposerProps);
