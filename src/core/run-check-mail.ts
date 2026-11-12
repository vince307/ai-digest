import { describeError } from "./fatal";
import { createTransport, readMailConfig, redactor, type MailConfig, type MailTransport } from "./mail/smtp";

export interface RunCheckMailDeps {
  env: Record<string, string | undefined>;
  transport: (config: MailConfig) => MailTransport & { close?: () => void };
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunCheckMailDeps(): RunCheckMailDeps {
  return {
    env: process.env,
    // A shorter socket timeout than `send`: the daily wrapper bounds the whole step anyway.
    transport: (config) => createTransport(config, { socketTimeout: 30_000 }),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE = "usage: check-mail";

/**
 * SMTP readiness: connects and authenticates (`verify()`), never sends a message. Needs no database.
 * Exit 0 verified; 1 could not verify (network, TLS, AUTH); 2 usage or configuration. The daily wrapper reads the code.
 */
export async function runCheckMail(deps: RunCheckMailDeps, args: string[]): Promise<number> {
  if (args.length > 0) {
    deps.err(USAGE);
    return 2;
  }
  const cfg = readMailConfig(deps.env);
  if (!cfg.ok) {
    deps.err(`check-mail: mail configuration missing or invalid: ${cfg.problems.join(", ")}`);
    return 2;
  }
  const redact = redactor(cfg.config);
  const transport = deps.transport(cfg.config);
  try {
    await transport.verify();
  } catch (err) {
    deps.err(`check-mail: failed | ${describeError(err, redact)}`);
    return 1;
  } finally {
    transport.close?.();
  }
  deps.out(`check-mail: ok host=${redact(cfg.config.host)}`);
  return 0;
}
