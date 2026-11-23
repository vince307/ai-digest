import type { MailTransport } from "./mail/smtp";
import { describeDbError } from "./portal/log";
import { sendTestMail } from "./settings/test-mail";

export interface RunTestMailDeps {
  root: string;
  env: Record<string, string | undefined>;
  transport?: MailTransport;
  now?: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunTestMailDeps(root: string): RunTestMailDeps {
  return { root, env: process.env, out: (line) => console.log(line), err: (line) => console.error(line) };
}

const USAGE = "usage: test-mail";

/**
 * The maintainer's entry to the test mail (FR-015): the same operation as the portal's button, with the `MAIL_TO`
 * fallback and the process's SMTP variables (`--env-file secrets.env` proves the Friday copy). The root comes from
 * `deps.root`, never from the environment. One line, counts and fixed words only. Exit 0 sent, 1 anything else, 2 usage.
 */
export async function runTestMail(deps: RunTestMailDeps, args: string[]): Promise<number> {
  if (args.length > 0) {
    deps.err(USAGE);
    return 2;
  }
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const r = await sendTestMail(env, { fallback: "env", source: "cli" }, { ...(deps.transport ? { transport: deps.transport } : {}), ...(deps.now ? { now: deps.now } : {}) });
  let line = `test-mail: ${r.result} recipients=${r.count} source=${r.source}`;
  if (r.store !== undefined) line += ` store=${r.store}`;
  if (r.result === "refused") line += ` reason=${r.reason}`;
  if (r.result === "refused" && r.reason === "smtp_config") line += ` missing=${r.missing.join(",")}`;
  if (r.result === "partial") line += ` rejected=${r.rejected.length}`;
  if ((r.result === "failed" || r.result === "uncertain") && r.smtp !== undefined) line += ` smtp=${r.smtp}`;
  const fault = (r.result === "failed" || r.result === "uncertain" || (r.result === "refused" && r.reason === "store")) && r.fault !== undefined ? r.fault : r.storeFault;
  if (fault !== undefined) {
    const tail = describeDbError(fault);
    if (tail) line += ` | ${tail}`;
  }
  deps.out(line);
  return r.result === "sent" ? 0 : 1;
}
