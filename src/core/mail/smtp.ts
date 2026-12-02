import nodemailer from "nodemailer";

export interface TransportConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  /** Implicit TLS (port 465). */
  secure: boolean;
  /** STARTTLS is mandatory on every other port: AUTH never goes over plaintext. */
  requireTLS: boolean;
}

export interface MailConfig extends TransportConfig {
  to: string;
}


const TRANSPORT_NAMES = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"] as const;
const NAMES = [...TRANSPORT_NAMES, "MAIL_TO"] as const;

/** One address only: no list separators, no whitespace, exactly one "@". */
export function isSingleAddress(v: string): boolean {
  return !/[,;\s]/.test(v) && v.split("@").length === 2;
}

function readNames(
  env: Record<string, string | undefined>,
  names: readonly string[],
): { values: Record<string, string>; problems: string[] } {
  const values: Record<string, string> = {};
  const problems: string[] = [];
  for (const name of names) {
    const v = env[name];
    if (v === undefined || v.trim() === "") {
      problems.push(name);
      values[name] = "";
    } else values[name] = v;
  }
  return { values, problems };
}

function transportFrom(values: Record<string, string>, problems: string[]): TransportConfig | null {
  const portText = values.SMTP_PORT!;
  const port = /^\d+$/.test(portText.trim()) ? Number(portText.trim()) : NaN;
  if (portText !== "" && !(Number.isInteger(port) && port >= 1 && port <= 65535)) problems.push("SMTP_PORT");
  if (problems.length > 0) return null;
  const secure = port === 465;
  return {
    host: values.SMTP_HOST!,
    port,
    user: values.SMTP_USER!,
    pass: values.SMTP_PASS!,
    from: values.MAIL_FROM!,
    secure,
    requireTLS: !secure,
  };
}

/** Reads the five transport variables (no recipient); `problems` holds variable names only, never a value. */
export function readTransportConfig(
  env: Record<string, string | undefined>,
): { ok: true; config: TransportConfig } | { ok: false; problems: string[] } {
  const { values, problems } = readNames(env, TRANSPORT_NAMES);
  const config = transportFrom(values, problems);
  if (config === null) return { ok: false, problems: TRANSPORT_NAMES.filter((n) => problems.includes(n)) };
  return { ok: true, config };
}

/** Reads the six variables; `problems` holds variable names only, never a value. */
export function readMailConfig(
  env: Record<string, string | undefined>,
): { ok: true; config: MailConfig } | { ok: false; problems: string[] } {
  const { values, problems } = readNames(env, NAMES);
  const to = values.MAIL_TO!;
  if (to !== "" && !isSingleAddress(to)) problems.push("MAIL_TO");
  const config = transportFrom(values, problems);
  if (config === null) return { ok: false, problems: NAMES.filter((n) => problems.includes(n)) };
  return { ok: true, config: { ...config, to } };
}

export interface MailTransport {
  verify(): Promise<unknown>;
  close?(): void;
  sendMail(message: {
    from: string;
    to: string | string[];
    replyTo?: string;
    subject: string;
    text: string;
    html: string;
    headers?: Record<string, string>;
  }): Promise<unknown>;
}

/** `logger` and `debug` stay unset on purpose: they would log the AUTH exchange. */
export function createTransport(
  config: TransportConfig,
  extra: { tls?: object; socketTimeout?: number; connectionTimeout?: number; greetingTimeout?: number } = {},
): MailTransport {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTLS,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: extra.connectionTimeout ?? 30_000,
    greetingTimeout: extra.greetingTimeout ?? 30_000,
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
export function redactor(config: TransportConfig & { to?: string | string[] }): (s: string) => string {
  const to = config.to === undefined ? [] : Array.isArray(config.to) ? config.to : [config.to];
  const values = [config.host, config.user, config.pass, config.from, ...to]
    .filter((v) => v !== "")
    .sort((a, b) => b.length - a.length);
  if (values.length === 0) return (s) => s;
  const re = new RegExp(values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
  return (s) => s.replace(re, "***");
}

/** The 3-digit reply code of a refusal that carries one, else undefined (a number, never reply text). */
export function smtpCode(e: unknown): number | undefined {
  const code = (e as { responseCode?: unknown } | null)?.responseCode;
  return typeof code === "number" && Number.isInteger(code) && code >= 100 && code <= 599 ? code : undefined;
}

/** ` smtp=<code>` of a refusal that carries one, else nothing. */
export function smtpWord(e: unknown): string {
  const code = smtpCode(e);
  return code === undefined ? "" : ` smtp=${code}`;
}

export type SmtpStage = "mail" | "rcpt" | "data" | "auth" | "conn" | "other";

/** The `command` nodemailer tags a transport error with (`MAIL FROM`, `RCPT TO`, `DATA`, `AUTH …`), else undefined. */
export function smtpCommand(e: unknown): string | undefined {
  const c = (e as { command?: unknown } | null)?.command;
  return typeof c === "string" ? c : undefined;
}

/** The SMTP stage a transport error belongs to: the one classifier of the logged-out doors (sign-up, tester request). */
export function smtpStage(e: unknown): SmtpStage {
  const code = (e as { code?: unknown } | null)?.code;
  const c = typeof code === "string" ? code : "";
  const command = smtpCommand(e) ?? "";
  if (c === "EAUTH" || command.startsWith("AUTH")) return "auth";
  if (command === "MAIL FROM") return "mail";
  if (command === "RCPT TO") return "rcpt";
  if (command === "DATA") return "data";
  if (/^(ECONN|ESOCKET|ETIMEDOUT|ETLS|EDNS)/.test(c)) return "conn";
  return "other";
}
