"use server";

import { revalidatePath } from "next/cache";
import {
  disableGuest,
  enableGuest,
  inviteGuest,
  reinviteGuest,
  removeGuest,
  type InviteResult,
  type OpResult,
} from "../../core/guests/operations";
import { removeDemoContact } from "../../core/demo/operations";
import { portalLog } from "../../core/portal/log";
import { requireOwner } from "../session";
import type { GuestFormState } from "./types";

/** Longer than any address the operation accepts: refused as invalid before parsing. */
const MAX_INPUT = 320;

// One fixed-word line per result: the operation, the result word, a reason word, the SMTP code. Never an address, never
// an id (FR-015: the same operations as the `guests` CLI). Each result is an event, so no dedup.
function logEvent(op: string, result: string, extra = "", error?: unknown): void {
  portalLog(`guest_admin=${op}`, {
    detail: `result=${result}${extra}`,
    ...(error === undefined ? {} : { error }),
    dedup: false,
  });
}

const idOf = (data: FormData): number | null => {
  const value = data?.get?.("id");
  const n = typeof value === "string" && /^[0-9]{1,9}$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

function fromInvite(op: "invite" | "reinvite", r: InviteResult): GuestFormState {
  const done = op === "invite" ? "invited" : "reinvited";
  switch (r.result) {
    case "sent":
      logEvent(op, "sent");
      return { tone: "ok", code: done };
    case "failed":
      logEvent(op, "failed", r.smtp && /^[0-9]{3}$/.test(r.smtp) ? ` smtp=${r.smtp}` : "");
      return { tone: "error", code: "send_failed" };
    case "cap":
      logEvent(op, "cap");
      return { tone: "warning", code: "cap" };
    case "busy":
      logEvent(op, "busy");
      return { tone: "error", code: "busy" };
    case "refused": {
      const reason = r.reason ?? "invalid";
      logEvent(op, "refused", ` reason=${reason}`);
      const code =
        reason === "owner" || reason === "exists" || reason === "config" || reason === "not_found" || reason === "state"
          ? reason
          : "invalid";
      return { tone: "warning", code };
    }
  }
}

function fromOp(op: "disable" | "enable" | "remove", r: OpResult): GuestFormState {
  const done = op === "disable" ? "disabled" : op === "enable" ? "enabled" : "removed";
  switch (r.result) {
    case "ok":
      logEvent(op, "ok");
      return { tone: "ok", code: done };
    case "refused":
      logEvent(op, "refused", ` reason=${r.reason}`);
      return { tone: "warning", code: r.reason };
    case "busy":
      logEvent(op, "busy");
      return { tone: "error", code: "busy" };
    case "failed":
      logEvent(op, "failed");
      return { tone: "error", code: "failed" };
  }
}

function refresh(state: GuestFormState): GuestFormState {
  // „not found” means the list the owner saw was stale: refresh it too.
  if (state?.tone === "ok" || state?.code === "not_found") revalidatePath("/guests");
  return state;
}

async function run(op: string, work: () => Promise<GuestFormState> | GuestFormState): Promise<GuestFormState> {
  try {
    return refresh(await work());
  } catch (e) {
    logEvent(op, "failed", "", e);
    return { tone: "error", code: "failed" };
  }
}

// Each action is the thin edge of the core: the owner check first (a guest is refused before anything runs), then the
// same operation the CLI runs.
export async function inviteGuestAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const address = data?.get?.("address");
  if (typeof address !== "string" || address.length > MAX_INPUT) {
    logEvent("invite", "refused", " reason=invalid");
    return { tone: "warning", code: "invalid" };
  }
  return run("invite", async () => fromInvite("invite", await inviteGuest(process.env, address)));
}

export async function reinviteGuestAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const id = idOf(data);
  if (id === null) return { tone: "warning", code: "not_found" };
  return run("reinvite", async () => fromInvite("reinvite", await reinviteGuest(process.env, id)));
}

export async function disableGuestAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const id = idOf(data);
  if (id === null) return { tone: "warning", code: "not_found" };
  return run("disable", () => fromOp("disable", disableGuest(process.env, id)));
}

export async function enableGuestAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const id = idOf(data);
  if (id === null) return { tone: "warning", code: "not_found" };
  return run("enable", () => fromOp("enable", enableGuest(process.env, id)));
}

export async function removeGuestAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const id = idOf(data);
  if (id === null) return { tone: "warning", code: "not_found" };
  return run("remove", () => fromOp("remove", removeGuest(process.env, id)));
}

/**
 * Removes one demo contact by the address of its row (the owner's „Kontakty demo”). `requireOwner` first; the same
 * operation as `pnpm run demo remove`. The journal line carries the result word only, never the address.
 */
export async function removeDemoContactAction(_prev: GuestFormState, data: FormData): Promise<GuestFormState> {
  await requireOwner();
  const address = data?.get?.("address");
  const line = (result: string, error?: unknown) =>
    portalLog("demo_admin=remove", {
      detail: `result=${result}`,
      ...(error === undefined ? {} : { error }),
      dedup: false,
    });
  if (typeof address !== "string" || address.length > MAX_INPUT) {
    line("invalid");
    return { tone: "warning", code: "invalid" };
  }
  let fault: unknown;
  const result = removeDemoContact(process.env, address, { onFault: (e) => (fault = e) });
  line(result, result === "failed" ? fault : undefined);
  switch (result) {
    case "ok":
      revalidatePath("/guests");
      revalidatePath("/");
      return { tone: "ok", code: "contact_removed" };
    case "not_found":
      revalidatePath("/guests");
      return { tone: "warning", code: "contact_not_found" };
    case "invalid":
      return { tone: "warning", code: "invalid" };
    case "busy":
      return { tone: "error", code: "busy" };
    default:
      return { tone: "error", code: "failed" };
  }
}
