"use server";

import { revalidatePath } from "next/cache";
import { readShare } from "../../../../core/db/share";
import { portalLog } from "../../../../core/portal/log";
import { previewShare, saveShareDraft, sendShare, type SendResult } from "../../../../core/share/operations";
import { itemIdFromParam } from "../../../../core/status/item-query";
import { readItem } from "../../../../core/status/items";
import { requireSession } from "../../../session";

export type SaveResult = { status: "saved" | "not_found" | "closed" | "invalid" | "error" };
export type PreviewResult = { html: string } | { status: "invalid" | "not_found" | "unavailable" };
export type SendActionResult = SendResult | { status: "unavailable" };
interface Fields {
  subject: string;
  markdown: string;
  recipientsText: string;
}

// Every action is the thin edge of the core: the session first, then the operation. The source title and URL are read
// here from the item, never taken from the request; the recipients come only from the typed field.
// A store that cannot be read is `unavailable` (one `share_db=error | Name CODE` line), not a missing share.
async function context(rawId: string, shareId: number) {
  const itemId = itemIdFromParam(rawId);
  if (itemId === null || !Number.isInteger(shareId)) return null;
  try {
    const share = readShare(process.env, shareId);
    if (!share || share.itemId !== itemId) return null;
    const found = readItem(process.env, itemId, new Date());
    if (found.state !== "ok") return null;
    return { itemId, share, source: { title: found.item.title, url: found.item.url } };
  } catch (e) {
    portalLog("share_db=error", { error: e, dedup: false });
    return "unavailable" as const;
  }
}

const text = (v: unknown): string => (typeof v === "string" ? v : "");

export async function saveDraftAction(rawId: string, shareId: number, fields: Fields): Promise<SaveResult> {
  await requireSession();
  const itemId = itemIdFromParam(rawId);
  if (itemId === null || !Number.isInteger(shareId)) return { status: "not_found" };
  let r: SaveResult;
  try {
    r = saveShareDraft(process.env, {
      itemId,
      shareId,
      subject: text(fields?.subject),
      markdown: text(fields?.markdown),
      recipientsText: text(fields?.recipientsText),
    });
  } catch (e) {
    portalLog("share_db=error", { error: e, dedup: false });
    return { status: "error" };
  }
  if (r.status === "saved") revalidatePath(`/items/${itemId}/share`);
  return r;
}

export async function previewAction(
  rawId: string,
  shareId: number,
  fields: { subject: string; markdown: string },
): Promise<PreviewResult> {
  await requireSession();
  const ctx = await context(rawId, shareId);
  if (ctx === "unavailable") return { status: "unavailable" };
  if (!ctx) return { status: "not_found" };
  return previewShare({
    subject: text(fields?.subject),
    markdown: text(fields?.markdown),
    language: ctx.share.language,
    source: ctx.source,
  });
}

export async function sendAction(
  rawId: string,
  shareId: number,
  fields: Fields & { confirmUncertain?: boolean },
): Promise<SendActionResult> {
  await requireSession();
  const itemId = itemIdFromParam(rawId);
  if (itemId === null || !Number.isInteger(shareId)) return { status: "not_found" };
  let r: SendResult;
  try {
    r = await sendShare(process.env, {
      itemId,
      shareId,
      subject: text(fields?.subject),
      markdown: text(fields?.markdown),
      recipientsText: text(fields?.recipientsText),
      ...(fields?.confirmUncertain === true ? { confirmUncertain: true } : {}),
    });
  } catch (e) {
    portalLog("share_db=error", { error: e, dedup: false });
    return { status: "unavailable" };
  }
  revalidatePath(`/items/${itemId}/share`);
  return r;
}
