"use server";

import { revalidatePath } from "next/cache";
import { stopTurn } from "../../../../core/chat/active-turn";
import { chatMode } from "../../../../core/chat/guards";
import { createThread, readThread, renameThread, setPinned } from "../../../../core/db/chat";
import { itemIdFromParam } from "../../../../core/status/item-query";
import { itemExists } from "../../../../core/status/items";
import { requireSession } from "../../../session";

export type ThreadActionResult =
  { ok: true; threadId?: number } | { ok: false; reason: "invalid_title" | "not_found" | "unavailable" | "invalid" };

const TITLE_MAX = 80;
const NEW_TITLE = "Nowy wątek";

// Every action is the thin edge of the core: the session first (FR-015, Data access layer), then the store function.
export async function createThreadAction(itemId: string): Promise<ThreadActionResult> {
  await requireSession();
  // `chat.db` is created only once chat can run: a snapshot carrying it is refused by the backup publisher and the
  // home pull script installed before the reinstall (runbook § 15, § 17), so a disabled chat writes nothing.
  if (chatMode(process.env).mode === "disabled") return { ok: false, reason: "unavailable" };
  const id = itemIdFromParam(itemId);
  if (id === null || itemExists(process.env, id, new Date()) !== "yes") return { ok: false, reason: "not_found" };
  const threadId = createThread(process.env, id, NEW_TITLE, new Date());
  revalidatePath(`/items/${id}`);
  return { ok: true, threadId };
}

/** The thread of `itemId`, or the refusal: a thread of another item is `invalid` (the route ties it the same way). */
function threadOf(
  itemId: string,
  threadId: number,
): { ok: true; itemId: string } | { ok: false; reason: "invalid" | "not_found" } {
  const id = itemIdFromParam(itemId);
  if (id === null) return { ok: false, reason: "invalid" };
  const view = Number.isInteger(threadId) ? readThread(process.env, threadId, new Date()) : null;
  if (!view) return { ok: false, reason: "not_found" };
  if (view.thread.itemId !== id) return { ok: false, reason: "invalid" };
  return { ok: true, itemId: id };
}

export async function renameThreadAction(itemId: string, threadId: number, title: string): Promise<ThreadActionResult> {
  await requireSession();
  const clean = typeof title === "string" ? title.trim() : "";
  if (clean.length < 1 || clean.length > TITLE_MAX) return { ok: false, reason: "invalid_title" };
  const found = threadOf(itemId, threadId);
  if (!found.ok) return found;
  renameThread(process.env, threadId, clean, new Date());
  revalidatePath(`/items/${found.itemId}`);
  return { ok: true, threadId };
}

export async function setPinnedAction(itemId: string, threadId: number, pinned: boolean): Promise<ThreadActionResult> {
  await requireSession();
  const found = threadOf(itemId, threadId);
  if (!found.ok) return found;
  setPinned(process.env, threadId, pinned === true);
  revalidatePath(`/items/${found.itemId}`);
  return { ok: true, threadId };
}

/** Stops the running turn; the turn id arrives in the stream's `meta` frame. */
export async function stopTurnAction(turnId: string): Promise<{ ok: boolean }> {
  await requireSession();
  return { ok: typeof turnId === "string" && stopTurn(turnId) };
}
