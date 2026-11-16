import Database from "better-sqlite3";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync, openSync, writeSync, closeSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { snapshotDatabase } from "./backup";
import { chatMigrationsDir } from "./chat";
import { migrate, migrationCount, openDatabase } from "./open";

const MIGRATIONS = fileURLToPath(new URL("./migrations/", import.meta.url));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-backup-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** A genuine database at `user_version` N-1: only the first N-1 migration files are applied, WAL, no auto checkpoint. */
function lowerVersionSource(path: string): Database.Database {
  const partial = join(dir, "migrations-n-1");
  mkdirSync(partial);
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort().slice(0, -1)) {
    copyFileSync(join(MIGRATIONS, f), join(partial, f));
  }
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("wal_autocheckpoint = 0");
  migrate(db, partial);
  return db;
}

function addItem(db: Database.Database, id: string): void {
  db.prepare(
    `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
     VALUES (?, 's', ?, 'https://x/' || ?, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z', 'video', 600, 'accepted')`,
  ).run(id, `title ${id}`, id);
}

describe("snapshotDatabase", () => {
  it("copies committed WAL rows, not an open uncommitted write, into a self-contained verified file", () => {
    const src = join(dir, "src.db");
    const writer = lowerVersionSource(src);
    for (let i = 0; i < 20; i++) addItem(writer, `c${i}`);
    const other = new Database(src);
    other.pragma("busy_timeout = 1000");
    other.exec("BEGIN IMMEDIATE");
    other.prepare(
      `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
       VALUES ('uncommitted', 's', 't', 'u', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z', 'video', 1, 'accepted')`,
    ).run();
    const target = join(dir, "out.db");
    const info = snapshotDatabase(src, target);
    other.exec("ROLLBACK");
    other.close();
    writer.close();

    const copy = new Database(target, { readonly: true });
    expect(copy.pragma("integrity_check", { simple: true })).toBe("ok");
    expect(copy.pragma("journal_mode", { simple: true })).toBe("delete");
    expect((copy.prepare("SELECT count(*) AS n FROM items").get() as { n: number }).n).toBe(20);
    expect(copy.prepare("SELECT 1 FROM items WHERE id = 'uncommitted'").get()).toBeUndefined();
    copy.close();
    expect(info.counts.items).toBe(20);
    expect(info.bytes).toBe(statSync(target).size);
    expect(existsSync(`${target}-wal`)).toBe(false);
  });

  it("keeps the source's lower user_version and leaves the source's main file untouched (read-only open)", () => {
    const src = join(dir, "src.db");
    const writer = lowerVersionSource(src);
    addItem(writer, "a");
    const before = statSync(src);
    const target = join(dir, "out.db");
    const info = snapshotDatabase(src, target);
    expect(info.userVersion).toBe(migrationCount() - 1);
    const after = statSync(src);
    expect(after.size).toBe(before.size);
    expect(after.mtimeMs).toBe(before.mtimeMs);
    expect(writer.pragma("user_version", { simple: true })).toBe(migrationCount() - 1);
    writer.close();
  });

  it("refuses an existing target and leaves it alone", () => {
    const src = join(dir, "src.db");
    openDatabase(src).close();
    const target = join(dir, "out.db");
    writeFileSync(target, "precious");
    expect(() => snapshotDatabase(src, target)).toThrow();
    expect(existsSync(target)).toBe(true);
    expect(statSync(target).size).toBe(8);
  });

  it("refuses a source that is missing", () => {
    expect(() => snapshotDatabase(join(dir, "nope.db"), join(dir, "out.db"))).toThrow();
    expect(existsSync(join(dir, "out.db"))).toBe(false);
  });

  it("a copy that fails verification throws and leaves no file under the target name", () => {
    const src = join(dir, "src.db");
    const db = openDatabase(src);
    for (let i = 0; i < 400; i++) addItem(db, `row${i}`);
    db.close();
    const target = join(dir, "out.db");
    expect(() =>
      snapshotDatabase(src, target, {
        afterCopy: (p) => {
          // Overwrite the middle of the file: valid header, broken b-tree pages.
          const fd = openSync(p, "r+");
          const size = statSync(p).size;
          writeSync(fd, Buffer.alloc(4096, 0xff), 0, 4096, Math.floor(size / 2 / 4096) * 4096);
          closeSync(fd);
        },
      }),
    ).toThrow();
    expect(existsSync(target)).toBe(false);
  });
});

describe("snapshotDatabase with the chat track", () => {
  const CHAT_OPTS = { migrationsDir: chatMigrationsDir, countedTables: ["threads", "messages"] };

  it("verifies a chat.db copy against the chat track and counts its tables", () => {
    const src = join(dir, "chat-src.db");
    const db = openDatabase(src, chatMigrationsDir);
    db.prepare("INSERT INTO threads (item_id, title, created_at, updated_at) VALUES ('i', 't', 'x', 'x')").run();
    db.close();
    const info = snapshotDatabase(src, join(dir, "chat-out.db"), {}, CHAT_OPTS);
    expect(info.userVersion).toBe(1);
    expect(info.counts).toEqual({ threads: 1, messages: 0 });
  });

  it("refuses a copy whose user_version is newer than the chat track", () => {
    const src = join(dir, "chat-src.db");
    const db = openDatabase(src, chatMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    expect(() => snapshotDatabase(src, join(dir, "chat-out.db"), {}, CHAT_OPTS)).toThrow(/newer than the code/);
    expect(existsSync(join(dir, "chat-out.db"))).toBe(false);
  });
});
