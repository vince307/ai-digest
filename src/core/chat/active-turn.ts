import { randomUUID } from "node:crypto";
import type { ChatReason, MessageStatus } from "../db/chat";

// The running turn of this process. Kept apart from `turn.ts`, whose prompt path uses `import.meta.url` and cannot be
// bundled into the item page's prerender pass; the Server Action that stops a turn imports only this module.

export interface Active {
  id: string;
  controller: AbortController;
  end: { status: Exclude<MessageStatus, "streaming" | "complete">; reason: ChatReason } | null;
}
// Next.js bundles a route handler and a Server Action as separate module graphs of one process, so a plain
// module variable would be two variables: the running turn lives on `globalThis`, shared by every copy of this module.
const SLOT = Symbol.for("ai-digest.chat.active-turn");
const slot = globalThis as unknown as { [SLOT]?: { active: Active | null } };
const state = (slot[SLOT] ??= { active: null });

/** Registers a new running turn, or null when one is already running (one turn per process). */
export function beginTurn(): Active | null {
  if (state.active) return null;
  state.active = { id: randomUUID(), controller: new AbortController(), end: null };
  return state.active;
}

export function clearTurn(): void {
  state.active = null;
}

/** The id of the turn running in this process, or null. */
export function activeTurn(): string | null {
  return state.active?.id ?? null;
}

/** Ends the turn once (first reason wins) and aborts its controller. */
export function endTurn(turn: Active, status: NonNullable<Active["end"]>["status"], reason: ChatReason): void {
  if (turn.end) return;
  turn.end = { status, reason };
  turn.controller.abort();
}

/** Aborts the running turn with the reason `stopped`; false when `turnId` is not the running turn. */
export function stopTurn(turnId: string): boolean {
  const active = state.active;
  if (!active || active.id !== turnId || active.end) return false;
  endTurn(active, "stopped", "stopped");
  return true;
}
