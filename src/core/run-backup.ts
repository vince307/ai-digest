import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, copyFileSync, writeFileSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { snapshotDatabase, sourceUserVersion, SnapshotVerifyError, type SnapshotInfo } from "./db/backup";
import { chatMigrationsDir } from "./db/chat";
import { guestsMigrationsDir } from "./db/guests";
import { migrationCount } from "./db/open";
import { newsletterMigrationsDir } from "./db/newsletter";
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
  /** The process environment; only `AI_DIGEST_BACKUP_USAGE` and `AI_DIGEST_BACKUP_PEOPLE` are read. */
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
    // Optional stores (chat, share, settings, usage, guests, newsletter): only a file that exists is snapshotted, so an absent one
    // changes nothing. usage.db needs AI_DIGEST_BACKUP_USAGE=1 and guests.db/newsletter.db AI_DIGEST_BACKUP_PEOPLE=1: an old wrapper
    // and an old pull script refuse an unknown name (their fixed regexes), so without the flag the file set and SHA256SUMS stay
    // exactly as before and meta says `not_requested`. A store newer than this image's track is left out with `<name>_db=too_new`
    // instead of failing the whole snapshot (a rollback image must still back up the rest).
    const env = deps.env ?? process.env;
    const optional: OptionalStore[] = [
      { name: "chat", file: "chat.db", dir: chatMigrationsDir, tables: ["threads", "messages"], metaCounts: { threads: "chat_threads", messages: "chat_messages" } },
      { name: "share", file: "share.db", dir: shareMigrationsDir, tables: ["shares"], metaCounts: { shares: "share_shares" } },
      { name: "settings", file: "settings.db", dir: settingsMigrationsDir, tables: ["prompt_versions"], metaCounts: { prompt_versions: "settings_versions" } },
      { name: "usage", file: "usage.db", dir: usageMigrationsDir, tables: ["calls"], metaCounts: { calls: "usage_calls" }, flag: env.AI_DIGEST_BACKUP_USAGE === "1" },
      { name: "guests", file: "guests.db", dir: guestsMigrationsDir, tables: ["guests"], metaCounts: { guests: "guests_guests" }, flag: env.AI_DIGEST_BACKUP_PEOPLE === "1" },
      { name: "newsletter", file: "newsletter.db", dir: newsletterMigrationsDir, tables: ["subscribers"], metaCounts: { subscribers: "newsletter_subscribers" }, flag: env.AI_DIGEST_BACKUP_PEOPLE === "1" },
    ];
    const optionalMeta: string[] = [];
    const skipped: string[] = [];
    for (const store of optional) {
      const path = join(root, "data", store.file);
      if (!existsSync(path)) {
        optionalMeta.push(`${store.name}_db=absent`);
      } else if (store.flag === false) {
        optionalMeta.push(`${store.name}_db=not_requested`);
      } else if (sourceUserVersion(path) > migrationCount(store.dir)) {
        optionalMeta.push(`${store.name}_db=too_new`);
        skipped.push(store.name);
      } else {
        const snap = snapshotDatabase(path, join(partial, "data", store.file), {}, { migrationsDir: store.dir, countedTables: store.tables });
        files.push(`data/${store.file}`);
        optionalMeta.push(`${store.name}_user_version=${snap.userVersion}`);
        for (const [table, key] of Object.entries(store.metaCounts)) optionalMeta.push(`${key}=${snap.counts[table] ?? 0}`);
      }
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
      ...optionalMeta,
      `sources_store=${sourcesStore}`,
      "",
    ].join("\n");
    writeFileSync(join(partial, "meta"), meta);
    files.push("meta");
    const sums = files.map((f) => `${createHash("sha256").update(readFileSync(join(partial, f))).digest("hex")}  ${f}\n`);
    writeFileSync(join(partial, "SHA256SUMS"), sums.join(""));
    renameSync(partial, join(staging, name));
    deps.out(`backup: name=${name} user_version=${info.userVersion} integrity=ok db_bytes=${info.bytes} files=${files.length + 1}`);
    // A skipped store is no silent loss: the wrapper turns this line into an alarm (`run: mode=backup skipped=`, exit 2).
    if (skipped.length > 0) deps.out(`backup: skipped=${skipped.join(",")} reason=too_new`);
    return 0;
  } catch (err) {
    rmSync(partial, { recursive: true, force: true });
    deps.err(`backup: failed | ${describeError(err)}`);
    return err instanceof SnapshotVerifyError ? 1 : 2;
  }
}

interface OptionalStore {
  name: string;
  file: string;
  dir: string;
  tables: readonly string[];
  /** table -> meta key */
  metaCounts: Record<string, string>;
  /** Present for flag-gated stores: false = not requested. */
  flag?: boolean;
}

class InputError extends Error {}
