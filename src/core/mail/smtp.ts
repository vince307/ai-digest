import nodemailer from "nodemailer";

export interface MailConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  to: string;
  /** Implicit TLS (port 465). */
  secure: boolean;
  /** STARTTLS is mandatory on every other port: AUTH never goes over plaintext. */
  requireTLS: boolean;
}

const NAMES = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"] as const;

/** Reads the six variables; `problems` holds variable names only, never a value. */
export function readMailConfig(
  env: Record<string, string | undefined>,
): { ok: true; config: MailConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const get = (name: (typeof NAMES)[number]): string => {
    const v = env[name];
    if (v === undefined || v.trim() === "") {
      problems.push(name);
      return "";
    }
    return v;
  };
  const host = get("SMTP_HOST");
  const portText = get("SMTP_PORT");
  const user = get("SMTP_USER");
  const pass = get("SMTP_PASS");
  const from = get("MAIL_FROM");
  const to = get("MAIL_TO");

  const port = /^\d+$/.test(portText.trim()) ? Number(portText.trim()) : NaN;
  if (portText !== "" && !(Number.isInteger(port) && port >= 1 && port <= 65535)) problems.push("SMTP_PORT");
  // One address only: no list separators, no whitespace, exactly one "@".
  if (to !== "" && (/[,;\s]/.test(to) || to.split("@").length !== 2)) problems.push("MAIL_TO");

  if (problems.length > 0) return { ok: false, problems: NAMES.filter((n) => problems.includes(n)) };
  const secure = port === 465;
  return { ok: true, config: { host, port, user, pass, from, to, secure, requireTLS: !secure } };
}

export interface MailTransport {
  verify(): Promise<unknown>;
  sendMail(message: { from: string; to: string; subject: string; text: string; html: string }): Promise<unknown>;
}

/** `logger` and `debug` stay unset on purpose: they would log the AUTH exchange. */
export function createTransport(
  config: MailConfig,
  extra: { tls?: object; socketTimeout?: number } = {},
): MailTransport {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTLS,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 30_000,
    greetingTimeout: 30_000,
    socketTimeout: extra.socketTimeout ?? 60_000,
    ...(extra.tls ? { tls: extra.tls } : {}),
  });
}

const CERTAIN_CODES = new Set(["ECONFIG", "EDNS", "ETLS", "EAUTH", "ENOAUTH", "EENVELOPE"]);

/**
 * True only when delivery certainly did not happen: an explicit 4xx/5xx reply, or an error raised before the
 * message payload. `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` without a reply code stay false whatever their `command`:
 * nodemailer tags a lost reply after DATA `CONN` too.
 */
export function isCertainlyUndelivered(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const { code, responseCode } = err as { code?: unknown; responseCode?: unknown };
  if (typeof responseCode === "number" && responseCode >= 400 && responseCode <= 599) return true;
  return typeof code === "string" && CERTAIN_CODES.has(code);
}

/** Replaces every non-empty configured value with `***`, longest first, case-insensitively. */
export function redactor(config: MailConfig): (s: string) => string {
  const values = [config.host, config.user, config.pass, config.from, config.to]
    .filter((v) => v !== "")
    .sort((a, b) => b.length - a.length);
  if (values.length === 0) return (s) => s;
  const re = new RegExp(values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
  return (s) => s.replace(re, "***");
}
