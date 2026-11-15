import { describeError } from "./fatal";
import { scrubUserinfo } from "./transcripts/types";
import { createTransport, readMailConfig, type MailConfig, type MailTransport } from "./mail/smtp";

export interface RunNotifyFailureDeps {
  env: Record<string, string | undefined>;
  transport: (config: MailConfig) => MailTransport;
  /** Reads the failed invocation's journal to its end. */
  readStdin: () => Promise<string>;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunNotifyFailureDeps(): RunNotifyFailureDeps {
  return {
    env: process.env,
    transport: (config) => createTransport(config),
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const c of process.stdin) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      return Buffer.concat(chunks).toString("utf8");
    },
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE = "usage: notify-failure --unit <ai-digest-*.service> --status <text>";
const UNIT = /^ai-digest-[a-z]+\.service$/;
const STATUS = /^[\x20-\x7e]{1,32}$/;
const MAX_LINES = 500;
/** A long journal keeps up to this many `run: …` lines (the wrapper's own lines) of its dropped head besides the last MAX_LINES. */
const HEAD_LINES = 50;
/** One journal line is cut to this many characters, so a single huge line cannot push the mail past an SMTP size limit. */
const MAX_LINE_CHARS = 2000;
const SECRET_ENV = ["YOUTUBE_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"] as const;

const INTRO: Record<string, string> = {
  "ai-digest-daily.service": "Codzienny run (check-mail → fetch → transcripts → summarise) zakończył się błędem.",
  "ai-digest-friday.service": "Piątkowy run (build-digest → send) zakończył się błędem.",
  "ai-digest-check.service": "Kontrola: digest nie wyszedł, brak udanego codziennego runu od ponad 2 dni, wyłączony timer, kopia zapasowa, portal, baza silnika albo produkcja na starszym obrazie niż ostatnio wdrożony — powody w linii `run: mode=check` poniżej.",
};

function parseArgs(args: string[]): { unit: string; status: string } | undefined {
  if (args.length !== 4) return undefined;
  const map = new Map<string, string>();
  for (let i = 0; i < 4; i += 2) {
    const k = args[i]!;
    if ((k !== "--unit" && k !== "--status") || map.has(k)) return undefined;
    map.set(k, args[i + 1]!);
  }
  const unit = map.get("--unit");
  const status = map.get("--status");
  if (unit === undefined || status === undefined || !UNIT.test(unit) || !STATUS.test(status)) return undefined;
  return { unit, status };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Exit codes: 0 sent, 1 the send failed, 2 usage or configuration. Secret values never reach the mail or output. */
export async function runNotifyFailure(deps: RunNotifyFailureDeps, args: string[]): Promise<number> {
  const parsed = parseArgs(args);
  if (!parsed) {
    deps.err(USAGE);
    return 2;
  }
  const cfg = readMailConfig(deps.env);
  if (!cfg.ok) {
    deps.err(`notify-failure: mail configuration missing or invalid: ${cfg.problems.join(", ")}`);
    return 2;
  }
  const config = cfg.config;
  // One pass over every secret value, longest first: two separate passes could cut a token apart at a shorter mail
  // value inside it and leave the rest of the token readable.
  const values = [config.host, config.user, config.pass, config.from, config.to, ...SECRET_ENV.map((n) => deps.env[n])]
    .filter((v): v is string => v !== undefined && v !== "")
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
  // Userinfo of any URL is hidden even when it is no configured value.
  const redact = (s: string): string => scrubUserinfo(s.replace(re, "***"));

  try {
    const raw = redact(await deps.readStdin()).replace(/\r\n/g, "\n").replace(/\n+$/, "");
    let lines = (raw === "" ? [] : raw.split("\n")).map((l) =>
      l.length > MAX_LINE_CHARS ? `${l.slice(0, MAX_LINE_CHARS)} … (obcięto ${l.length - MAX_LINE_CHARS} znaków)` : l,
    );
    const head: string[] = [];
    let cut = 0;
    if (lines.length > MAX_LINES) {
      const dropped = lines.slice(0, lines.length - MAX_LINES);
      head.push(...dropped.filter((l) => l.startsWith("run: ")).slice(0, HEAD_LINES));
      cut = dropped.length - head.length;
      lines = lines.slice(-MAX_LINES);
    }
    const journal =
      lines.length === 0
        ? "(brak wpisów w dzienniku)"
        : [...head, ...(cut > 0 ? [`(pominięto ${cut} wcześniejszych linii dziennika)`] : []), ...lines].join("\n");
    const intro = INTRO[parsed.unit] ?? `Jednostka ${parsed.unit} zakończyła się błędem.`;
    const subject = redact(
      parsed.unit === "ai-digest-check.service"
        ? `AI Digest — alarm kontroli (exit ${parsed.status})`
        : `AI Digest — błąd: ${parsed.unit} (exit ${parsed.status})`,
    );
    const text = `${intro}\n\n${journal}\n`;
    const html = `<p>${escapeHtml(intro)}</p>\n<pre>${escapeHtml(journal)}</pre>\n`;
    await deps.transport(config).sendMail({ from: config.from, to: config.to, subject, text, html });
  } catch (err) {
    deps.err(`notify-failure: failed unit=${parsed.unit} | ${describeError(err, redact)}`);
    return 1;
  }
  deps.out(`notify-failure: sent unit=${parsed.unit}`);
  return 0;
}
