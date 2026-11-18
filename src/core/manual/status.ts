import { closeSync, openSync, readSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { KINDS, REASONS, REQUEST_NAME, STATES, LOG_MAX_BYTES, type Kind, type Reason, type State } from "../../../deploy/manual-fixtures";
import { portalLog, type LogDeps } from "../portal/log";
import { runActiveMarker } from "../status/run-active";
import { manualDir, NOT_PICKED_UP_MS, RUNNING_STALE_MS } from "./config";

type Env = Record<string, string | undefined>;

export interface ParsedState {
  id: string;
  kind: Kind;
  state: State;
  requested: number;
  started: number | null;
  ended: number | null;
  exit: number | null;
  reason: Reason | null;
}

export type Outcome = "pending" | "not_picked_up" | "running" | "unknown" | "done" | "partial" | "failed" | "refused";

export interface ManualRunView {
  id: string;
  kind: Kind | null;
  outcome: Outcome;
  reason: Reason | null;
  requested: Date | null;
  started: Date | null;
  ended: Date | null;
  exit: number | null;
  /** The run's log, at most 64 KiB, printable characters and tabs only; null for a pending run or no log. */
  log: string | null;
}

export type ManualStatus =
  | { installed: false; scheduled: { mode: string; started: Date } | null }
  | { installed: true; latest: ManualRunView | null; scheduled: { mode: string; started: Date } | null };

const STATE_LINE =
  /^id=([0-9]{10}-[0-9a-f]{32}) kind=(\S+) state=(\S+) requested=([0-9]{1,12}) started=([0-9]{1,12}|-) ended=([0-9]{1,12}|-) exit=([0-9]{1,3}|-) reason=(\S+)$/;
const STATE_FILE = /^([0-9]{10}-[0-9a-f]{32})\.state$/;
const REQUEST = new RegExp(REQUEST_NAME);
const STATE_MAX_BYTES = 512;
const KEEP = 10;

/** One state line (one trailing newline allowed, at most 512 bytes), exactly the wrapper's grammar; anything else null. */
export function parseStateLine(text: string): ParsedState | null {
  if (Buffer.byteLength(text) > STATE_MAX_BYTES) return null;
  const line = text.endsWith("\n") ? text.slice(0, -1) : text;
  const m = STATE_LINE.exec(line);
  if (!m) return null;
  const [, id, kind, state, requested, started, ended, exit, reason] = m as unknown as string[];
  if (!(KINDS as readonly string[]).includes(kind!)) return null;
  if (!(STATES as readonly string[]).includes(state!)) return null;
  if (reason !== "-" && !(REASONS as readonly string[]).includes(reason!)) return null;
  const n = (v: string | undefined): number | null => (v === "-" ? null : Number(v));
  const exitN = n(exit);
  if (exitN !== null && exitN > 255) return null;
  return {
    id: id!,
    kind: kind as Kind,
    state: state as State,
    requested: Number(requested),
    started: n(started),
    ended: n(ended),
    exit: exitN,
    reason: reason === "-" ? null : (reason as Reason),
  };
}

export interface RunEntry {
  id: string;
  kind: Kind | null;
  /** A request name exists in `requests/`. */
  requestPresent: boolean;
  /** A `<id>.state` file exists (parsed or not). */
  hasStateFile: boolean;
  state: ParsedState | null;
}

const idEpoch = (id: string): number => Number(id.slice(0, 10));

function readSmall(path: string, max: number): string | null {
  let fd: number | null = null;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(max);
    const n = readSync(fd, buf, 0, max, 0);
    return buf.subarray(0, n).toString("utf8");
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** The newest ten runs by id across request names and state files. Throws when a directory cannot be listed. */
export function listRuns(dir: string): RunEntry[] {
  const byId = new Map<string, RunEntry>();
  const entry = (id: string): RunEntry => {
    let e = byId.get(id);
    if (!e) byId.set(id, (e = { id, kind: null, requestPresent: false, hasStateFile: false, state: null }));
    return e;
  };
  for (const name of readdirSync(join(dir, "requests"))) {
    const m = REQUEST.exec(name);
    if (!m) continue;
    const e = entry(`${m[2]}-${m[3]}`);
    e.requestPresent = true;
    e.kind = m[1] as Kind;
  }
  for (const name of readdirSync(join(dir, "state"))) {
    const m = STATE_FILE.exec(name);
    if (m) entry(m[1]!).hasStateFile = true;
  }
  const newest = [...byId.values()].sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)).slice(0, KEEP);
  for (const e of newest) {
    if (!e.hasStateFile) continue;
    const text = readSmall(join(dir, "state", `${e.id}.state`), STATE_MAX_BYTES + 1);
    const parsed = text === null ? null : parseStateLine(text);
    e.state = parsed && parsed.id === e.id ? parsed : null;
    if (e.state) e.kind = e.state.kind;
  }
  return newest;
}

/** A request with no state file that waited longer than `NOT_PICKED_UP_MS` (exactly the bound is still pending). */
export function notPickedUp(e: RunEntry, now: Date): boolean {
  return !e.hasStateFile && now.getTime() - idEpoch(e.id) * 1000 > NOT_PICKED_UP_MS;
}

/** Whether a `running` state is older than its kind's worst-case hold (an unreadable kind counts the longer bound). */
export function runningIsStale(e: RunEntry, now: Date): boolean {
  const since = e.state?.started ?? e.state?.requested ?? idEpoch(e.id);
  const bound = RUNNING_STALE_MS[e.kind ?? "fetch"];
  return now.getTime() - since * 1000 > bound;
}

function readLog(dir: string, id: string): string | null {
  const text = readSmall(join(dir, "state", `${id}.log`), LOG_MAX_BYTES);
  return text === null ? null : text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
}

function view(dir: string, e: RunEntry, now: Date): ManualRunView {
  const date = (s: number | null) => (s === null ? null : new Date(s * 1000));
  if (!e.hasStateFile) {
    const requested = idEpoch(e.id);
    const late = notPickedUp(e, now);
    return { id: e.id, kind: e.kind, outcome: late ? "not_picked_up" : "pending", reason: null, requested: date(requested), started: null, ended: null, exit: null, log: null };
  }
  const log = readLog(dir, e.id);
  if (!e.state) {
    return { id: e.id, kind: e.kind, outcome: "unknown", reason: null, requested: date(idEpoch(e.id)), started: null, ended: null, exit: null, log };
  }
  const s = e.state;
  const outcome: Outcome = s.state === "running" && runningIsStale(e, now) ? "unknown" : s.state;
  return { id: e.id, kind: s.kind, outcome, reason: s.reason, requested: date(s.requested), started: date(s.started), ended: date(s.ended), exit: s.exit, log };
}

/** The newest manual run with its log, and the scheduled run in progress. Never throws. */
export function readManualStatus(env: Env, now: Date, deps: { log?: LogDeps } = {}): ManualStatus {
  const scheduled = runActiveMarker(env, now, deps.log);
  const dir = manualDir(env);
  try {
    if (dir === null || !statSync(join(dir, "requests")).isDirectory()) return { installed: false, scheduled };
  } catch {
    return { installed: false, scheduled };
  }
  try {
    const newest = listRuns(dir)[0];
    return { installed: true, latest: newest ? view(dir, newest, now) : null, scheduled };
  } catch {
    portalLog("manual_request", { detail: "kind=- result=io" }, deps.log);
    return { installed: true, latest: null, scheduled };
  }
}
