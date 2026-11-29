// Client-safe: no src/core import. The one rule of FR-018: only the last action's result, success for 5 s, errors stay.
export type MessageTone = "ok" | "warning" | "error";
export type ActionMessage = { id: number; source: string; tone: MessageTone; text: string; code?: string };
export type MessageState = { current: ActionMessage | null; latestStart: number; seq: number };
export type MessageEvent =
  | { type: "start"; source: string; token: number }
  | { type: "settle"; token: number; source: string; tone: MessageTone; text: string; code?: string }
  | { type: "expire"; id: number }
  | { type: "reset" };
/** The text colour of a message tone, shared by every inline message. */
export const MESSAGE_TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;
export const SUCCESS_MS = 5000;
export const initialMessageState: MessageState = { current: null, latestStart: 0, seq: 0 };

export function reduceMessage(state: MessageState, event: MessageEvent): MessageState {
  switch (event.type) {
    case "start":
      return { ...state, current: null, latestStart: event.token };
    case "settle": {
      if (event.token < state.latestStart) return state;
      const seq = state.seq + 1;
      const tone: MessageTone = event.code === "stale" ? "error" : event.tone;
      const current: ActionMessage = { id: seq, source: event.source, tone, text: event.text };
      if (event.code !== undefined) current.code = event.code;
      return { ...state, current, seq };
    }
    case "expire":
      return state.current?.id === event.id ? { ...state, current: null } : state;
    case "reset":
      // Raise the floor: a settle still in flight from before the reset (an older token) is dropped, the next start's
      // token (the provider's counter + 1) is accepted.
      return { current: null, latestStart: state.latestStart + 1, seq: state.seq };
  }
}

export function expiryOf(message: ActionMessage): number | null {
  return message.tone === "ok" ? SUCCESS_MS : null;
}

export function toastText(state: MessageState): string {
  return state.current?.tone === "ok" ? state.current.text : "";
}

export function inlineFor(state: MessageState, source: string): ActionMessage | null {
  const m = state.current;
  return m !== null && m.source === source && m.tone !== "ok" ? m : null;
}

/** A box in viewport coordinates (the fields of `DOMRect` the placement reads). */
export type Box = { top: number; bottom: number; left: number; right: number };

/**
 * Row 4.7 (visual gate): the toast never covers the control that started the action. `toast` is the toast's own box
 * (its height and horizontal extent; the vertical position is recomputed for the bottom placement), `anchor` the pressed
 * control, `inset` the toast's distance from the viewport bottom. True means the bottom placement would cover the anchor,
 * so the toast moves to the top of the viewport.
 */
export function toastCoversAnchor(toast: Box, anchor: Box, viewportHeight: number, inset: number): boolean {
  const bottom = viewportHeight - inset;
  const top = bottom - (toast.bottom - toast.top);
  const across = Math.min(toast.right, anchor.right) > Math.max(toast.left, anchor.left);
  const down = Math.min(bottom, anchor.bottom) > Math.max(top, anchor.top);
  return across && down;
}
