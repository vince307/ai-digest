import { randomUUID } from "node:crypto";
import type { ChatReason, MessageStatus } from "../db/chat";

// The running turn of this process. Kept apart from `turn.ts`, whose prompt path uses `import.meta.url` and cannot be
// bundled into the item page's prerender pass; the Server Action that stops a turn imports only this module.

export interface Active {
  id: string;
  controller: AbortController;
  end: { status: Exclude<MessageStatus, "streaming" | "complete">; reason: ChatReason } | null;
}
let active: Active | null = null;

/** Registers a new running turn, or null when one is already running (one turn per process). */
export function beginTurn(): Active | null {
  if (active) return null;
  active = { id: randomUUID(), controller: new AbortController(), end: null };
  return active;
}

export function clearTurn(): void {
  active = null;
}

/** The id of the turn running in this process, or null. */
export function activeTurn(): string | null {
  return active?.id ?? null;
}

/** Ends the turn once (first reason wins) and aborts its controller. */
export function endTurn(turn: Active, status: NonNullable<Active["end"]>["status"], reason: ChatReason): void {
  if (turn.end) return;
  turn.end = { status, reason };
  turn.controller.abort();
}

/** Aborts the running turn with the reason `stopped`; false when `turnId` is not the running turn. */
export function stopTurn(turnId: string): boolean {
  if (!active || active.id !== turnId || active.end) return false;
  endTurn(active, "stopped", "stopped");
  return true;
}
