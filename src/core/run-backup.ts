import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, copyFileSync, writeFileSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { snapshotDatabase, SnapshotVerifyError, type SnapshotInfo } from "./db/backup";
import { chatMigrationsDir } from "./db/chat";
import { settingsMigrationsDir } from "./db/settings";
import { shareMigrationsDir } from "./db/share";
import { usageMigrationsDir } from "./db/usage";
import { engineDbPath, resolveSources } from "./paths";
import { describeError } from "./fatal";

export interface RunBackupDeps {
  root: string;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
  /** The process environment; only `AI_DIGEST_BACKUP_USAGE` is read. */
  env?: Record<string, string | undefined>;
  /** Seam for tests; defaults to the read-only `VACUUM INTO` store. */
  snapshot?: (source: string, target: string) => SnapshotInfo;
}

export function defaultRunBackupDeps(root: string): RunBackupDeps {
  return { root, now: () => new Date(), out: (l) => console.log(l), err: (l) => console.error(l) };
}

const WEEK_FILE = /^\d{4}-W\d{2}\.md$/;

function stamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

/**
 * Writes a verified snapshot of the engine's state under `<root>/backup-staging/ai-digest-<UTC stamp>/`, laid out as an
 * `AI_DIGEST_ROOT`: `data/ai-digest.db`, `sources.yaml`, `digest/<week>.md`, `meta`, `SHA256SUMS`. Needs no secret, no network.
 * Exit 0 created and verified; 1 the copy failed verification (nothing under the final name); 2 usage, missing input or write error.
 */
export async function runBackup(deps: RunBackupDeps, args: string[]): Promise<number> {
  if (args.length > 0) {
    deps.err("usage: backup");
    return 2;
  }
  const { root } = deps;
  const dbPath = engineDbPath(root);
  const { path: sourcesPath, store: sourcesStore } = resolveSources(root);
  const staging = join(root, "backup-staging");
  const name = `ai-digest-${stamp(deps.now())}`;
  const partial = join(staging, `${name}.partial`);
  try {
    if (!existsSync(dbPath)) throw new InputError(`no database at ${dbPath}`);
    if (!existsSync(sourcesPath)) throw new InputError(`no sources.yaml at ${sourcesPath}`);
    rmSync(staging, { recursive: true, force: true });
    mkdirSync(join(partial, "data"), { recursive: true });

    const info = (deps.snapshot ?? snapshotDatabase)(dbPath, join(partial, "data", "ai-digest.db"));
    copyFileSync(sourcesPath, join(partial, "sources.yaml"));
    const files = ["data/ai-digest.db", "sources.yaml"];
    // The portal's chat.db is optional: an absent file leaves the file set and the sums names as they were.
    const chatPath = join(root, "data", "chat.db");
    let chat: SnapshotInfo | null = null;
    if (existsSync(chatPath)) {
      const opts = { migrationsDir: chatMigrationsDir, countedTables: ["threads", "messages"] };
      chat = snapshotDatabase(chatPath, join(partial, "data", "chat.db"), {}, opts);
      files.push("data/chat.db");
    }
    // Same rule for share.db: only a file that exists is snapshotted, so an absent one changes nothing.
    const sharePath = join(root, "data", "share.db");
    let share: SnapshotInfo | null = null;
    if (existsSync(sharePath)) {
      const opts = { migrationsDir: shareMigrationsDir, countedTables: ["shares"] };
      share = snapshotDatabase(sharePath, join(partial, "data", "share.db"), {}, opts);
      files.push("data/share.db");
    }
    // Same rule for settings.db (S-07): only a file that exists is snapshotted.
    const settingsPath = join(root, "data", "settings.db");
    let settings: SnapshotInfo | null = null;
    if (existsSync(settingsPath)) {
      const opts = { migrationsDir: settingsMigrationsDir, countedTables: ["prompt_versions"] };
      settings = snapshotDatabase(settingsPath, join(partial, "data", "settings.db"), {}, opts);
      files.push("data/settings.db");
    }
    // usage.db (usage-metering): snapshotted only when it exists AND the installed wrapper opted in with
    // AI_DIGEST_BACKUP_USAGE=1. An old wrapper and an old pull script refuse an unknown name (their fixed regexes), so
    // without the flag the file set and SHA256SUMS stay exactly as before and meta says `not_requested`.
    const usagePath = join(root, "data", "usage.db");
    const usageRequested = (deps.env ?? process.env).AI_DIGEST_BACKUP_USAGE === "1";
    let usage: SnapshotInfo | null = null;
    if (existsSync(usagePath) && usageRequested) {
      const opts = { migrationsDir: usageMigrationsDir, countedTables: ["calls"] };
      usage = snapshotDatabase(usagePath, join(partial, "data", "usage.db"), {}, opts);
      files.push("data/usage.db");
    }
    const digestDir = join(root, "digest");
    if (existsSync(digestDir)) {
      mkdirSync(join(partial, "digest"));
      for (const f of readdirSync(digestDir).filter((n) => WEEK_FILE.test(n)).sort()) {
        if (!lstatSync(join(digestDir, f)).isFile()) continue;
        copyFileSync(join(digestDir, f), join(partial, "digest", f));
        files.push(`digest/${f}`);
      }
    }
    const meta = [
      `name=${name}`,
      `created=${deps.now().toISOString()}`,
      `user_version=${info.userVersion}`,
      ...Object.entries(info.counts).map(([k, v]) => `${k}=${v}`),
      ...(chat
        ? [`chat_user_version=${chat.userVersion}`, `chat_threads=${chat.counts.threads ?? 0}`, `chat_messages=${chat.counts.messages ?? 0}`]
        : ["chat_db=absent"]),
      ...(share ? [`share_user_version=${share.userVersion}`, `share_shares=${share.counts.shares ?? 0}`] : ["share_db=absent"]),
      ...(settings ? [`settings_user_version=${settings.userVersion}`, `settings_versions=${settings.counts.prompt_versions ?? 0}`] : ["settings_db=absent"]),
      ...(usage
        ? [`usage_user_version=${usage.userVersion}`, `usage_calls=${usage.counts.calls ?? 0}`]
        : [existsSync(usagePath) ? "usage_db=not_requested" : "usage_db=absent"]),
      `sources_store=${sourcesStore}`,
      "",
    ].join("\n");
    writeFileSync(join(partial, "meta"), meta);
    files.push("meta");
    const sums = files.map((f) => `${createHash("sha256").update(readFileSync(join(partial, f))).digest("hex")}  ${f}\n`);
    writeFileSync(join(partial, "SHA256SUMS"), sums.join(""));
    renameSync(partial, join(staging, name));
    deps.out(`backup: name=${name} user_version=${info.userVersion} integrity=ok db_bytes=${info.bytes} files=${files.length + 1}`);
    return 0;
  } catch (err) {
    rmSync(partial, { recursive: true, force: true });
    deps.err(`backup: failed | ${describeError(err)}`);
    return err instanceof SnapshotVerifyError ? 1 : 2;
  }
}

class InputError extends Error {}
