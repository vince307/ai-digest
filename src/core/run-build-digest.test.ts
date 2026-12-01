import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./db/items";
import { openDatabase, type Db } from "./db/open";
import { createSourceHealthStore, type SourceCheck } from "./db/source-health";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "./db/editions";
import { faultyDb } from "./test-fault-db";
import { createSummaryStore } from "./db/summaries";
import { createTranscriptStore } from "./db/transcripts";
import { writeFileAtomic } from "./fs-atomic";
import { BUILD_SKIPPED_ERE } from "../../deploy/engine-line-fixtures";
import { runBuildDigest, type RunBuildDigestDeps } from "./run-build-digest";

const REPO = resolve(__dirname, "../..");
const W46 = new Date("2026-11-13T05:00:00Z"); // ISO week 46
const W47 = new Date("2026-11-20T05:00:00Z"); // ISO week 47
const V = (n: number) => `vid${String(n).padStart(8, "0")}`;

let dir: string;
const dbPath = () => join(dir, "data", "ai-digest.db");
const digestFile = (label: string) => join(dir, "digest", `${label}.md`);

const sum = (verdict: "watch" | "skim" | "skip" = "watch") => ({
  tldr: "Krótko.",
  whats_new: ["Nowość"],
  for_whom: "Dla devów",
  verdict,
  verdict_reason: "Powód",
  highlights: [],
  tags: [],
});

function withDb<T>(fn: (db: Db) => T): T {
  const db = openDatabase(dbPath());
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

const addVideo = (n: number, over: Partial<NewItem> = {}) =>
  withDb((db) => {
    createItemStore(db).insertItem({
      id: V(n),
      sourceId: "UC1",
      title: `Film ${n}`,
      url: `https://www.youtube.com/watch?v=${V(n)}`,
      publishedAt: "2026-11-05T10:00:00Z",
      seenAt: "2026-11-06T06:00:00Z",
      kind: "video",
      durationSec: 600,
      audioLanguage: null,
      filterStatus: "accepted",
      ...over,
    });
    createTranscriptStore(db).recordAttempt(
      V(n),
      { status: "ok", mechanism: "primary", language: "en", trackKind: "manual", text: "hello", chars: 5 },
      "2026-11-10T00:00:00Z",
    );
  });

const saveSummary = (n: number, verdict: "watch" | "skim" | "skip" = "watch") =>
  withDb((db) =>
    createSummaryStore(db).save({
      itemId: V(n),
      summary: sum(verdict),
      model: "m",
      promptSha256: "h",
      inputChars: 1,
      trimmed: false,
      usage: null,
      costUsd: null,
      createdAt: "2026-11-12T00:00:00Z",
    }),
  );

const ready = (n: number, over: Partial<NewItem> = {}) => {
  addVideo(n, over);
  saveSummary(n);
};

const corrupt = (n: number) =>
  withDb((db) =>
    db
      .prepare(
        `INSERT OR REPLACE INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES (?, 'watch', '{"nope":1}', 'm', 'h', 1, 0, '2026-11-12T00:00:00Z')`,
      )
      .run(V(n)),
  );

interface Run {
  code: number;
  out: string[];
  err: string[];
}

function build(now: Date, over: Partial<RunBuildDigestDeps> = {}, args: string[] = []): Run {
  const out: string[] = [];
  const err: string[] = [];
  const deps: RunBuildDigestDeps = {
    root: dir,
    openDatabase,
    now: () => now,
    channels: () => new Map([["UC1", "@Kanał"]]),
    writeFile: writeFileAtomic,
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
  return { code: runBuildDigest(deps, args), out, err };
}

const read = (label: string) => readFileSync(digestFile(label), "utf8");
const count = (sql: string) => withDb((db) => (db.prepare(sql).get() as { c: number }).c);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-build-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("first build", () => {
  it("writes the week file, records digest and claims, prints the summary and held lines", () => {
    ready(1);
    ready(2);
    saveSummary(2, "skip");
    addVideo(3); // ok transcript, no summary: held
    const r = build(W46);
    expect(r.code).toBe(0);
    const text = read("2026-W46");
    expect(text).toContain("# AI Digest — tydzień 46");
    expect(text).toContain("Film 1");
    expect(text).toContain("## ⏭ Pomiń");
    expect(text).not.toContain("Film 3");
    expect(r.out[0]).toBe(
      "build-digest: week=2026-W46 edition=2026-W46-5 file=digest/2026-W46.md added=2 listed=2 watch=1 skim=0 skip=1 no_transcript=0 held=1 skipped=0 posts=0 post_watch=0 post_skim=0 post_skip=0 unreadable=0 auto_pick=0 sources_failing=0",
    );
    expect(r.out[1]).toMatch(/^held: .* oldest=\d{4}-\d{2}-\d{2}$/);
    expect(r.out[1]).toContain("no_summary=1");
    expect(count("SELECT count(*) c FROM digest_items")).toBe(2);
    expect(withDb((db) => db.prepare("SELECT path FROM digests WHERE week='2026-W46'").get())).toEqual({ path: "digest/2026-W46.md" });
  });

  it("an empty build in a new week still writes a file and exits 0", () => {
    const r = build(W46);
    expect(r.code).toBe(0);
    expect(read("2026-W46")).toContain("Brak nowych pozycji");
    expect(read("2026-W46")).toContain("0 nowych");
  });
});

describe("posts", () => {
  const POST = "post-0123456789abcdef";
  const addPostWithSummary = () => {
    withDb((db) => {
      createItemStore(db).insertItem({
        id: POST,
        sourceId: "https://simonwillison.net/atom/everything/",
        title: "Wpis 1",
        url: "https://simonwillison.net/p1",
        publishedAt: "2026-11-10T00:00:00Z",
        seenAt: "2026-11-11T06:00:00Z",
        kind: "post",
        durationSec: null,
        audioLanguage: null,
        filterStatus: "accepted",
      });
      db.prepare(
        "INSERT INTO post_texts (item_id, origin, complete, text, chars, fetched_at) VALUES (?, 'feed', 1, 't', 1, '2026-11-11T06:00:00Z')",
      ).run(POST);
      db.prepare(
        `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
         VALUES (?, 'watch', ?, 'm', 'h', 1, 0, '2026-11-11T07:00:00Z')`,
      ).run(POST, JSON.stringify(sum("watch")));
    });
  };

  it("claims a post once, renders Blogi, prints posts=1 and oldest=-", () => {
    addPostWithSummary();
    const r = build(W46);
    expect(r.out[0]).toBe(
      "build-digest: week=2026-W46 edition=2026-W46-5 file=digest/2026-W46.md added=1 listed=1 watch=0 skim=0 skip=0 no_transcript=0 held=0 skipped=0 posts=1 post_watch=1 post_skim=0 post_skip=0 unreadable=0 auto_pick=0 sources_failing=0",
    );
    expect(r.out[1]).toMatch(/ oldest=-$/);
    expect(read("2026-W46")).toContain("## 📝 Blogi");
    expect(count("SELECT count(*) c FROM digest_items WHERE section='post'")).toBe(1);
    const again = build(W47);
    expect(again.out[0]).toContain("added=0 listed=0");
    expect(read("2026-W47")).not.toContain("📝");
  });
});

describe("one digest per item", () => {
  it("lost: an item summarised after build W46 appears in W47, not W46", () => {
    ready(1);
    build(W46);
    addVideo(2); // published before W46 build, summarised later
    saveSummary(2);
    addVideo(3, { seenAt: "2026-11-19T06:00:00Z", publishedAt: "2026-11-18T10:00:00Z" });
    saveSummary(3);
    expect(build(W47).code).toBe(0);
    expect(read("2026-W47")).toContain("Film 2");
    expect(read("2026-W47")).toContain("Film 3");
    expect(read("2026-W46")).not.toContain("Film 2");
  });

  it("repeated: a re-summarised item stays in W46 and W46's file is not rewritten", () => {
    ready(1);
    build(W46);
    const before = read("2026-W46");
    const old = new Date("2026-01-01T00:00:00Z");
    utimesSync(digestFile("2026-W46"), old, old);
    saveSummary(1, "skip"); // the --force path
    ready(2);
    build(W47);
    expect(read("2026-W47")).not.toContain("Film 1");
    expect(read("2026-W47")).toContain("Film 2");
    expect(read("2026-W46")).toBe(before);
    expect(statSync(digestFile("2026-W46")).mtime.getTime()).toBe(old.getTime());
  });

  it("a same-week rebuild lists old and new items once and a third build adds nothing", () => {
    ready(1);
    build(W46);
    ready(2);
    const r2 = build(new Date("2026-11-14T05:00:00Z"));
    expect(r2.out[0]).toContain("added=1 listed=2");
    const text = read("2026-W46");
    expect(text).toContain("Film 1");
    expect(text).toContain("Film 2");
    expect(count("SELECT count(*) c FROM digest_items")).toBe(2);
    const r3 = build(new Date("2026-11-15T05:00:00Z"));
    expect(r3.out[0]).toContain("added=0 listed=2");
    expect(read("2026-W46")).toBe(text);
  });
});

describe("exhausted failures", () => {
  const failTranscript = (n: number, times: number) =>
    withDb((db) => {
      for (let i = 0; i < times; i++) createTranscriptStore(db).recordAttempt(V(n), { status: "blocked" }, "2026-11-10T00:00:00Z");
    });
  const failSummary = (n: number, times: number) =>
    withDb((db) => {
      for (let i = 0; i < times; i++) createSummaryStore(db).recordFailure(V(n), "bad", "2026-11-10T00:00:00Z");
    });
  const noTranscriptItem = (n: number) =>
    withDb((db) =>
      createItemStore(db).insertItem({
        id: V(n), sourceId: "UC1", title: `Film ${n}`, url: `https://www.youtube.com/watch?v=${V(n)}`,
        publishedAt: "2026-11-05T10:00:00Z", seenAt: "2026-11-06T06:00:00Z", kind: "video",
        durationSec: 600, audioLanguage: null, filterStatus: "accepted",
      }),
    );

  it("lists an exhausted transcript failure in week A only", () => {
    noTranscriptItem(1);
    failTranscript(1, 3);
    const a = build(W46);
    expect(a.out[0]).toContain("no_transcript=1");
    expect(read("2026-W46")).toContain(`- [Film 1](https://www.youtube.com/watch?v=${V(1)})\n`);
    expect(read("2026-W46")).not.toContain("nie udało się streścić");
    build(W47);
    expect(read("2026-W47")).not.toContain("Film 1");
  });

  it("lists an exhausted summary failure with the suffix in week A only", () => {
    addVideo(1);
    failSummary(1, 3);
    build(W46);
    expect(read("2026-W46")).toContain(`- [Film 1](https://www.youtube.com/watch?v=${V(1)}) — nie udało się streścić`);
    build(W47);
    expect(read("2026-W47")).not.toContain("Film 1");
  });

  it("an under-limit failure built in week A and exhausted later is listed in week B", () => {
    addVideo(1);
    failSummary(1, 2);
    const a = build(W46);
    expect(a.out[0]).toContain("added=0");
    expect(a.out[1]).toContain("no_summary=1");
    failSummary(1, 1);
    build(W47);
    expect(read("2026-W47")).toContain(`- [Film 1](https://www.youtube.com/watch?v=${V(1)}) — nie udało się streścić`);
  });
});

describe("concurrent builds", () => {
  it("a held write lock makes the build exit 2 with no file, digest row or claim", () => {
    ready(1);
    const other = new Database(dbPath());
    other.exec("BEGIN IMMEDIATE");
    try {
      const r = build(W46, {
        openDatabase: (p) => {
          const db = openDatabase(p);
          db.pragma("busy_timeout = 0");
          return db;
        },
      });
      expect(r.code).toBe(2);
      expect(r.err.length).toBeGreaterThan(0);
    } finally {
      other.exec("ROLLBACK");
      other.close();
    }
    expect(existsSync(digestFile("2026-W46"))).toBe(false);
    expect(count("SELECT count(*) c FROM digests")).toBe(0);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(0);
  });

  it("a build through a second connection after the first committed does not repeat items", () => {
    ready(1);
    const a = openDatabase(dbPath());
    const b = openDatabase(dbPath());
    try {
      const ra = build(W46, { openDatabase: () => a });
      const rb = build(W46, { openDatabase: () => b });
      expect(ra.out[0]).toContain("added=1");
      expect(rb.out[0]).toContain("added=0 listed=1");
      expect(read("2026-W46").match(/Film 1/g)).toHaveLength(1);
    } finally {
      a.close();
      b.close();
    }
  });
});

describe("containment and failures", () => {
  it("a corrupt summary is skipped, logged, unclaimed; the file is written; exit 1; a fixed one lists next time", () => {
    ready(1);
    ready(2);
    corrupt(2);
    const r = build(W46);
    expect(r.code).toBe(1);
    expect(read("2026-W46")).toContain("Film 1");
    expect(read("2026-W46")).not.toContain("Film 2");
    expect(r.err.some((l) => l.startsWith(`item=${V(2)} skipped reason=`))).toBe(true);
    expect(r.out[0]).toContain("skipped=1");
    expect(count("SELECT count(*) c FROM digest_items")).toBe(1);
    saveSummary(2);
    const r2 = build(W47);
    expect(r2.code).toBe(0);
    expect(read("2026-W47")).toContain("Film 2");
  });

  it("an invalid summary whose retries are spent is claimed as a failed summary and the build exits 0 (OB-335)", () => {
    ready(1);
    ready(2);
    corrupt(2);
    withDb((db) => {
      for (let i = 0; i < 3; i++) createSummaryStore(db).recordFailure(V(2), "r", "2026-11-12T00:00:00Z");
    });
    const r = build(W46);
    expect(r.code).toBe(0);
    expect(read("2026-W46")).toContain("Film 2");
    expect(read("2026-W46")).toContain("nie udało się streścić");
    expect(r.err.some((l) => l.includes("skipped reason="))).toBe(false);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(2);
  });

  it("an invalid summary under the limit still skips and exits 1 (OB-335)", () => {
    ready(1);
    ready(2);
    corrupt(2);
    withDb((db) => {
      for (let i = 0; i < 2; i++) createSummaryStore(db).recordFailure(V(2), "r", "2026-11-12T00:00:00Z");
    });
    const r = build(W46);
    expect(r.code).toBe(1);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(1);
  });

  it("a claimed row that turned unreadable prints a skipped line with claimed=yes and is not counted as watch (OB-336)", () => {
    ready(1);
    ready(2);
    expect(build(W46).code).toBe(0);
    corrupt(2); // column says watch
    const r = build(W46);
    expect(r.code).toBe(1);
    expect(r.err.some((l) => /^item=vid00000002 skipped reason=.* claimed=yes$/.test(l))).toBe(true);
    expect(r.out[0]).toContain(" watch=1 ");
    expect(r.out[0]).toMatch(/ skipped=1 posts=0 post_watch=0 post_skim=0 post_skip=0 unreadable=1 auto_pick=0 sources_failing=0$/);
    expect(read("2026-W46")).toMatch(/1 nowych · 1 warto obejrzeć/);
  });

  it("the unclaimed invalid line keeps its exact shape (no claimed word)", () => {
    ready(1);
    corrupt(1);
    const r = build(W46);
    expect(r.err.filter((l) => l.startsWith("item="))).toHaveLength(1);
    expect(r.err.find((l) => l.startsWith("item="))).toMatch(/^item=vid00000001 skipped reason=summary fails schema at /);
    expect(r.err.join("\n")).not.toContain("claimed=yes");
  });

  it("a missing channels.json gives raw-id labels and exit 0", () => {
    ready(1);
    const r = build(W46, { channels: () => new Map() });
    expect(r.code).toBe(0);
    expect(read("2026-W46")).toContain("UC1");
  });

  it("a failing writeFile exits 2 and rolls back the claims and the digest row", () => {
    ready(1);
    const r = build(W46, {
      writeFile: () => {
        throw new Error("disk full");
      },
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("disk full");
    expect(count("SELECT count(*) c FROM digests")).toBe(0);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(0);
  });

  it("a database that cannot open exits 2", () => {
    const r = build(W46, {
      openDatabase: () => {
        throw new Error("cannot open");
      },
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("cannot open");
  });

  it("a database that cannot open prints the error name and code, scrubbed (DG-3)", () => {
    const r = build(W46, {
      openDatabase: () => {
        throw Object.assign(new TypeError("cannot open http://u:s3cret@h/x"), { code: "SQLITE_CANTOPEN" });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["TypeError: cannot open http://***@h/x | SQLITE_CANTOPEN"]);
  });

  it("a build failure prints the error name and the cause chain (DG-3)", () => {
    ready(1);
    const r = build(W46, {
      writeFile: () => {
        throw new Error("write failed", { cause: Object.assign(new Error("no space left"), { code: "ENOSPC" }) });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("Error: write failed | ENOSPC | no space left");
  });

  it("any argument prints the usage line, exits 2 and does not open the database", () => {
    let opened = false;
    const r = build(W46, { openDatabase: (p) => ((opened = true), openDatabase(p)) }, ["x"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("usage: build-digest [--tuesday]");
    expect(opened).toBe(false);
  });
});

describe("sent-week rule", () => {
  const markSent = (label: string) =>
    withDb((db) => db.prepare("UPDATE digests SET sent_at = '2026-11-14T07:00:00Z', send_started_at = '2026-11-14T07:00:00Z' WHERE week = ?").run(label));
  const markStartedOnly = (label: string) =>
    withDb((db) => db.prepare("UPDATE digests SET send_started_at = '2026-11-14T07:00:00Z' WHERE week = ?").run(label));
  const builtAt = (label: string) =>
    withDb((db) => (db.prepare("SELECT built_at b FROM digests WHERE week = ?").get(label) as { b: string }).b);

  const guarded = (mark: (label: string) => unknown, expectedLine = "build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added") => {
    ready(1);
    build(W46);
    mark("2026-W46");
    const before = read("2026-W46");
    const builtBefore = builtAt("2026-W46");
    const old = new Date("2026-01-01T00:00:00Z");
    utimesSync(digestFile("2026-W46"), old, old);
    ready(2);
    const r = build(new Date("2026-11-14T05:00:00Z"));
    expect(r.code).toBe(0);
    expect(r.out).toEqual([expectedLine]);
    expect(read("2026-W46")).toBe(before);
    expect(statSync(digestFile("2026-W46")).mtime.getTime()).toBe(old.getTime());
    expect(builtAt("2026-W46")).toBe(builtBefore);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(1);
    // the item is not lost: next week lists it
    expect(build(W47).code).toBe(0);
    expect(read("2026-W47")).toContain("Film 2");
    expect(read("2026-W46")).not.toContain("Film 2");
  };

  it("a sent week takes no claims, keeps its file and built_at, and the item lands in the next week", () => {
    guarded(markSent);
  });

  it("a week with only send_started_at set is guarded the same way, and says the send is not confirmed (DG-4)", () => {
    guarded(markStartedOnly, "build-digest: week=2026-W46 edition=2026-W46-5 send started at 2026-11-14T07:00:00Z not confirmed; nothing added (run send to check)");
  });

  it("an unsent week still rebuilds as before", () => {
    ready(1);
    build(W46);
    ready(2);
    const r = build(new Date("2026-11-14T05:00:00Z"));
    expect(r.out[0]).toContain("added=1 listed=2");
    expect(read("2026-W46")).toContain("Film 2");
  });
});

describe("real entry point under tsx", () => {
  const tsx = join(REPO, "node_modules/.bin/tsx");
  const cli = join(REPO, "src/core/cli.ts");
  const env = () => {
    const e: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    delete e.ANTHROPIC_API_KEY;
    return e;
  };

  it("builds on an empty root and writes the week file", () => {
    const r = spawnSync(tsx, [cli, "build-digest"], { cwd: dir, env: env(), encoding: "utf8" });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("build-digest: week=");
    const label = /week=(\S+)/.exec(r.stdout)![1]!;
    expect(existsSync(digestFile(label))).toBe(true);
  }, 60_000);

  it("an argument exits 2 with the usage line", () => {
    const r = spawnSync(tsx, [cli, "build-digest", "x"], { cwd: dir, env: env(), encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage: build-digest");
  }, 60_000);
});

describe("sources with errors", () => {
  const record = (checks: SourceCheck[], now: string) => withDb((db) => createSourceHealthStore(db).record(checks, now));
  const bad: SourceCheck = { source: "https://latent.space/feed", kind: "blog", problem: "failed", reason: "HTTP 500" };

  it("lists a source failing since the previous digest and counts it in the build line", () => {
    ready(1);
    build(W46);
    record([bad], "2026-11-17T04:00:00.000Z");
    const r = build(W47);
    expect(r.out[0]).toMatch(/ unreadable=0 auto_pick=0 sources_failing=1$/);
    expect(read("2026-W47")).toContain("## ⚠️ Źródła z błędami\n\n- latent.space (blog) — błąd pobierania od 2026-11-17\n");
  });

  it("a rebuild in the same week still lists it (the current week is not the previous digest)", () => {
    build(W46);
    record([bad], "2026-11-17T04:00:00.000Z");
    build(W47);
    const again = build(new Date("2026-11-21T05:00:00Z"));
    expect(again.out[0]).toMatch(/ sources_failing=1$/);
    expect(read("2026-W47")).toContain("Źródła z błędami");
  });

  it("leaves a closed week untouched", () => {
    build(W46);
    withDb((db) => db.prepare("UPDATE digests SET sent_at = ? WHERE week = '2026-W46'").run("2026-11-13T06:00:00Z"));
    record([bad], "2026-11-13T04:00:00.000Z");
    const r = build(new Date("2026-11-14T05:00:00Z"));
    expect(r.out[0]).toBe("build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added");
    expect(read("2026-W46")).not.toContain("Źródła z błędami");
  });
});

describe("wrapper seam: the build-digest line (plan-review F2)", () => {
  it("a skipped item makes the real line match the build-skipped ERE; a clean week does not", () => {
    ready(1);
    corrupt(1);
    expect(build(W46).out[0]).toMatch(new RegExp(BUILD_SKIPPED_ERE));
    const clean = mkdtempSync(join(tmpdir(), "aidigest-build-clean-"));
    try {
      const out: string[] = [];
      runBuildDigest(
        { root: clean, openDatabase, now: () => W47, channels: () => new Map(), writeFile: writeFileAtomic, out: (l) => out.push(l), err: () => undefined },
        [],
      );
      expect(out[0]).not.toMatch(new RegExp(BUILD_SKIPPED_ERE));
    } finally {
      rmSync(clean, { recursive: true, force: true });
    }
  });
});

describe("automatic pick on the build line", () => {
  it("prints auto_pick=1 before sources_failing= on an all-skip week and matches BUILD_SKIPPED_ERE only when something was skipped", () => {
    ready(1);
    saveSummary(1, "skip");
    ready(2);
    saveSummary(2, "skip");
    const clean = build(W46);
    expect(clean.code).toBe(0);
    expect(clean.out[0]).toMatch(/ unreadable=0 auto_pick=1 sources_failing=0$/);
    expect(new RegExp(BUILD_SKIPPED_ERE).test(clean.out[0]!)).toBe(false);
    expect(read("2026-W46")).toContain("wybór automatyczny: 1");
    const dirty = clean.out[0]!.replace(" skipped=0 ", " skipped=1 ");
    expect(new RegExp(BUILD_SKIPPED_ERE).test(dirty)).toBe(true);
  });

  it("prints auto_pick=0 when a watch item exists", () => {
    ready(1);
    ready(2);
    saveSummary(2, "skip");
    expect(build(W46).out[0]).toMatch(/ auto_pick=0 sources_failing=0$/);
  });
});

// ---- editions (two-weekly-editions, phase 2) --------------------------------------------------------------------

const MON = new Date("2026-11-09T05:00:00Z"); // 2026-W46 Monday
const TUE = new Date("2026-11-10T05:00:00Z"); // 2026-W46 Tuesday
const SAT = new Date("2026-11-14T05:00:00Z"); // 2026-W46 Saturday
function editionsDb<T>(fn: (db: Db) => T): T {
  const db = openDatabase(join(dir, "data", "editions.db"), join(REPO, "src/core/db/editions-migrations"));
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
const editionLabels = () => editionsDb((db) => (db.prepare("SELECT label FROM editions ORDER BY label").all() as { label: string }[]).map((r) => r.label));

describe("editions", () => {
  it("no flag builds the Friday edition on every weekday and --tuesday builds the Tuesday one", () => {
    ready(1);
    for (const day of [MON, TUE, W46, SAT]) expect(build(day).out[0]).toContain("week=2026-W46 edition=2026-W46-5 ");
    expect(editionLabels()).toEqual(["2026-W46-5"]);
    ready(2);
    const t = build(TUE, {}, ["--tuesday"]);
    expect(t.code).toBe(0);
    expect(t.out[0]).toMatch(/^build-digest: week=2026-W46 edition=2026-W46-2 file=digest\/2026-W46\.md added=1 /);
    expect(editionLabels()).toEqual(["2026-W46-2", "2026-W46-5"]);
  });

  it("any other argument exits 2 with the usage line", () => {
    for (const args of [["--friday"], ["--tuesday", "x"], ["2026-W46"]]) {
      const r = build(W46, {}, args);
      expect(r.code).toBe(2);
      expect(r.err).toEqual(["usage: build-digest [--tuesday]"]);
    }
  });

  it("writes the edition file and the cumulative week file; a Friday-only week has identical files", () => {
    ready(1);
    ready(2);
    build(W46);
    expect(read("2026-W46-5")).toBe(read("2026-W46"));
    expect(read("2026-W46")).toContain("# AI Digest — tydzień 46 (");
    expect(read("2026-W46")).not.toContain("piątek");
  });

  it("Friday after a sent Tuesday claims only the new items and has the slot headers", () => {
    ready(1);
    build(TUE, {}, ["--tuesday"]);
    ready(2);
    const f = build(W46);
    expect(f.out[0]).toContain("edition=2026-W46-5");
    expect(f.out[0]).toContain("added=1 listed=1 ");
    expect(read("2026-W46-5")).toContain("Film 2");
    expect(read("2026-W46-5")).not.toContain("Film 1");
    expect(read("2026-W46-5")).toContain("# AI Digest — tydzień 46 · piątek (10–13 listopada 2026)"); // since the Tuesday build
    expect(read("2026-W46-2")).toContain("tydzień 46 · wtorek (");
    // the cumulative week file keeps today's header and lists both
    expect(read("2026-W46")).toContain("Film 1");
    expect(read("2026-W46")).toContain("Film 2");
    expect(read("2026-W46")).toMatch(/^# AI Digest — tydzień 46 \(\d/);
  });

  it("a closed edition prints already sent and adds nothing", () => {
    ready(1);
    build(W46);
    editionsDb((db) => db.prepare("UPDATE editions SET sent_at = ?, send_started_at = ? WHERE label = '2026-W46-5'").run("2026-11-13T07:00:05Z", "2026-11-13T07:00:00Z"));
    ready(2);
    const r = build(SAT);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added"]);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(1);
  });

  it("an edition with a send marker but no confirmation says so", () => {
    ready(1);
    build(W46);
    editionsDb((db) => db.prepare("UPDATE editions SET send_started_at = ? WHERE label = '2026-W46-5'").run("2026-11-13T07:00:00Z"));
    const r = build(SAT);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 send started at 2026-11-13T07:00:00Z not confirmed; nothing added (run send to check)"]);
  });

  it("a week sent by the previous image closes the edition that was never built", () => {
    ready(1);
    withDb((db) => db.prepare("INSERT INTO digests (week, path, created_at, built_at, sent_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-12T00:00:00Z','2026-11-12T00:00:00Z','2026-11-13T07:00:05Z')").run());
    const r = build(W46);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added"]);
  });

  it("sources_failing counts since the previous edition (Tuesday's), not the previous week's digest", () => {
    const bad: SourceCheck = { source: "https://latent.space/feed", kind: "blog", problem: "failed", reason: "HTTP 500" };
    withDb((db) => createSourceHealthStore(db).record([bad], "2026-11-09T04:00:00.000Z"));
    ready(1);
    build(TUE, {}, ["--tuesday"]);
    expect(build(W46).out[0]).toMatch(/ sources_failing=0$/);
  });

  it("an item claimed by the previous image before editions existed joins the open edition", () => {
    ready(1);
    withDb((db) => {
      db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-09T00:00:00Z','2026-11-09T00:00:00Z')").run();
      db.prepare("INSERT INTO digest_items (item_id, week, section, added_at) VALUES (?, '2026-W46', 'summary', '2026-11-09T00:00:00Z')").run(V(1));
    });
    const r = build(W46);
    expect(r.out[0]).toContain("added=0 listed=1 ");
    expect(read("2026-W46-5")).toContain("Film 1");
  });
});

describe("editions: orphaned week and span (audit-m3-fixes p6)", () => {
  const sentWeekRow = () =>
    withDb((db) => db.prepare("INSERT INTO digests (week, path, created_at, built_at, sent_at, send_started_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-10T06:00:00Z','2026-11-10T06:00:00Z','2026-11-10T07:00:05Z','2026-11-10T07:00:00Z')").run());

  it("a sent week whose Tuesday file survives without edition rows says by=week orphaned=1 and exits 1", () => {
    ready(1);
    mkdirSync(join(dir, "digest"), { recursive: true });
    writeFileSync(digestFile("2026-W46-2"), "# tuesday\n");
    sentWeekRow();
    const r = build(SAT);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added by=week orphaned=1"]);
    expect(r.code).toBe(1);
  });

  it("a week row sent on a Tuesday with no file and no edition rows is orphaned (restore case)", () => {
    ready(1);
    sentWeekRow();
    const r = build(SAT);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added by=week orphaned=1"]);
    expect(r.code).toBe(1);
  });

  it("restored root: an item collected after the Tuesday claim stays unclaimed and the next week's build lists it", () => {
    ready(1);
    withDb((db) => {
      db.prepare("INSERT INTO digests (week, path, created_at, built_at, sent_at, send_started_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-10T06:00:00Z','2026-11-10T06:00:00Z','2026-11-10T07:00:05Z','2026-11-10T07:00:00Z')").run();
      db.prepare("INSERT INTO digest_items (item_id, week, section, added_at) VALUES (?, '2026-W46', 'summary', '2026-11-10T06:00:00Z')").run(V(1));
    });
    ready(2);
    expect(build(SAT).code).toBe(1); // orphaned: nothing added
    expect(count("SELECT count(*) c FROM digest_items WHERE item_id = '" + V(2) + "'")).toBe(0);
    const r = build(W47);
    expect(r.code).toBe(0);
    expect(read("2026-W47-5")).toContain("Film 2");
    expect(read("2026-W47-5")).not.toContain("Film 1");
  });

  it("a legacy sent week with only the week file keeps today's line and exit 0", () => {
    ready(1);
    withDb((db) => db.prepare("INSERT INTO digests (week, path, created_at, built_at, sent_at, send_started_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-13T06:00:00Z','2026-11-13T06:00:00Z','2026-11-13T07:00:05Z','2026-11-13T07:00:00Z')").run());
    const r = build(SAT);
    expect(r.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added"]);
    expect(r.code).toBe(0);
  });

  it("the span starts at the later of the previous edition and the previous week's digest (#10)", () => {
    // The previous image rebuilt W45 after its edition was recorded: the digest row is the later date.
    const eds = createEditionStore(openEditionsWriter(dir));
    eds.recordBuild("2026-W45-5", "digest/2026-W45-5.md", [], new Date("2026-11-06T05:00:00Z"));
    closeEditionsDbs();
    withDb((db) => db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W45','digest/2026-W45.md','2026-11-08T00:00:00Z','2026-11-08T00:00:00Z')").run());
    ready(1);
    build(TUE, {}, ["--tuesday"]);
    expect(read("2026-W46-2")).toContain("tydzień 46 · wtorek (8–10 listopada 2026)");
  });
});

describe("editions: cross-file order", () => {
  it("an editions.db write fault leaves ai-digest.db without the claim and the digest row", () => {
    ready(1);
    const r = build(W46, {
      openEditions: (root) => faultyDb(openEditionsWriter(root), (sql) => (/INSERT INTO edition_items/.test(sql) ? new Error("boom") : undefined)),
    });
    expect(r.code).toBe(2);
    expect(count("SELECT count(*) c FROM digest_items")).toBe(0);
    expect(count("SELECT count(*) c FROM digests")).toBe(0);
  });

  it("a claim fault leaves editions.db without the edition", () => {
    ready(1);
    const r = build(W46, {
      openDatabase: (p) => faultyDb(openDatabase(p), (sql) => (/INSERT INTO digest_items/.test(sql) ? new Error("boom") : undefined)),
    });
    expect(r.code).toBe(2);
    expect(editionLabels()).toEqual([]);
  });
});
