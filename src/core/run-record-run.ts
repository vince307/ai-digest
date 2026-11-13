import { openDatabase, type Db } from "./db/open";
import { createRunStore, runsDbPath, runsMigrationsDir, type RunMode, type RunRecord, type RunStep } from "./db/runs";
import { describeError } from "./fatal";

export interface RunRecordRunDeps {
  root: string;
  openDatabase: (path: string, migrationsDir: string) => Db;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunRecordRunDeps(root: string): RunRecordRunDeps {
  return {
    root,
    openDatabase,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE =
  "usage: record-run --mode daily|friday|check|backup --started <epoch s> --ended <epoch s> --exit <0-255> --tag <40 hex> [--alert yes|no] [--reasons <tok>(,<tok>)*] [--step <name>:<exit>:<seconds>[:skipped]]...";
const MODES: readonly string[] = ["daily", "friday", "check", "backup"];
// A token is a fixed-vocabulary word; a key-shaped `sk-` prefix is refused even though it fits the alphabet.
const TOKEN = /^(?!sk-)[a-z0-9-]{1,40}$/;
const EPOCH = /^[0-9]{1,11}$/;
const MAX_STEPS = 32;
const MAX_REASONS = 16;

/** Parses the fixed grammar; null for anything outside it. Nothing here accepts free text. */
function parse(args: string[]): RunRecord | null {
  const single = new Map<string, string>();
  const stepArgs: string[] = [];
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];
    if (value === undefined) return null;
    if (flag === "--step") {
      stepArgs.push(value);
    } else if (["--mode", "--started", "--ended", "--exit", "--tag", "--alert", "--reasons"].includes(flag)) {
      if (single.has(flag)) return null;
      single.set(flag, value);
    } else {
      return null;
    }
  }
  const mode = single.get("--mode");
  const started = single.get("--started");
  const ended = single.get("--ended");
  const exit = single.get("--exit");
  const tag = single.get("--tag");
  if (!mode || !MODES.includes(mode) || !started || !EPOCH.test(started) || !ended || !EPOCH.test(ended)) return null;
  if (!exit || !/^[0-9]{1,3}$/.test(exit) || Number(exit) > 255) return null;
  if (!tag || !/^[0-9a-f]{40}$/.test(tag)) return null;
  const alertWord = single.get("--alert");
  if (alertWord !== undefined && alertWord !== "yes" && alertWord !== "no") return null;
  const reasonsArg = single.get("--reasons");
  const reasons = reasonsArg === undefined || reasonsArg === "" ? [] : reasonsArg.split(",");
  if (reasons.length > MAX_REASONS || !reasons.every((r) => TOKEN.test(r))) return null;
  if (stepArgs.length > MAX_STEPS) return null;
  const steps: RunStep[] = [];
  for (const s of stepArgs) {
    const m = /^([a-z0-9-]{1,40}):([0-9]{1,3}):([0-9]{1,7})(:skipped)?$/.exec(s);
    if (!m || Number(m[2]) > 255) return null;
    steps.push({ name: m[1], exit: Number(m[2]), seconds: Number(m[3]), skipped: m[4] !== undefined });
  }
  return {
    mode: mode as RunMode,
    startedAt: new Date(Number(started) * 1000).toISOString(),
    endedAt: new Date(Number(ended) * 1000).toISOString(),
    exit: Number(exit),
    alert: alertWord === undefined ? null : alertWord === "yes",
    reasons,
    appTag: tag,
    steps,
  };
}

/**
 * The only writer of runs.db: the wrapper calls it once per scheduled run, with a fixed-grammar argv and no free text.
 * Exit 0 recorded; 2 usage or a database failure (never anything the wrapper acts on).
 */
export async function runRecordRun(deps: RunRecordRunDeps, args: string[]): Promise<number> {
  const run = parse(args);
  if (!run) {
    deps.err(USAGE);
    return 2;
  }
  let db: Db | undefined;
  try {
    db = deps.openDatabase(runsDbPath(deps.root), runsMigrationsDir);
    createRunStore(db).record(run);
  } catch (err) {
    deps.err(`record-run: failed | ${describeError(err)}`);
    return 2;
  } finally {
    db?.close();
  }
  deps.out(`record-run: ok mode=${run.mode} steps=${run.steps.length}`);
  return 0;
}
