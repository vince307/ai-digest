import Database from "better-sqlite3";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./items";
import { migrate, migrationCount, openDatabase, type Db } from "./open";

let dir: string;
let db: Db;

const item = (over: Partial<NewItem> = {}): NewItem => ({
  id: "vid1",
  sourceId: "UC1",
  title: "First title",
  url: "https://www.youtube.com/watch?v=vid1",
  publishedAt: "2026-11-01T00:00:00Z",
  seenAt: "2026-11-07T06:00:00Z",
  kind: "video",
  durationSec: null,
  audioLanguage: null,
  filterStatus: "pending",
  ...over,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-"));
  db = openDatabase(join(dir, "nested", "t.db"));
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("migrations", () => {
  it("fresh open reaches user_version 8", () => {
    expect(db.pragma("user_version", { simple: true })).toBe(8);
  });

  it("a second migrate applies 0", () => {
    expect(migrate(db)).toBe(0);
  });

  it("turns WAL on", () => {
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
  });

  it("throws on a gap in numbering", () => {
    const m = join(dir, "gap");
    mkdirSync(m);
    writeFileSync(join(m, "0001_a.sql"), "CREATE TABLE a (x);");
    writeFileSync(join(m, "0003_c.sql"), "CREATE TABLE c (x);");
    const fresh = new Database(join(dir, "gap.db"));
    expect(() => migrate(fresh, m)).toThrow(/gap/);
    expect(() => migrate(fresh, m)).toThrow(expect.objectContaining({ code: "MIGRATION_GAP" }));
    fresh.close();
  });

  it("a bad file is MIGRATION_FAILED with the SQLite error as its cause, and user_version stays", () => {
    const m = join(dir, "badsql");
    mkdirSync(m);
    writeFileSync(join(m, "0001_a.sql"), "CREATE TABLE a (x);");
    writeFileSync(join(m, "0002_b.sql"), "CREATE TABL oops(x);");
    const fresh = new Database(join(dir, "badsql.db"));
    let caught: { code?: string; cause?: { code?: string }; message?: string } | undefined;
    try {
      migrate(fresh, m);
    } catch (e) {
      caught = e as typeof caught;
    }
    expect(caught?.code).toBe("MIGRATION_FAILED");
    expect(caught?.message).toBe("migration 0002_b.sql failed");
    expect(caught?.cause?.code).toBe("SQLITE_ERROR");
    expect(fresh.pragma("user_version", { simple: true })).toBe(1);
    fresh.close();
  });

  it("a disk or lock fault inside a migration keeps its own SQLITE_ code (external, not MIGRATION_FAILED)", () => {
    const m = join(dir, "full");
    mkdirSync(m);
    writeFileSync(join(m, "0001_a.sql"), "CREATE TABLE a (x);");
    const fresh = new Database(join(dir, "full.db"));
    const flaky = new Proxy(fresh, {
      get(target, prop) {
        if (prop === "exec") {
          return () => {
            throw Object.assign(new Error("disk full"), { code: "SQLITE_FULL" });
          };
        }
        const v = Reflect.get(target, prop);
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
    expect(() => migrate(flaky, m)).toThrow(expect.objectContaining({ code: "SQLITE_FULL" }));
    fresh.close();
  });

  it("throws on a bad file name", () => {
    const m = join(dir, "bad");
    mkdirSync(m);
    writeFileSync(join(m, "init.sql"), "CREATE TABLE a (x);");
    const fresh = new Database(join(dir, "bad.db"));
    expect(() => migrate(fresh, m)).toThrow(/bad migration/);
    expect(() => migrate(fresh, m)).toThrow(expect.objectContaining({ code: "MIGRATION_NAME" }));
    fresh.close();
  });

  it("applies 0002 to a populated 0001 database and keeps every row", () => {
    const m = join(dir, "only1");
    mkdirSync(m);
    copyFileSync(
      fileURLToPath(new URL("./migrations/0001_items.sql", import.meta.url)),
      join(m, "0001_items.sql"),
    );
    const old = new Database(join(dir, "old.db"));
    migrate(old, m);
    const ins = old.prepare(
      `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
       VALUES (?, 'UC1', ?, 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', ?, ?, ?)`,
    );
    ins.run("v1", "Video", "video", 600, "accepted");
    ins.run("v2", "Pending", "video", null, "pending");
    ins.run("p1", "Post", "post", null, "accepted");
    expect(migrate(old)).toBe(7);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    const rows = old.prepare("SELECT id, title, duration_sec, filter_status, audio_language FROM items ORDER BY id").all();
    expect(rows).toEqual([
      { id: "p1", title: "Post", duration_sec: null, filter_status: "accepted", audio_language: null },
      { id: "v1", title: "Video", duration_sec: 600, filter_status: "accepted", audio_language: null },
      { id: "v2", title: "Pending", duration_sec: null, filter_status: "pending", audio_language: null },
    ]);
    old.close();
  });

  it("applies 0003 to a populated v2 database, keeps every row and leaves summaries empty", () => {
    const m = join(dir, "upto2");
    mkdirSync(m);
    for (const f of ["0001_items.sql", "0002_transcripts.sql"]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v2.db"));
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(2);
    old
      .prepare(
        `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
         VALUES ('v1', 'UC1', 'Video', 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', 'video', 600, 'accepted')`,
      )
      .run();
    old
      .prepare(
        `INSERT INTO transcripts (item_id, status, last_attempt_at, text) VALUES ('v1', 'ok', '2026-11-10T00:00:00Z', 'hello')`,
      )
      .run();
    expect(migrate(old)).toBe(6);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id, title, filter_status FROM items").all()).toEqual([
      { id: "v1", title: "Video", filter_status: "accepted" },
    ]);
    expect(old.prepare("SELECT item_id, status, text FROM transcripts").all()).toEqual([
      { item_id: "v1", status: "ok", text: "hello" },
    ]);
    expect(old.prepare("SELECT count(*) AS n FROM summaries").get()).toEqual({ n: 0 });
    old.close();
  });

  it("applies 0004 to a populated v3 database, keeps every row and leaves digests empty", () => {
    const m = join(dir, "upto3");
    mkdirSync(m);
    for (const f of ["0001_items.sql", "0002_transcripts.sql", "0003_summaries.sql"]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v3.db"));
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(3);
    const ins = old.prepare(
      `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
       VALUES (?, 'UC1', ?, 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', 'video', 600, ?)`,
    );
    ins.run("v1", "Video", "accepted");
    ins.run("v2", "Pending", "pending");
    ins.run("v3", "Short", "too_short");
    old
      .prepare(`INSERT INTO transcripts (item_id, status, last_attempt_at, text) VALUES ('v1', 'ok', '2026-11-10T00:00:00Z', 'hello')`)
      .run();
    old
      .prepare(
        `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES ('v1', 'watch', '{}', 'm', 'h', 5, 0, '2026-11-10T01:00:00Z')`,
      )
      .run();
    expect(migrate(old)).toBe(5);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id, title, filter_status FROM items ORDER BY id").all()).toEqual([
      { id: "v1", title: "Video", filter_status: "accepted" },
      { id: "v2", title: "Pending", filter_status: "pending" },
      { id: "v3", title: "Short", filter_status: "too_short" },
    ]);
    expect(old.prepare("SELECT item_id, status, text FROM transcripts").all()).toEqual([
      { item_id: "v1", status: "ok", text: "hello" },
    ]);
    expect(old.prepare("SELECT item_id, verdict FROM summaries").all()).toEqual([{ item_id: "v1", verdict: "watch" }]);
    expect(old.prepare("SELECT count(*) AS n FROM digests").get()).toEqual({ n: 0 });
    expect(old.prepare("SELECT count(*) AS n FROM digest_items").get()).toEqual({ n: 0 });

    // Foreign keys are off on a bare connection; production turns them on in openDatabase.
    old.pragma("foreign_keys = ON");
    const week = old.prepare(`INSERT INTO digests (week, path, created_at, built_at) VALUES (?, 'p', 't', 't')`);
    week.run("2026-W46");
    week.run("2026-W47");
    const claim = old.prepare(
      `INSERT INTO digest_items (item_id, week, section, added_at) VALUES (?, ?, ?, 't')`,
    );
    claim.run("v1", "2026-W46", "summary");
    expect(() => claim.run("v1", "2026-W47", "summary")).toThrow(/UNIQUE|PRIMARYKEY/);
    expect(() => week.run("2026-46")).toThrow(/CHECK constraint failed/);
    expect(() => claim.run("v2", "2026-W46", "x")).toThrow(/CHECK constraint failed/);
    expect(() => claim.run("v2", "2026-W48", "summary")).toThrow(/FOREIGN KEY constraint failed/);
    old.prepare("DELETE FROM items WHERE id = 'v1'").run();
    expect(old.prepare("SELECT count(*) AS n FROM digest_items").get()).toEqual({ n: 0 });
    old.close();
  });

  it("applies 0005 to a populated v4 database, keeps every row and leaves summary_failures empty", () => {
    const m = join(dir, "upto4");
    mkdirSync(m);
    for (const f of ["0001_items.sql", "0002_transcripts.sql", "0003_summaries.sql", "0004_digests.sql"]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v4.db"));
    // Same order as openDatabase: foreign keys on before populating and before the real migrate.
    old.pragma("foreign_keys = ON");
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(4);
    const ins = old.prepare(
      `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
       VALUES (?, 'UC1', ?, 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', 'video', 600, ?)`,
    );
    ins.run("v1", "Video", "accepted");
    ins.run("v2", "Pending", "pending");
    old
      .prepare(`INSERT INTO transcripts (item_id, status, last_attempt_at, text) VALUES ('v1', 'ok', '2026-11-10T00:00:00Z', 'hello')`)
      .run();
    old
      .prepare(
        `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES ('v1', 'watch', '{}', 'm', 'h', 5, 0, '2026-11-10T01:00:00Z')`,
      )
      .run();
    old.prepare(`INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W46', 'p', 't', 't')`).run();
    old.prepare(`INSERT INTO digest_items (item_id, week, section, added_at) VALUES ('v1', '2026-W46', 'summary', 't')`).run();

    expect(migrate(old)).toBe(4);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id, title, filter_status FROM items ORDER BY id").all()).toEqual([
      { id: "v1", title: "Video", filter_status: "accepted" },
      { id: "v2", title: "Pending", filter_status: "pending" },
    ]);
    expect(old.prepare("SELECT item_id, status, text FROM transcripts").all()).toEqual([
      { item_id: "v1", status: "ok", text: "hello" },
    ]);
    expect(old.prepare("SELECT item_id, verdict FROM summaries").all()).toEqual([{ item_id: "v1", verdict: "watch" }]);
    expect(old.prepare("SELECT week FROM digests").all()).toEqual([{ week: "2026-W46" }]);
    expect(old.prepare("SELECT item_id, section FROM digest_items").all()).toEqual([{ item_id: "v1", section: "summary" }]);
    expect(old.prepare("SELECT count(*) AS n FROM summary_failures").get()).toEqual({ n: 0 });

    expect(old.pragma("foreign_keys", { simple: true })).toBe(1);
    const fail = old.prepare(
      `INSERT INTO summary_failures (item_id, attempts, last_attempt_at, reason) VALUES (?, ?, 't', 'r')`,
    );
    fail.run("v1", 1);
    expect(() => fail.run("v2", 0)).toThrow(/CHECK constraint failed/);
    expect(() => fail.run("v1", 2)).toThrow(/UNIQUE|PRIMARYKEY/);
    expect(() => fail.run("nope", 1)).toThrow(/FOREIGN KEY constraint failed/);
    old.prepare("DELETE FROM digest_items WHERE item_id = 'v1'").run();
    old.prepare("DELETE FROM items WHERE id = 'v1'").run();
    for (const t of ["summary_failures", "summaries", "transcripts"]) {
      expect(old.prepare(`SELECT count(*) AS n FROM ${t}`).get()).toEqual({ n: 0 });
    }
    expect(old.pragma("foreign_key_check")).toEqual([]);
    old.close();
  });

  it("applies 0006 to a populated v5 database, keeps every row and adds a NULL send_started_at", () => {
    const m = join(dir, "upto5");
    mkdirSync(m);
    for (const f of [
      "0001_items.sql",
      "0002_transcripts.sql",
      "0003_summaries.sql",
      "0004_digests.sql",
      "0005_summary_failures.sql",
    ]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v5.db"));
    // Same order as openDatabase: foreign keys on before populating and before the real migrate.
    old.pragma("foreign_keys = ON");
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(5);
    old
      .prepare(
        `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, duration_sec, filter_status)
         VALUES ('v1', 'UC1', 'Video', 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', 'video', 600, 'accepted'),
                ('v2', 'UC1', 'Failing', 'u', '2026-11-01T00:00:00Z', '2026-11-07T06:00:00Z', 'video', 600, 'accepted')`,
      )
      .run();
    old
      .prepare(`INSERT INTO transcripts (item_id, status, last_attempt_at, text) VALUES ('v1', 'ok', '2026-11-10T00:00:00Z', 'hello')`)
      .run();
    old
      .prepare(
        `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES ('v1', 'watch', '{}', 'm', 'h', 5, 0, '2026-11-10T01:00:00Z')`,
      )
      .run();
    old
      .prepare(`INSERT INTO summary_failures (item_id, attempts, last_attempt_at, reason) VALUES ('v2', 2, '2026-11-10T02:00:00Z', 'bad')`)
      .run();
    old
      .prepare(
        `INSERT INTO digests (week, path, created_at, built_at, sent_at) VALUES
         ('2026-W45', 'digest/2026-W45.md', 'c1', 'b1', '2026-11-09T07:00:00Z'),
         ('2026-W46', 'digest/2026-W46.md', 'c2', 'b2', NULL)`,
      )
      .run();
    old.prepare(`INSERT INTO digest_items (item_id, week, section, added_at) VALUES ('v1', '2026-W45', 'summary', 'a1')`).run();
    old.prepare(`INSERT INTO digest_items (item_id, week, section, added_at) VALUES ('v2', '2026-W46', 'no_transcript', 'a2')`).run();

    expect(migrate(old)).toBe(3);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id, title, filter_status FROM items ORDER BY id").all()).toEqual([
      { id: "v1", title: "Video", filter_status: "accepted" },
      { id: "v2", title: "Failing", filter_status: "accepted" },
    ]);
    expect(old.prepare("SELECT item_id, status, text FROM transcripts").all()).toEqual([
      { item_id: "v1", status: "ok", text: "hello" },
    ]);
    expect(old.prepare("SELECT item_id, verdict, json FROM summaries").all()).toEqual([
      { item_id: "v1", verdict: "watch", json: "{}" },
    ]);
    expect(old.prepare("SELECT item_id, attempts, reason FROM summary_failures").all()).toEqual([
      { item_id: "v2", attempts: 2, reason: "bad" },
    ]);
    expect(old.prepare("SELECT week, path, created_at, built_at, sent_at, send_started_at FROM digests ORDER BY week").all()).toEqual([
      { week: "2026-W45", path: "digest/2026-W45.md", created_at: "c1", built_at: "b1", sent_at: "2026-11-09T07:00:00Z", send_started_at: null },
      { week: "2026-W46", path: "digest/2026-W46.md", created_at: "c2", built_at: "b2", sent_at: null, send_started_at: null },
    ]);
    expect(old.prepare("SELECT item_id, week, section, added_at FROM digest_items ORDER BY item_id").all()).toEqual([
      { item_id: "v1", week: "2026-W45", section: "summary", added_at: "a1" },
      { item_id: "v2", week: "2026-W46", section: "no_transcript", added_at: "a2" },
    ]);
    expect(old.pragma("foreign_key_check")).toEqual([]);
    expect(old.pragma("foreign_keys", { simple: true })).toBe(1);
    old.close();
  });

  it("applies 0007 to a populated v6 database, keeps every row and leaves post_texts empty", () => {
    const m = join(dir, "upto6");
    mkdirSync(m);
    for (const f of [
      "0001_items.sql",
      "0002_transcripts.sql",
      "0003_summaries.sql",
      "0004_digests.sql",
      "0005_summary_failures.sql",
      "0006_send_started.sql",
    ]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v6.db"));
    old.pragma("foreign_keys = ON");
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(6);
    old
      .prepare(
        `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, filter_status) VALUES
         ('v1', 'UC1', 'Video', 'https://www.youtube.com/watch?v=v1', '2026-11-01T00:00:00Z', 's', 'video', 'accepted'),
         ('post-0123456789abcdef', 'https://blog.example/feed', 'Post', 'https://blog.example/p', '2026-11-02T00:00:00Z', 's', 'post', 'accepted')`,
      )
      .run();
    old.prepare(`INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W45', 'digest/2026-W45.md', 'c', 'b')`).run();

    expect(migrate(old)).toBe(2);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id, kind FROM items ORDER BY id").all()).toEqual([
      { id: "post-0123456789abcdef", kind: "post" },
      { id: "v1", kind: "video" },
    ]);
    expect(old.prepare("SELECT count(*) AS n FROM digests").get()).toEqual({ n: 1 });
    expect(old.prepare("SELECT count(*) AS n FROM post_texts").get()).toEqual({ n: 0 });
    old
      .prepare(
        `INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at, detail)
         VALUES ('post-0123456789abcdef', 'feed', 1, 'hello', 5, 'f', NULL)`,
      )
      .run();
    expect(() =>
      old.prepare(`INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at) VALUES ('v1', 'other', 1, 'x', 1, 'f')`).run(),
    ).toThrow(/CHECK/);
    old.prepare("DELETE FROM items WHERE id = 'post-0123456789abcdef'").run();
    expect(old.prepare("SELECT count(*) AS n FROM post_texts").get()).toEqual({ n: 0 });
    expect(old.pragma("foreign_key_check")).toEqual([]);
    old.close();
  });

  it("applies 0008 to a populated v7 database, keeps every row and leaves source_health empty", () => {
    const m = join(dir, "upto7");
    mkdirSync(m);
    for (const f of [
      "0001_items.sql",
      "0002_transcripts.sql",
      "0003_summaries.sql",
      "0004_digests.sql",
      "0005_summary_failures.sql",
      "0006_send_started.sql",
      "0007_post_texts.sql",
    ]) {
      copyFileSync(fileURLToPath(new URL(`./migrations/${f}`, import.meta.url)), join(m, f));
    }
    const old = new Database(join(dir, "v7.db"));
    old.pragma("foreign_keys = ON");
    migrate(old, m);
    expect(old.pragma("user_version", { simple: true })).toBe(7);
    old
      .prepare(
        `INSERT INTO items (id, source_id, title, url, published_at, seen_at, kind, filter_status) VALUES
         ('v1', 'UC1', 'Video', 'https://www.youtube.com/watch?v=v1', '2026-11-01T00:00:00Z', 's', 'video', 'accepted')`,
      )
      .run();
    old.prepare(`INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W45', 'digest/2026-W45.md', 'c', 'b')`).run();

    expect(migrate(old)).toBe(1);
    expect(old.pragma("user_version", { simple: true })).toBe(8);
    expect(old.prepare("SELECT id FROM items").all()).toEqual([{ id: "v1" }]);
    expect(old.prepare("SELECT count(*) AS n FROM digests").get()).toEqual({ n: 1 });
    expect(old.prepare("SELECT count(*) AS n FROM source_health").get()).toEqual({ n: 0 });
    expect(() =>
      old.prepare(`INSERT INTO source_health (source, kind, last_checked_at, problem) VALUES ('@a', 'youtube', 't', 'failed')`).run(),
    ).toThrow(/CHECK/);
    old.close();
  });

  it("opens with foreign_keys on", () => {
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("throws on a database newer than the code", () => {
    db.pragma("user_version = 9");
    expect(() => migrate(db)).toThrow(/newer/);
    expect(() => migrate(db)).toThrow(expect.objectContaining({ code: "DB_TOO_NEW" }));
  });

  it("a missing migrations directory is MIGRATIONS_MISSING in migrate and migrationCount", () => {
    const missing = join(dir, "nope");
    expect(() => migrate(db, missing)).toThrow(expect.objectContaining({ code: "MIGRATIONS_MISSING" }));
    expect(() => migrationCount(missing)).toThrow(expect.objectContaining({ code: "MIGRATIONS_MISSING" }));
  });
});

describe("item store", () => {
  it("CHECK rejects a bad filter_status", () => {
    const store = createItemStore(db);
    expect(() => store.insertItem(item({ filterStatus: "bogus" as never }))).toThrow(/CHECK/);
  });

  it("a duplicate insertItem writes nothing and leaves the row unchanged", () => {
    const store = createItemStore(db);
    expect(store.insertItem(item())).toBe(true);
    expect(store.insertItem(item({ title: "Changed", filterStatus: "accepted" }))).toBe(false);
    const row = db.prepare("SELECT title, filter_status FROM items WHERE id = 'vid1'").get();
    expect(row).toEqual({ title: "First title", filter_status: "pending" });
    expect(db.prepare("SELECT count(*) AS n FROM items").get()).toEqual({ n: 1 });
  });

  it("a throw inside inTransaction rolls back every write", () => {
    const store = createItemStore(db);
    expect(() =>
      store.inTransaction(() => {
        store.insertItem(item({ id: "a" }));
        store.insertItem(item({ id: "b" }));
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(db.prepare("SELECT count(*) AS n FROM items").get()).toEqual({ n: 0 });
  });

  it("knownIds and pendingIds report what is stored", () => {
    const store = createItemStore(db);
    store.insertItem(item({ id: "a" }));
    store.insertItem(item({ id: "b", filterStatus: "accepted", durationSec: 600 }));
    store.insertItem(item({ id: "c", sourceId: "UC2" }));
    expect(store.knownIds(["a", "b", "z"])).toEqual(new Set(["a", "b"]));
    expect(store.pendingIds("UC1")).toEqual(["a"]);
  });

  it("resolvePending moves a pending row and stores the audio language", () => {
    const store = createItemStore(db);
    store.insertItem(item());
    store.resolvePending("vid1", 600, "de", "accepted");
    expect(db.prepare("SELECT duration_sec, filter_status, audio_language FROM items").get()).toEqual({
      duration_sec: 600,
      filter_status: "accepted",
      audio_language: "de",
    });
  });

  it("insertItem stores the audio language as given, and null when absent", () => {
    const store = createItemStore(db);
    store.insertItem(item({ id: "a", audioLanguage: "pl-PL" }));
    store.insertItem(item({ id: "b" }));
    expect(db.prepare("SELECT id, audio_language FROM items ORDER BY id").all()).toEqual([
      { id: "a", audio_language: "pl-PL" },
      { id: "b", audio_language: null },
    ]);
  });

  it("resolvePending leaves a non-pending row unchanged", () => {
    const store = createItemStore(db);
    store.insertItem(item({ filterStatus: "too_short", durationSec: 100 }));
    store.resolvePending("vid1", 900, "en", "accepted");
    expect(db.prepare("SELECT duration_sec, filter_status FROM items").get()).toEqual({
      duration_sec: 100,
      filter_status: "too_short",
    });
  });

  it("deletePending deletes a pending row and returns false for a decided or missing row", () => {
    const store = createItemStore(db);
    store.insertItem(item({ id: "p" }));
    store.insertItem(item({ id: "d", filterStatus: "accepted", durationSec: 600 }));
    expect(store.deletePending("p")).toBe(true);
    expect(store.deletePending("p")).toBe(false);
    expect(store.deletePending("d")).toBe(false);
    expect(store.deletePending("nope")).toBe(false);
    expect(db.prepare("SELECT id FROM items").all()).toEqual([{ id: "d" }]);
  });

  it("resolvePending returns true only when a pending row changed", () => {
    const store = createItemStore(db);
    store.insertItem(item({ id: "p" }));
    store.insertItem(item({ id: "d", filterStatus: "too_short", durationSec: 100 }));
    expect(store.resolvePending("p", 600, null, "accepted")).toBe(true);
    expect(store.resolvePending("d", 900, null, "accepted")).toBe(false);
    expect(store.resolvePending("missing", 900, null, "accepted")).toBe(false);
  });

  it("knownIds answers a mixed list in one call and an empty list with an empty set", () => {
    const store = createItemStore(db);
    store.insertItem(item({ id: "a" }));
    store.insertItem(item({ id: "b" }));
    const many = Array.from({ length: 120 }, (_, i) => `x${i}`);
    expect(store.knownIds([...many, "a", "b"])).toEqual(new Set(["a", "b"]));
    expect(store.knownIds([])).toEqual(new Set());
  });
});

describe("migration tracks", () => {
  it("openDatabase with a directory applies that track, not the engine one", () => {
    const m = join(dir, "track");
    mkdirSync(m);
    writeFileSync(join(m, "0001_t.sql"), "CREATE TABLE only_here (x);");
    const other = openDatabase(join(dir, "track.db"), m);
    expect(other.pragma("user_version", { simple: true })).toBe(1);
    const names = other.prepare("SELECT name FROM sqlite_master WHERE name = 'items'").all();
    expect(names).toEqual([]);
    other.close();
  });

  it("the engine track is still the default and migrationCount stays 8", () => {
    expect(migrationCount()).toBe(8);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'items'").all()).toHaveLength(1);
  });

  it("an 8-file engine dir still accepts a database the engine track made", () => {
    const m = join(dir, "eight");
    mkdirSync(m);
    for (let i = 1; i <= 8; i++) {
      writeFileSync(join(m, `${String(i).padStart(4, "0")}_x${i}.sql`), `CREATE TABLE IF NOT EXISTS x${i} (a);`);
    }
    expect(migrate(db, m)).toBe(0);
  });
});
