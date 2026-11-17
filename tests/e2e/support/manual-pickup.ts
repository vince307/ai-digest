// TEST-ONLY fake pickup of a manual-run request: behaves like the root wrapper (`ai-digest-run manual`) through the shared
// grammar of deploy/manual-fixtures.ts, never through product code. Used by the parity test (Vitest) and the E2E specs.
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { logEndLine, logStartLine, REQUEST_NAME, type Kind, type Reason, type State, type StateInput } from "../../../deploy/manual-fixtures";

/** One state line, in the wrapper's grammar (no newline). */
export function stateLine(id: string, state: State, input: StateInput): string {
  const f = (n: number | undefined) => (n === undefined ? "-" : String(n));
  return `id=${id} kind=${input.kind} state=${state} requested=${input.requested} started=${f(input.started)} ended=${f(input.ended)} exit=${f(input.exit)} reason=${input.reason ?? "-"}`;
}

export type Outcome = "done" | "partial" | "failed" | "refused";

export interface PickupOptions {
  outcome: Outcome;
  /** For `refused` (a refusal reason) and `failed` (`timeout`, `wrapper`). */
  reason?: Reason;
  /** Log lines between the start and the end line. */
  log?: string[];
  /** Epoch seconds for started and ended; default: now. */
  now?: number;
}

const EXIT: Record<Outcome, number | undefined> = { done: 0, partial: 1, failed: 2, refused: undefined };

function putState(state: string, id: string, ext: "state" | "log", body: string): void {
  const tmp = join(state, `.${id}.${ext}.tmp`);
  writeFileSync(tmp, body, { mode: 0o644 });
  renameSync(tmp, join(state, `${id}.${ext}`));
}

/**
 * Handles every valid request name like the wrapper: the oldest one is picked, its first state is written before its
 * request name is removed, every other entry is removed with no state. Returns the picked id, or null.
 */
export function pickup(dir: string, opts: PickupOptions): string | null {
  const requests = join(dir, "requests");
  const state = join(dir, "state");
  const re = new RegExp(REQUEST_NAME);
  const valid = readdirSync(requests)
    .filter((n) => re.test(n))
    .sort((a, b) => a.slice(a.indexOf(".") + 1).localeCompare(b.slice(b.indexOf(".") + 1)));
  for (const other of readdirSync(requests)) if (other !== valid[0]) rmSync(join(requests, other), { force: true });
  const name = valid[0];
  if (name === undefined) return null;
  const m = re.exec(name)!;
  const kind = m[1] as Kind;
  const requested = Number(m[2]);
  const id = name.slice(name.indexOf(".") + 1);
  const at = opts.now ?? Math.floor(Date.now() / 1000);
  mkdirSync(state, { recursive: true });
  if (opts.outcome === "refused") {
    putState(state, id, "state", stateLine(id, "refused", { kind, requested, ended: at, reason: opts.reason ?? "scheduled-run-active" }) + "\n");
    rmSync(join(requests, name), { force: true });
    return id;
  }
  putState(state, id, "state", stateLine(id, "running", { kind, requested, started: at }) + "\n");
  rmSync(join(requests, name), { force: true });
  const exit = opts.reason === "timeout" ? 124 : EXIT[opts.outcome];
  const log = [logStartLine(kind, id), ...(opts.log ?? []), logEndLine(kind, id, exit ?? 0)];
  putState(state, id, "log", log.join("\n") + "\n");
  const input: StateInput =
    opts.reason === "wrapper"
      ? { kind, requested, started: at, ended: at, reason: "wrapper" }
      : { kind, requested, started: at, ended: at, exit, ...(opts.reason ? { reason: opts.reason } : {}) };
  putState(state, id, "state", stateLine(id, opts.outcome, input) + "\n");
  return id;
}

/** Writes `<root>/data/run-active` in the wrapper's grammar (`mode=<m> started=<epoch>`). */
export function writeRunActive(root: string, mode: string, started: number): void {
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "data", "run-active"), `mode=${mode} started=${started}\n`);
}

export function clearRunActive(root: string): void {
  rmSync(join(root, "data", "run-active"), { force: true });
}

/** Empties `requests/` and `state/` (a spec's own precondition). */
export function resetSpool(dir: string): void {
  for (const sub of ["requests", "state"]) {
    mkdirSync(join(dir, sub), { recursive: true });
    for (const n of readdirSync(join(dir, sub))) rmSync(join(dir, sub, n), { recursive: true, force: true });
  }
}

export interface RunningRun {
  id: string;
  kind: Kind;
  requested: number;
  started: number;
}

/**
 * Picks the oldest request by id like the wrapper does at the start of a run and leaves it `running` (state and only the
 * start line of the log written, as `manual_log_start` does; request name removed). `settleRun` ends it later. Returns
 * null when no valid request waits.
 */
export function pickupRunning(dir: string, now = Math.floor(Date.now() / 1000)): RunningRun | null {
  const requests = join(dir, "requests");
  const state = join(dir, "state");
  const re = new RegExp(REQUEST_NAME);
  const name = readdirSync(requests).filter((n) => re.test(n)).sort((a, b) => (a.slice(a.indexOf(".") + 1) < b.slice(b.indexOf(".") + 1) ? -1 : 1))[0];
  if (name === undefined) return null;
  const m = re.exec(name)!;
  const run: RunningRun = { id: name.slice(name.indexOf(".") + 1), kind: m[1] as Kind, requested: Number(m[2]), started: now };
  mkdirSync(state, { recursive: true });
  putState(state, run.id, "state", stateLine(run.id, "running", run) + "\n");
  rmSync(join(requests, name), { force: true });
  putState(state, run.id, "log", logStartLine(run.kind, run.id) + "\n");
  return run;
}

/** Ends a run left running by `pickupRunning`: the full log first, then the terminal state, as the wrapper does. */
export function settleRun(dir: string, run: RunningRun, outcome: Exclude<Outcome, "refused">, log: string[] = []): void {
  const state = join(dir, "state");
  const exit = EXIT[outcome] ?? 0;
  putState(state, run.id, "log", [logStartLine(run.kind, run.id), ...log, logEndLine(run.kind, run.id, exit)].join("\n") + "\n");
  putState(state, run.id, "state", stateLine(run.id, outcome, { ...run, ended: run.started, exit }) + "\n");
}
