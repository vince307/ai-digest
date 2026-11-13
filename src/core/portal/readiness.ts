import { migrationCount, type Db } from "../db/open";
import { openPortalDb, portalMigrationsDir } from "../db/portal-auth";
import { createTransport, type MailTransport, type TransportConfig } from "../mail/smtp";
import { readPortalConfig, readSessionConfig } from "./config";

type Env = Record<string, string | undefined>;

export interface ReadinessDeps {
  openPortalDb?: (env: Env) => Db;
  migrationCount?: () => number;
  createTransport?: (
    config: TransportConfig,
    extra: { socketTimeout?: number; connectionTimeout?: number; greetingTimeout?: number },
  ) => MailTransport;
  now?: () => Date;
}

export interface Readiness {
  ready: boolean;
  lines: string[];
}

const SMTP_CACHE_MS = 10 * 60_000;
const DB_CODES = new Set(["DB_TOO_NEW", "MIGRATION_GAP", "MIGRATION_NAME", "MIGRATIONS_MISSING"]);
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;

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
  if (code.startsWith("SQLITE_BUSY") || code.startsWith("SQLITE_LOCKED")) return "busy";
  if (DB_CODES.has(code) || code.startsWith("SQLITE_")) return code;
  return "other";
}

function checkDb(env: Env, deps: ReadinessDeps): { ok: boolean; line: string } {
  if (!env.AI_DIGEST_ROOT || env.AI_DIGEST_ROOT.trim() === "") return { ok: false, line: "db=not_configured" };
  let db: Db | undefined;
  try {
    db = (deps.openPortalDb ?? openPortalDb)(env);
    const version = db.pragma("user_version", { simple: true }) as number;
    const target = (deps.migrationCount ?? (() => migrationCount(portalMigrationsDir)))();
    if (version !== target) return { ok: false, line: "db=version_mismatch" };
    db.exec("BEGIN IMMEDIATE");
    db.exec("ROLLBACK");
    return { ok: true, line: `db=ok version=${version}/${target}` };
  } catch (e) {
    return { ok: false, line: `db=${dbWord(e)}` };
  } finally {
    try {
      db?.close();
    } catch {
      // closing a failed handle must not change the verdict
    }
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
  return { ready, lines: [`ready=${ready ? "yes" : "no"}`, configLine, db.line, smtp.line] };
}
