// Serialisable shapes handed from the item page (server) to the chat pane; no Date, no functions.
export type MessageStatusView = "complete" | "streaming" | "stopped" | "interrupted" | "error" | "paused";

export interface AnswerView {
  id: number;
  content: string;
  status: MessageStatusView;
  /** The stored fixed word of how the answer ended (`auth`, `limit`, …), or null. */
  reason: string | null;
}

export interface TurnView {
  id: number;
  question: string;
  /** Assistant versions, oldest first; the last one is the current answer. */
  answers: AnswerView[];
}

export interface ThreadSummaryView {
  id: number;
  title: string;
  pinned: boolean;
}

export interface SelectedThreadView {
  id: number;
  title: string;
  pinned: boolean;
  turns: TurnView[];
}

export type AvailabilityView =
  | { state: "ok" }
  | { state: "disabled"; reason: "api_key" | "no_token" | "no_binary" }
  | { state: "no_context" | "run_active" | "budget" | "unavailable" }
  | { state: "window" | "paused"; until: string | null }
  // `size`: the pool in tokens (null where only the fixed word is known, as in a live frame).
  | { state: "pool_thread"; size: number | null }
  | { state: "pool_day"; size: number | null; until: string | null };

export interface ChatPaneProps {
  itemId: string;
  threads: ThreadSummaryView[];
  selected: SelectedThreadView | null;
  availability: AvailabilityView;
  /** The open thread has at least one complete answer: the pane offers „Podsumuj i wyślij”. */
  shareable: boolean;
}
