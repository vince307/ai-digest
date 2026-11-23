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

/**
 * The state of `ai-digest-manual.path` as the Friday check (`run: mode=check manual_path=…`) and `ad-ops status`
 * (`manual_path*` keys) report it, one table for both parsers. `enabled`/`active`/`result` are what systemctl prints (an
 * empty `enabled` = it printed nothing); `spool` is the state of `manual/requests`: `none` = no `manual/` at all, `empty`,
 * `fresh` = a request younger than `NOT_PICKED_UP_SECONDS`, `orphan` = one older than that. A word is `^[a-z-]{1,32}$`,
 * else `other`; nothing printed is `unknown`. `alarm` is the check's verdict (`manual-path` in the reasons).
 */
export interface ManualPathFixture {
  name: string;
  enabled: string;
  active: string;
  result: string;
  spool: "none" | "empty" | "fresh" | "orphan";
  words: { path: string; active: string; result: string; orphan: "yes" | "no" };
  alarm: boolean;
  /** The wrapper's check reports `systemctl-unknown` (not `manual-path`) for this answer. */
  systemctlUnknown?: boolean;
}

export const MANUAL_PATH_FIXTURES: readonly ManualPathFixture[] = [
  {
    name: "enabled and active",
    enabled: "enabled",
    active: "active",
    result: "success",
    spool: "empty",
    words: { path: "enabled", active: "active", result: "success", orphan: "no" },
    alarm: false,
  },
  {
    name: "enabled, inactive after the trigger limit",
    enabled: "enabled",
    active: "inactive",
    result: "trigger-limit-hit",
    spool: "empty",
    words: { path: "enabled", active: "inactive", result: "trigger-limit-hit", orphan: "no" },
    alarm: true,
  },
  {
    name: "enabled and failed",
    enabled: "enabled",
    active: "failed",
    result: "exit-code",
    spool: "empty",
    words: { path: "enabled", active: "failed", result: "exit-code", orphan: "no" },
    alarm: true,
  },
  {
    name: "enabled and active with a fresh request",
    enabled: "enabled",
    active: "active",
    result: "success",
    spool: "fresh",
    words: { path: "enabled", active: "active", result: "success", orphan: "no" },
    alarm: false,
  },
  {
    name: "enabled and active with an orphan (the unit will serve it)",
    enabled: "enabled",
    active: "active",
    result: "success",
    spool: "orphan",
    words: { path: "enabled", active: "active", result: "success", orphan: "yes" },
    alarm: false,
  },
  {
    name: "not enabled, empty spool (before the setup step)",
    enabled: "disabled",
    active: "inactive",
    result: "success",
    spool: "empty",
    words: { path: "disabled", active: "inactive", result: "success", orphan: "no" },
    alarm: false,
  },
  {
    name: "not enabled, a fresh request is no orphan yet",
    enabled: "disabled",
    active: "inactive",
    result: "success",
    spool: "fresh",
    words: { path: "disabled", active: "inactive", result: "success", orphan: "no" },
    alarm: false,
  },
  {
    name: "not enabled and an orphan sits in requests/",
    enabled: "disabled",
    active: "inactive",
    result: "success",
    spool: "orphan",
    words: { path: "disabled", active: "inactive", result: "success", orphan: "yes" },
    alarm: true,
  },
  {
    name: "no manual/ directory at all",
    enabled: "disabled",
    active: "inactive",
    result: "success",
    spool: "none",
    words: { path: "disabled", active: "inactive", result: "success", orphan: "no" },
    alarm: false,
  },
  {
    name: "unit not found: systemctl prints nothing",
    enabled: "",
    active: "",
    result: "",
    spool: "none",
    words: { path: "unknown", active: "unknown", result: "unknown", orphan: "no" },
    alarm: false,
    systemctlUnknown: true,
  },
  {
    name: "planted values never survive",
    enabled: "$(id)",
    active: "active;id",
    result: "Success\nextra",
    spool: "none",
    words: { path: "other", active: "other", result: "other", orphan: "no" },
    alarm: false,
  },
];
