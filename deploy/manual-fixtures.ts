// The manual-run file grammar, shared by the root wrapper test (deploy/systemd/ai-digest-run.test.ts), the portal parser
// and the E2E fake pickup (later phases of `manual-run-with-log`), like deploy/readiness-fixtures.ts for readiness. Not a
// test file (Vitest globs `*.test.ts`). No runtime dependencies.
//
// Request: an empty file `manual/requests/<kind>.<epoch>-<hex32>`, never read. State: `manual/state/<id>.state`, one line.
// Log: `manual/state/<id>.log`, printable characters and tabs, at most 400 lines and 64 KiB.

/** The request name, as a regex source string (`new RegExp(REQUEST_NAME)`): kind, requested epoch, 32 lowercase hex. */
export const REQUEST_NAME = "^(fetch|build-digest)\\.([0-9]{10})-([0-9a-f]{32})$";

export const KINDS = ["fetch", "build-digest"] as const;
export type Kind = (typeof KINDS)[number];

export const STATES = ["running", "done", "partial", "failed", "refused"] as const;
export type State = (typeof STATES)[number];

/** The closed set of `reason=` tokens (a duplicate request gets no state file at all). */
export const REASONS = [
  "scheduled-run-active",
  "schedule-soon",
  "schedule-unknown",
  "cooldown",
  "stale",
  "timeout",
  "wrapper",
] as const;
export type Reason = (typeof REASONS)[number];

// The clock of every fixture is one instant (1700000000): the wrapper test stubs `date` to a constant, so a request, its
// start and its end carry the same epoch there.
export const ID_EXAMPLE = "1700000000-0123456789abcdef0123456789abcdef";

export interface StateInput {
  kind: Kind;
  requested: number;
  started?: number;
  ended?: number;
  exit?: number;
  reason?: Reason;
}

export interface StateFixture {
  name: string;
  state: State;
  input: StateInput;
  /** The exact line (without the newline) for `id=ID_EXAMPLE`. */
  line: string;
}

const id = ID_EXAMPLE;

export const STATE_FIXTURES: readonly StateFixture[] = [
  {
    name: "running",
    state: "running",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000 },
    line: `id=${id} kind=fetch state=running requested=1700000000 started=1700000000 ended=- exit=- reason=-`,
  },
  {
    name: "fetch done (exit 0)",
    state: "done",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000, ended: 1700000000, exit: 0 },
    line: `id=${id} kind=fetch state=done requested=1700000000 started=1700000000 ended=1700000000 exit=0 reason=-`,
  },
  {
    name: "build-digest partial (exit 1)",
    state: "partial",
    input: { kind: "build-digest", requested: 1700000000, started: 1700000000, ended: 1700000000, exit: 1 },
    line: `id=${id} kind=build-digest state=partial requested=1700000000 started=1700000000 ended=1700000000 exit=1 reason=-`,
  },
  {
    name: "fetch failed (exit 2)",
    state: "failed",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000, ended: 1700000000, exit: 2 },
    line: `id=${id} kind=fetch state=failed requested=1700000000 started=1700000000 ended=1700000000 exit=2 reason=-`,
  },
  {
    name: "failed by timeout (exit 124)",
    state: "failed",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000, ended: 1700000000, exit: 124, reason: "timeout" },
    line: `id=${id} kind=fetch state=failed requested=1700000000 started=1700000000 ended=1700000000 exit=124 reason=timeout`,
  },
  {
    name: "failed by timeout (exit 137)",
    state: "failed",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000, ended: 1700000000, exit: 137, reason: "timeout" },
    line: `id=${id} kind=fetch state=failed requested=1700000000 started=1700000000 ended=1700000000 exit=137 reason=timeout`,
  },
  {
    name: "failed by the wrapper before the engine ran",
    state: "failed",
    input: { kind: "fetch", requested: 1700000000, ended: 1700000000, reason: "wrapper" },
    line: `id=${id} kind=fetch state=failed requested=1700000000 started=- ended=1700000000 exit=- reason=wrapper`,
  },
  {
    name: "failed by the wrapper after running",
    state: "failed",
    input: { kind: "fetch", requested: 1700000000, started: 1700000000, ended: 1700000000, reason: "wrapper" },
    line: `id=${id} kind=fetch state=failed requested=1700000000 started=1700000000 ended=1700000000 exit=- reason=wrapper`,
  },
  ...REASONS.filter((r) => r !== "timeout" && r !== "wrapper").map(
    (reason): StateFixture => ({
      name: `refused: ${reason}`,
      state: "refused",
      input: { kind: "fetch", requested: 1700000000, ended: 1700000000, reason },
      line: `id=${id} kind=fetch state=refused requested=1700000000 started=- ended=1700000000 exit=- reason=${reason}`,
    }),
  ),
];

/** The bounds of a log, and the line that follows a cut. */
export const LOG_MAX_LINES = 400;
export const LOG_MAX_BYTES = 65536;
export const truncationLine = (lines: number): string => `log: truncated lines=${lines}`;
export const logStartLine = (kind: Kind, logId: string): string => `run: mode=manual kind=${kind} id=${logId} start`;
export const logEndLine = (kind: Kind, logId: string, exit: number): string => `run: mode=manual kind=${kind} id=${logId} exit=${exit}`;

/** A request with no state file older than this is an orphan: the portal stops waiting for it (`NOT_PICKED_UP_MS`). */
export const NOT_PICKED_UP_SECONDS = 60;
