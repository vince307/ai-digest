import { scrubUserinfo } from "./transcripts/types";

export interface CauseLevel {
  name: string;
  message: string;
  /** Only a string `code`: a numeric one (DOMException) says nothing. */
  code?: string;
  syscall?: string;
}

const MAX_LEVELS = 4; // the error itself plus up to 3 causes

function level(e: unknown): CauseLevel {
  if (typeof e === "object" && e !== null) {
    const o = e as { name?: unknown; message?: unknown; code?: unknown; syscall?: unknown };
    return {
      name: typeof o.name === "string" ? o.name : "Error",
      message: typeof o.message === "string" ? o.message : "",
      ...(typeof o.code === "string" ? { code: o.code } : {}),
      ...(typeof o.syscall === "string" ? { syscall: o.syscall } : {}),
    };
  }
  return { name: "Error", message: String(e) };
}

/** The error and up to 3 `cause` levels; stops on a cycle. The only cause walker in the engine. */
export function causeChain(err: unknown): CauseLevel[] {
  const seen = new Set<unknown>();
  const levels: CauseLevel[] = [];
  let cur: unknown = err;
  while (levels.length < MAX_LEVELS && cur !== undefined && cur !== null && !seen.has(cur)) {
    seen.add(cur);
    levels.push(level(cur));
    cur = typeof cur === "object" ? (cur as { cause?: unknown }).cause : undefined;
  }
  return levels;
}

/**
 * `name: message`, then the transport `code`/`syscall` of the causes and the deepest cause message.
 * Never a stack, never `util.inspect`; `redact` (when given) and URL userinfo scrubbing run on every part.
 */
export function describeError(err: unknown, redact: (s: string) => string = (s) => s): string {
  const levels = causeChain(err);
  // A thrown `undefined`/`null` gives no level; describe it rather than throw inside the caller's catch.
  const [top = level(err), ...causes] = levels;
  const parts = [`${top.name}: ${top.message}`];
  const tags = causes.flatMap((c) => [c.code, c.syscall]).filter((t): t is string => !!t);
  if (top.code) tags.unshift(top.code);
  if (tags.length > 0) parts.push(tags.join(" "));
  const deepest = causes.at(-1);
  if (deepest?.message) parts.push(deepest.message);
  return scrubUserinfo(redact(parts.join(" | ")));
}

/** Top-level failure line: never a stack, URL userinfo hidden, not capped. */
export function fatalLine(err: unknown): string {
  return err instanceof Error ? describeError(err) : scrubUserinfo(String(err));
}

/** Maps an uncaught exception or unhandled rejection to the fatal line and exit 2. */
export function installFatalHandlers(
  proc: Pick<NodeJS.Process, "on" | "exit"> & { stderr?: { write: (s: string) => unknown } },
): void {
  const handle = (err: unknown) => {
    const text = `${fatalLine(err)}\n`;
    if (proc.stderr) proc.stderr.write(text);
    else console.error(text.trimEnd());
    proc.exit(2);
  };
  proc.on("uncaughtException", handle);
  proc.on("unhandledRejection", handle);
}
