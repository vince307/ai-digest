import {
  insertGuest,
  listGuests,
  openGuestsWriter,
  replaceInvite,
  setDisabled,
  setEnabled,
  deleteGuest,
  withGuestsRead,
  type GuestRow,
} from "../db/guests";
import type { Db } from "../db/open";
import { isBusyCode } from "../db/read-only";
import { composeInviteMail } from "../mail/invite-mail";
import { parseRecipients } from "../mail/recipients";
import { createTransport, readTransportConfig, smtpCode, type MailTransport } from "../mail/smtp";
import { readSessionConfig } from "../portal/config";

type Env = Record<string, string | undefined>;

/** The one set of guest operations: the portal's Server Actions and the `guests` CLI both call these (FR-015). No operation logs an address. */
export interface GuestDeps {
  now?: () => Date;
  /** The mail transport; default is the SMTP transport of the process variables. */
  transport?: MailTransport;
  /** Test seam: replaces `openGuestsWriter`. */
  openWriter?: (env: Env) => Db;
}

export interface InviteResult {
  result: "sent" | "failed" | "refused" | "cap" | "busy";
  reason?: "invalid" | "owner" | "exists" | "config" | "not_found" | "state";
  smtp?: string;
  guestId?: number;
  /** Variable names (never values) a refused `config` lacks. */
  missing?: string[];
}
export type OpResult = { result: "ok" } | { result: "refused"; reason: "not_found" | "state" } | { result: "busy" } | { result: "failed" };
export type GuestsView = { state: "absent" | "ok" | "busy" | "unavailable"; guests: GuestRow[] };

const ADDRESS_MAX = 254;

const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && isBusyCode(code);
};
const fault = (e: unknown): { result: "busy" } | { result: "failed" } => (isBusy(e) ? { result: "busy" } : { result: "failed" });

/** The variable names a mail-sending operation lacks (never a value). */
function missingConfig(env: Env): string[] {
  const names: string[] = [];
  const session = readSessionConfig(env);
  if (!session.ok) names.push(...session.problems);
  const transport = readTransportConfig(env);
  if (!transport.ok) names.push(...transport.problems);
  return names;
}

async function sendInvite(env: Env, address: string, token: string, expiresAt: string, deps: GuestDeps): Promise<{ ok: true } | { ok: false; smtp?: string }> {
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) return { ok: false };
  const mail = composeInviteMail({ link: `${session.config.publicUrl}/login/verify?token=${token}`, expiresAt });
  let owned: MailTransport | undefined;
  try {
    const t = deps.transport ?? (owned = createTransport(transport.config));
    await t.sendMail({ from: transport.config.from, to: address, ...mail });
    return { ok: true };
  } catch (e) {
    const code = smtpCode(e);
    return { ok: false, ...(code === undefined ? {} : { smtp: String(code) }) };
  } finally {
    try {
      owned?.close?.();
    } catch {
      // nothing to do
    }
  }
}

function writer(env: Env, deps: GuestDeps): { db: Db } | { failure: { result: "busy" } | { result: "failed" } } {
  try {
    return { db: (deps.openWriter ?? openGuestsWriter)(env) };
  } catch (e) {
    return { failure: fault(e) };
  }
}

/** Adds an invited guest and mails the invitation. The row is stored before the mail; a failed send keeps it (re-invite). */
export async function inviteGuest(env: Env, address: string, deps: GuestDeps = {}): Promise<InviteResult> {
  const parsed = parseRecipients(address);
  if (!parsed.ok || parsed.list.length !== 1 || parsed.list[0]!.length > ADDRESS_MAX) return { result: "refused", reason: "invalid" };
  const normalised = parsed.list[0]!;
  if (normalised === env.PORTAL_LOGIN_EMAIL?.trim().toLowerCase()) return { result: "refused", reason: "owner" };
  const missing = missingConfig(env);
  if (missing.length > 0) return { result: "refused", reason: "config", missing };
  const now = (deps.now ?? (() => new Date()))();
  const opened = writer(env, deps);
  if ("failure" in opened) return opened.failure;
  let inserted: ReturnType<typeof insertGuest>;
  try {
    inserted = insertGuest(opened.db, normalised, now);
  } catch (e) {
    return fault(e);
  }
  if (inserted.kind === "exists") return { result: "refused", reason: "exists" };
  if (inserted.kind !== "ok") return { result: "cap" };
  const sent = await sendInvite(env, normalised, inserted.token, inserted.inviteExpiresAt, deps);
  return sent.ok ? { result: "sent", guestId: inserted.id } : { result: "failed", guestId: inserted.id, ...(sent.smtp === undefined ? {} : { smtp: sent.smtp }) };
}

/** A new invitation for a guest who is invited or whose invitation expired; the older token is voided. */
export async function reinviteGuest(env: Env, id: number, deps: GuestDeps = {}): Promise<InviteResult> {
  const missing = missingConfig(env);
  if (missing.length > 0) return { result: "refused", reason: "config", missing };
  const now = (deps.now ?? (() => new Date()))();
  const opened = writer(env, deps);
  if ("failure" in opened) return opened.failure;
  let issued: { address: string; token: string; inviteExpiresAt: string };
  try {
    const row = listGuests(opened.db, now).find((g) => g.id === id);
    if (row === undefined) return { result: "refused", reason: "not_found" };
    if (row.status !== "invited" && row.status !== "expired") return { result: "refused", reason: "state" };
    issued = { address: row.address, ...replaceInvite(opened.db, id, now) };
  } catch (e) {
    return fault(e);
  }
  const sent = await sendInvite(env, issued.address, issued.token, issued.inviteExpiresAt, deps);
  return sent.ok ? { result: "sent", guestId: id } : { result: "failed", guestId: id, ...(sent.smtp === undefined ? {} : { smtp: sent.smtp }) };
}

function change(env: Env, id: number, deps: GuestDeps, apply: (db: Db, row: GuestRow, now: Date) => OpResult): OpResult {
  const now = (deps.now ?? (() => new Date()))();
  const opened = writer(env, deps);
  if ("failure" in opened) return opened.failure;
  try {
    const row = listGuests(opened.db, now).find((g) => g.id === id);
    if (row === undefined) return { result: "refused", reason: "not_found" };
    return apply(opened.db, row, now);
  } catch (e) {
    return fault(e);
  }
}

export function disableGuest(env: Env, id: number, deps: GuestDeps = {}): OpResult {
  return change(env, id, deps, (db, row, now) => {
    if (row.state === "disabled") return { result: "refused", reason: "state" };
    setDisabled(db, id, now);
    return { result: "ok" };
  });
}

export function enableGuest(env: Env, id: number, deps: GuestDeps = {}): OpResult {
  return change(env, id, deps, (db, row, now) => {
    if (row.state !== "disabled") return { result: "refused", reason: "state" };
    setEnabled(db, id, now);
    return { result: "ok" };
  });
}

export function removeGuest(env: Env, id: number, deps: GuestDeps = {}): OpResult {
  return change(env, id, deps, (db) => {
    deleteGuest(db, id);
    return { result: "ok" };
  });
}

/** The guests for a list; never throws. `absent` when `guests.db` does not exist yet. */
export function listGuestsView(env: Env, now: Date): GuestsView {
  const r = withGuestsRead(env, (db) => listGuests(db, now));
  if (r.ok) return { state: "ok", guests: r.value };
  return { state: r.state === "none" ? "absent" : r.state, guests: [] };
}
