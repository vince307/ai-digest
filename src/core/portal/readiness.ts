import { probePortalDb } from "../db/portal-auth";
import { existsSync } from "node:fs";
import { chatDbPath, chatMigrationsDir } from "../db/chat";
import { engineMigrationsDir, migrationCount } from "../db/open";
import { settingsDbPath, settingsMigrationsDir } from "../db/settings";
import { CLOSE_AFTER_FAULTS, usageWriteState } from "../usage/write-faults";
import { isBusyCode, openReadOnly, readOnlyHandle, withReadPass } from "../db/read-only";
import { planDbPath, planMigrationsDir } from "../db/plan";
import { guestsDbPath, guestsMigrationsDir } from "../db/guests";
import { newsletterDbPath, newsletterMigrationsDir } from "../db/newsletter";
import { editionsDbPath, editionsMigrationsDir } from "../db/editions";
import { demoDbPath, demoMigrationsDir } from "../db/demo";
import { shareDbPath, shareMigrationsDir } from "../db/share";
import { usageDbPath, usageMigrationsDir } from "../db/usage";
import { runsDbPath, runsMigrationsDir } from "../db/runs";
import { engineDbPath } from "../paths";
import { chatMode } from "../chat/guards";
import { engineRoot } from "../status/engine-root";
import { createTransport, type MailTransport, type TransportConfig } from "../mail/smtp";
import { demoEnabled, readPortalConfig, readSessionConfig } from "./config";

type Env = Record<string, string | undefined>;

export interface ReadinessDeps {
  probePortalDb?: (env: Env) => { version: number; target: number };
  createTransport?: (
    config: TransportConfig,
    extra: { socketTimeout?: number; connectionTimeout?: number; greetingTimeout?: number },
  ) => MailTransport;
  now?: () => Date;
  /** Probes `<root>/data/ai-digest.db` read-only; throws on any failure. */
  probeEngineDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/runs.db` read-only; throws on any failure. */
  probeRunsDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/chat.db` (present) read-only; throws on any failure. */
  probeChatDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/share.db` (present) read-only; throws on any failure. */
  probeShareDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/usage.db` (present) read-only; throws on any failure. */
  probeUsageDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/settings.db` (present) read-only; throws on any failure. */
  probeSettingsDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/plan.db` (present) read-only; throws on any failure. */
  probePlanDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/guests.db` (present) read-only; throws on any failure. */
  probeGuestsDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/newsletter.db` (present) read-only; throws on any failure. */
  probeNewsletterDb?: (root: string) => { version: number; target: number };
  /** Probes `<root>/data/editions.db` (present) read-only; throws on any failure. */
  probeEditionsDb?: (root: string) => { version: number; target: number };
  probeDemoDb?: (root: string) => { version: number; target: number };
  /** The consecutive usage write faults of this process (default: the breaker of `usage/write-faults.ts`). */
  usageWriteFaults?: () => number;
  /** The resolved Claude CLI for the `chat=` line (null: missing); defaults to the real resolution. */
  claudeExecutable?: string | null;
}

export interface Readiness {
  ready: boolean;
  lines: string[];
}

const SMTP_CACHE_MS = 10 * 60_000;
const DB_CODES = new Set(["DB_TOO_NEW", "DB_TOO_OLD", "MIGRATION_GAP", "MIGRATION_NAME", "MIGRATIONS_MISSING", "MIGRATION_FAILED"]);
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const FS_CODE = /^E[A-Z]{2,15}$/;
const NODE_CODE = /^ERR_[A-Z_]{1,28}$/;

let smtpCache: { at: number; ok: boolean; line: string } | null = null;
let smtpInflight: Promise<{ ok: boolean; line: string }> | null = null;

/** Forgets the cached smtp verdict (tests). */
export function resetReadinessCache(): void {
  smtpCache = null;
  smtpInflight = null;
}

/** Maps a db error to a fixed word or a well-formed code; anything else is `other`. */
function dbWord(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code !== "string" || !CODE.test(code)) return "other";
  if (isBusyCode(code)) return "busy";
  if (DB_CODES.has(code) || code.startsWith("SQLITE_") || FS_CODE.test(code) || NODE_CODE.test(code)) return code;
  return "other";
}

/** A trivial read pass through the read-only opener, so a version mismatch surfaces as `DB_TOO_NEW`/`DB_TOO_OLD`. */
function probeReadOnly(path: string, migrationsDir: string): { version: number; target: number } {
  const handle = readOnlyHandle(path, migrationsDir);
  if (!handle.ok) throw Object.assign(new Error("read-only open failed"), { code: handle.code });
  const pass = withReadPass(handle, (db) => db.pragma("user_version", { simple: true }) as number);
  if (!pass.ok) throw Object.assign(new Error("read-only pass failed"), { code: pass.code });
  return { version: pass.value, target: handle.expected };
}

/** The informational `engine_db=` and `runs_db=` lines: never part of `ready`, never throw. */
function engineLines(env: Env, deps: ReadinessDeps): string[] {
  const root = engineRoot(env);
  if (!root) return ["engine_db=not_configured", "runs_db=not_configured"];
  const word = (name: string, probe: () => { version: number; target: number }): string => {
    try {
      const { version, target } = probe();
      return `${name}=ok version=${version}/${target}`;
    } catch (e) {
      return `${name}=${dbWord(e)}`;
    }
  };
  const engine = word("engine_db", () =>
    (deps.probeEngineDb ?? ((r) => probeReadOnly(engineDbPath(r), engineMigrationsDir)))(root),
  );
  let runs: string;
  try {
    runs = !deps.probeRunsDb && !existsSync(runsDbPath(root))
      ? "runs_db=missing"
      : word("runs_db", () => (deps.probeRunsDb ?? ((r) => probeReadOnly(runsDbPath(r), runsMigrationsDir)))(root));
  } catch {
    runs = "runs_db=other";
  }
  return [engine, runs];
}

/**
 * The informational `chat_db=`, `share_db=`, `usage_db=`, `settings_db=`, `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` and `demo_db=` lines (`usage_db=write_fault` while the breaker counts 3 or more consecutive write faults; versions print the shipped track length): `absent` (no file: the store is created lazily), `ok version=<v>/<t>`
 * or a db word. One uncached read-only open per call, closed in `finally` (the stores hold their own read-write handle).
 * Never part of `ready`, never throw.
 */
function optionalStoreLines(env: Env, deps: ReadinessDeps): string[] {
  const root = engineRoot(env);
  const line = (
    name: string,
    path: (e: Env) => string | null,
    dir: string,
    probe: ((r: string) => { version: number; target: number }) | undefined,
    writeFault = false,
  ): string => {
    if (writeFault) return `${name}=write_fault`;
    try {
      if (!root) return `${name}=not_configured`;
      if (probe) {
        const { version, target } = probe(root);
        // Same rule as the real open (`versionFailure`): a probe that reports another version is a word, never `ok`.
        if (version > target) return `${name}=DB_TOO_NEW`;
        if (version < target) return `${name}=DB_TOO_OLD`;
        return `${name}=ok version=${version}/${target}`;
      }
      const file = path(env);
      if (file === null || !existsSync(file)) return `${name}=absent`;
      const opened = openReadOnly(file, dir);
      if (!opened.ok) return `${name}=${dbWord({ code: opened.code })}`;
      try {
        const version = opened.db.pragma("user_version", { simple: true }) as number;
        return `${name}=ok version=${version}/${migrationCount(dir)}`;
      } finally {
        opened.db.close();
      }
    } catch (e) {
      return `${name}=${dbWord(e)}`;
    }
  };
  return [
    line("chat_db", chatDbPath, chatMigrationsDir, deps.probeChatDb),
    line("share_db", shareDbPath, shareMigrationsDir, deps.probeShareDb),
    line("usage_db", usageDbPath, usageMigrationsDir, deps.probeUsageDb, (deps.usageWriteFaults ?? (() => usageWriteState().count))() >= CLOSE_AFTER_FAULTS),
    line("settings_db", settingsDbPath, settingsMigrationsDir, deps.probeSettingsDb),
    line("plan_db", planDbPath, planMigrationsDir, deps.probePlanDb),
    line("guests_db", guestsDbPath, guestsMigrationsDir, deps.probeGuestsDb),
    line("newsletter_db", newsletterDbPath, newsletterMigrationsDir, deps.probeNewsletterDb),
    line("editions_db", (e) => { const r = engineRoot(e); return r === null ? null : editionsDbPath(r); }, editionsMigrationsDir, deps.probeEditionsDb),
    line("demo_db", demoDbPath, demoMigrationsDir, deps.probeDemoDb),
  ];
}

/** The informational `chat=` line: from the configuration only, never part of `ready`, never throws. */
function chatLine(env: Env, deps: ReadinessDeps): string {
  try {
    const m = chatMode(env, { claudeExecutable: deps.claudeExecutable });
    return `chat=${m.mode}${m.reason ? ` reason=${m.reason}` : ""} bin=${m.bin}`;
  } catch {
    // An unexpected throw names neither a missing token nor a missing binary (`bin=missing` would raise `chat-config`).
    return "chat=disabled reason=error bin=unknown";
  }
}

/** The informational `demo=` line, the very last: whether the public demo door is open (the `PORTAL_DEMO` switch), never part of `ready`. */
function demoLine(env: Env): string {
  return `demo=${demoEnabled(env) ? "enabled" : "disabled"}`;
}

/** The informational `sources_channels=` line: whether adding a channel is possible (the key is set), never its value. */
function sourcesChannelsLine(env: Env): string {
  return `sources_channels=${env.YOUTUBE_API_KEY?.trim() ? "enabled" : "disabled"}`;
}

function checkDb(env: Env, deps: ReadinessDeps): { ok: boolean; line: string } {
  if (!env.AI_DIGEST_ROOT || env.AI_DIGEST_ROOT.trim() === "") return { ok: false, line: "db=not_configured" };
  try {
    const { version, target } = (deps.probePortalDb ?? probePortalDb)(env);
    return { ok: true, line: `db=ok version=${version}/${target}` };
  } catch (e) {
    return { ok: false, line: `db=${dbWord(e)}` };
  }
}

async function verifySmtp(config: TransportConfig, deps: ReadinessDeps): Promise<{ ok: boolean; line: string }> {
  let transport: MailTransport | undefined;
  try {
    transport = (deps.createTransport ?? createTransport)(config, {
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    await transport.verify();
    return { ok: true, line: "smtp=ok" };
  } catch (e) {
    const f = e as { code?: unknown; responseCode?: unknown };
    const code = typeof f.code === "string" && CODE.test(f.code) ? f.code : "other";
    const reply = typeof f.responseCode === "number" && /^\d{3}$/.test(String(f.responseCode)) ? String(f.responseCode) : "none";
    return { ok: false, line: `smtp=failed code=${code} response=${reply}` };
  } finally {
    try {
      transport?.close?.();
    } catch {
      // ignore
    }
  }
}

async function smtpVerdict(config: TransportConfig, deps: ReadinessDeps): Promise<{ ok: boolean; line: string }> {
  const now = (deps.now ?? (() => new Date()))().getTime();
  if (smtpCache && now - smtpCache.at < SMTP_CACHE_MS) return smtpCache;
  if (!smtpInflight) {
    smtpInflight = verifySmtp(config, deps)
      .then((r) => {
        smtpCache = { at: now, ...r };
        return r;
      })
      .finally(() => {
        smtpInflight = null;
      });
  }
  return smtpInflight;
}

/** What a login needs right now, as fixed words, integers and variable names only (never a value). */
export async function checkReadiness(env: Env, opts: { smtp: boolean }, deps: ReadinessDeps = {}): Promise<Readiness> {
  const portal = readPortalConfig(env);
  const session = readSessionConfig(env);
  const problems = [...new Set([...(portal.ok ? [] : portal.problems), ...(session.ok ? [] : session.problems)])]
    .filter((p) => /^[A-Z_]+$/.test(p))
    .sort();
  const configOk = problems.length === 0 && portal.ok;
  const configLine = configOk ? "config=ok" : `config=invalid problems=${problems.join(",")}`;

  const db = checkDb(env, deps);

  let smtp: { ok: boolean; line: string } = { ok: true, line: "smtp=skipped" };
  if (opts.smtp && portal.ok && configOk) smtp = await smtpVerdict(portal.config.transport, deps);

  const ready = configOk && db.ok && smtp.ok;
  return { ready, lines: [`ready=${ready ? "yes" : "no"}`, configLine, db.line, smtp.line, ...engineLines(env, deps), ...optionalStoreLines(env, deps), chatLine(env, deps), sourcesChannelsLine(env), demoLine(env)] };
}
