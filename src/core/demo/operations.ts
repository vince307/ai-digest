import { existsSync } from "node:fs";
import { counts, demoDbPath, dropDemoHandle, listContacts, openDemoWriter, prune, removeContact, requestLink, withDemoRead } from "../db/demo";
import type { Db } from "../db/open";
import { isBusyCode } from "../db/read-only";
import { normaliseGuestAddress } from "../guests/address";
import { describeDbError } from "../portal/log";

type Env = Record<string, string | undefined>;

/**
 * The demo store's operations: the owner's portal view and the `demo` CLI call these (FR-015). No operation logs an
 * address; only `listDemoContacts` returns them (the operator's stdout and the owner's list). `counts`, `list`, `remove`
 * and `prune` never create the file.
 */
export interface DemoDeps {
  now?: () => Date;
  /** Test seam: replaces `openDemoWriter`. */
  openWriter?: (env: Env) => Db;
  /** Called with every writer fault swallowed into `busy`, `failed` or `unavailable`. */
  onFault?: (error: unknown) => void;
}
export interface DemoCountsView {
  state: "absent" | "ok" | "busy" | "unavailable";
  contacts: number;
  new7d: number;
  sessions: number;
  /** `<Name> <CODE>` of a store fault (fixed words only). */
  fault?: string;
}
export interface DemoPruneView extends DemoCountsView {
  deleted: number;
}
export interface DemoListView {
  state: "absent" | "ok" | "busy" | "unavailable";
  contacts: { address: string; firstEntryAt: string | null; entries: number }[];
}
export type DemoRemoveResult = "ok" | "not_found" | "invalid" | "busy" | "failed";

const nowOf = (deps: DemoDeps) => (deps.now ?? (() => new Date()))();
const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && isBusyCode(code);
};
const fileExists = (env: Env) => {
  const path = demoDbPath(env);
  return path !== null && existsSync(path);
};
const writer = (env: Env, deps: DemoDeps) => (deps.openWriter ?? openDemoWriter)(env);
const ZERO = { contacts: 0, new7d: 0, sessions: 0 };

/** Contacts that entered, entries in the last seven days and live sessions; never throws, never creates the file. */
export function demoCounts(env: Env, deps: DemoDeps = {}): DemoCountsView {
  const r = withDemoRead(env, (db) => counts(db, nowOf(deps)));
  if (r.ok) return { state: "ok", ...r.value };
  return { state: r.state === "none" ? "absent" : r.state, ...ZERO };
}

/** The owner's contact list, newest entry first. */
export function listDemoContacts(env: Env, deps: DemoDeps = {}): DemoListView {
  void deps;
  const r = withDemoRead(env, (db) => listContacts(db).map((c) => ({ address: c.address, firstEntryAt: c.firstEntryAt, entries: c.entries })));
  if (r.ok) return { state: "ok", contacts: r.value };
  return { state: r.state === "none" ? "absent" : r.state, contacts: [] };
}

/** Removes a contact by the typed address; an absent store knows no contact. */
export function removeDemoContact(env: Env, typed: unknown, deps: DemoDeps = {}): DemoRemoveResult {
  const address = normaliseGuestAddress(typed);
  if (address === null) return "invalid";
  if (deps.openWriter === undefined && !fileExists(env)) return "not_found";
  try {
    return removeContact(writer(env, deps), address);
  } catch (e) {
    deps.onFault?.(e);
    return isBusy(e) ? "busy" : "failed";
  }
}

/** Retention; the counts are those left. An absent store is `absent` and stays absent. */
export function pruneDemo(env: Env, deps: DemoDeps = {}): DemoPruneView {
  if (deps.openWriter === undefined && !fileExists(env)) return { state: "absent", deleted: 0, ...ZERO };
  try {
    const db = writer(env, deps);
    const now = nowOf(deps);
    const { deleted } = prune(db, now);
    return { state: "ok", deleted, ...counts(db, now) };
  } catch (e) {
    deps.onFault?.(e);
    return { state: isBusy(e) ? "busy" : "unavailable", deleted: 0, ...ZERO, fault: describeDbError(e) };
  }
}

export type DemoLinkOutcome =
  | { answer: "ok"; token: string }
  | { answer: "capped"; reason: "contact" | "global" }
  | { answer: "busy" | "unavailable" };

/**
 * One login link for a normalised address (the public door's write). A capped request writes nothing; a store fault
 * is `busy` (the engine or another writer holds it) or `unavailable`, and a non-busy fault drops the cached handle.
 * The only operation that creates `demo.db`.
 */
export function requestDemoLink(env: Env, address: string, deps: DemoDeps = {}): DemoLinkOutcome {
  try {
    const r = requestLink(writer(env, deps), address, nowOf(deps));
    return r.ok ? { answer: "ok", token: r.token } : { answer: "capped", reason: r.capped };
  } catch (e) {
    deps.onFault?.(e);
    if (isBusy(e)) return { answer: "busy" };
    if (deps.openWriter === undefined) dropDemoHandle(env);
    return { answer: "unavailable" };
  }
}
