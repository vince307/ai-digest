import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDigestStore } from "./db/digests";
import { openDatabase } from "./db/open";
import { createEditionStore, openEditionsWriter, closeEditionsDbs } from "./db/editions";
import { runCheckSent, type RunCheckSentDeps } from "./run-check-sent";

const REPO = resolve(__dirname, "../..");
const FRIDAY = new Date("2026-11-13T08:00:00Z"); // 2026-W46
let dir: string;
const dbPath = () => join(dir, "data", "ai-digest.db");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-check-"));
});
afterEach(() => {
  closeEditionsDbs();
  rmSync(dir, { recursive: true, force: true });
});

function seed(week: string, markers: { sent?: string; started?: string } = {}): void {
  const db = openDatabase(dbPath());
  try {
    createDigestStore(db).saveDigest(week, `digest/${week}.md`, FRIDAY);
    if (markers.started) db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?").run(markers.started, week);
    if (markers.sent) db.prepare("UPDATE digests SET sent_at = ? WHERE week = ?").run(markers.sent, week);
  } finally {
    db.close();
  }
}

async function check(now: Date, args: string[] = [], over: Partial<RunCheckSentDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCheckSent(
    { root: dir, openDatabase, now: () => now, out: (l) => out.push(l), err: (l) => err.push(l), ...over },
    args,
  );
  return { code, out, err };
}

describe("check-sent", () => {
  it("a sent current week prints sent and exits 0", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z", sent: "2026-11-13T07:00:05Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-13T07:00:05Z"]);
    expect(r.code).toBe(0);
  });

  it("no row prints not built and exits 1", async () => {
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 not built"]);
    expect(r.code).toBe(1);
  });

  it("a built, unsent week prints built, not sent and exits 1", async () => {
    seed("2026-W46");
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 built, not sent"]);
    expect(r.code).toBe(1);
  });

  it("a started but unconfirmed send is uncertain, never sent", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 uncertain (send started 2026-11-13T07:00:00Z)"]);
    expect(r.code).toBe(1);
  });

  it("uses the Warsaw week: Sunday 23:30 UTC is already Monday of the next week", async () => {
    const r = await check(new Date("2026-11-15T23:30:00Z"));
    expect(r.out).toEqual(["check: week=2026-W47 not built"]);
  });

  it("--previous prints the previous ISO week in the same format and codes", async () => {
    seed("2026-W45", { started: "2026-11-06T07:00:00Z", sent: "2026-11-06T07:00:05Z" });
    const sent = await check(FRIDAY, ["--previous"]);
    expect(sent.out).toEqual(["check: week=2026-W45 sent at 2026-11-06T07:00:05Z"]);
    expect(sent.code).toBe(0);
    const none = await check(new Date("2026-11-23T08:00:00Z"), ["--previous"]);
    expect(none.out).toEqual(["check: week=2026-W47 not built"]);
    expect(none.code).toBe(1);
  });

  it("--previous right after the March DST change names the previous week, not two back", async () => {
    // Monday 2026-03-30 00:30 Warsaw (CEST) = 2026-03-29T22:30Z; 168 h earlier is still Sunday of W12.
    const r = await check(new Date("2026-03-29T22:30:00Z"), ["--previous"]);
    expect(r.out).toEqual(["check: week=2026-W13 not built"]);
  });

  it("--previous across the year boundary names the last week of the previous ISO year", async () => {
    const r = await check(new Date("2027-01-04T08:00:00Z"), ["--previous"]);
    expect(r.out).toEqual(["check: week=2026-W53 not built"]);
  });

  it("any other argument, or --previous with another, is usage and exits 2", async () => {
    for (const args of [["--prev"], ["--previous", "x"], ["x", "--previous"], ["--tuesday", "--previous"]]) {
      const r = await check(FRIDAY, args);
      expect(r.code).toBe(2);
      expect(r.err.join("\n")).toContain("usage: check-sent [--previous|--tuesday]");
    }
  });

  it("an argument is a usage error and exits 2", async () => {
    const r = await check(FRIDAY, ["2026-W46"]);
    expect(r.code).toBe(2);
    expect(r.out).toEqual([]);
    expect(r.err.join("\n")).toContain("usage: check-sent");
  });

  it("a database that cannot open exits 2", async () => {
    const r = await check(FRIDAY, [], {
      openDatabase: () => {
        throw new Error("cannot open");
      },
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("cannot open");
  });

  it("the open failure line carries the error name and code, scrubbed (DG-3)", async () => {
    const r = await check(FRIDAY, [], {
      openDatabase: () => {
        throw Object.assign(new TypeError("cannot open http://u:s3cret@h/x"), { code: "SQLITE_CANTOPEN" });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["TypeError: cannot open http://***@h/x | SQLITE_CANTOPEN"]);
  });
});

/** An edition row of the week (built at `at`), optionally with the edition's own markers. */
function seedEdition(label: string, markers: { sent?: string; started?: string } = {}, at = new Date("2026-11-10T05:00:00Z")): void {
  const store = createEditionStore(openEditionsWriter(dir));
  store.saveBuilt(label, `digest/${label}.md`, at);
  if (markers.started) store.beginSend(label, new Date(markers.started), "explicit");
  if (markers.sent) store.markSent(label, new Date(markers.sent));
}

describe("check-sent per edition", () => {
  const TUESDAY = new Date("2026-11-10T08:00:00Z"); // 2026-W46

  it("no flag asks the Friday edition, --tuesday the Tuesday one, --previous last week's Friday", async () => {
    seed("2026-W46");
    seedEdition("2026-W46-5", { started: "2026-11-13T07:00:00Z", sent: "2026-11-13T07:00:05Z" });
    seedEdition("2026-W46-2", { started: "2026-11-10T06:00:00Z" });
    seed("2026-W45");
    seedEdition("2026-W45-5", { started: "2026-11-06T07:00:00Z", sent: "2026-11-06T07:00:05Z" });
    expect(await check(FRIDAY)).toMatchObject({ out: ["check: week=2026-W46 edition=2026-W46-5 sent at 2026-11-13T07:00:05.000Z"], code: 0 });
    expect(await check(TUESDAY, ["--tuesday"])).toMatchObject({ out: ["check: week=2026-W46 edition=2026-W46-2 uncertain (send started 2026-11-10T06:00:00.000Z)"], code: 1 });
    expect(await check(FRIDAY, ["--previous"])).toMatchObject({ out: ["check: week=2026-W45 edition=2026-W45-5 sent at 2026-11-06T07:00:05.000Z"], code: 0 });
  });

  it("a built, unsent edition is built, not sent", async () => {
    seed("2026-W46");
    seedEdition("2026-W46-2");
    expect(await check(TUESDAY, ["--tuesday"])).toMatchObject({ out: ["check: week=2026-W46 edition=2026-W46-2 built, not sent"], code: 1 });
  });

  it("a missing edition is not built, also --tuesday on a legacy week", async () => {
    seed("2026-W46");
    seedEdition("2026-W46-2");
    expect(await check(FRIDAY)).toMatchObject({ out: ["check: week=2026-W46 edition=2026-W46-5 not built"], code: 1 });
    seed("2026-W47");
    expect(await check(new Date("2026-11-17T08:00:00Z"), ["--tuesday"])).toMatchObject({ out: ["check: week=2026-W47 edition=2026-W47-2 not built"], code: 1 });
  });

  it("a week sent by the previous image counts for an edition that was never built", async () => {
    seed("2026-W46");
    seedEdition("2026-W46-2");
    const db = openDatabase(dbPath());
    db.prepare("UPDATE digests SET sent_at = ? WHERE week = '2026-W46'").run("2026-11-13T07:00:05Z");
    db.close();
    expect(await check(FRIDAY)).toMatchObject({ out: ["check: week=2026-W46 edition=2026-W46-5 sent at 2026-11-13T07:00:05Z"], code: 0 });
  });

  it("a legacy week (no edition rows) keeps today's line", async () => {
    seed("2026-W46", { sent: "2026-11-13T07:00:05Z" });
    seedEdition("2026-W45-5");
    expect(await check(FRIDAY)).toMatchObject({ out: ["check: week=2026-W46 sent at 2026-11-13T07:00:05Z"], code: 0 });
  });
});

describe("real entry point under tsx", () => {
  it("on an empty root prints not built, exits 1, and reads no SMTP variable", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) delete env[n];
    const r = spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), "check-sent"], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
    expect(r.stdout).toMatch(/^check: week=\d{4}-W\d{2} not built$/m);
    expect(r.status).toBe(1);
    expect(existsSync(dbPath())).toBe(true);
  }, 60_000);
});

describe("check-sent: orphaned week (audit-m3-fixes p6)", () => {
  const tuesdayFile = (week: string) => {
    mkdirSync(join(dir, "digest"), { recursive: true });
    writeFileSync(join(dir, "digest", `${week}-2.md`), "# tuesday\n");
  };
  it("a sent week with a Tuesday file and no edition rows prints by=week orphaned=1 and exits 1", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z", sent: "2026-11-13T07:00:05Z" });
    tuesdayFile("2026-W46");
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-13T07:00:05Z by=week orphaned=1"]);
    expect(r.code).toBe(1);
  });
  it("--previous names the previous week the same way", async () => {
    seed("2026-W45", { started: "2026-11-06T07:00:00Z", sent: "2026-11-06T07:00:05Z" });
    tuesdayFile("2026-W45");
    const r = await check(FRIDAY, ["--previous"]);
    expect(r.out).toEqual(["check: week=2026-W45 sent at 2026-11-06T07:00:05Z by=week orphaned=1"]);
    expect(r.code).toBe(1);
  });
  it("a week row sent on a Tuesday with no file and no edition rows is orphaned (restore case)", async () => {
    seed("2026-W46", { started: "2026-11-10T07:00:00Z", sent: "2026-11-10T07:00:05Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-10T07:00:05Z by=week orphaned=1"]);
    expect(r.code).toBe(1);
  });
  it("a week row sent on Saturday with no file keeps today's line (exit 0)", async () => {
    seed("2026-W46", { started: "2026-11-14T07:00:00Z", sent: "2026-11-14T07:00:05Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-14T07:00:05Z"]);
    expect(r.code).toBe(0);
  });
  it("a sent week with only its week file prints today's line and exits 0", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z", sent: "2026-11-13T07:00:05Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-13T07:00:05Z"]);
    expect(r.code).toBe(0);
  });
});

describe("check-sent after send --confirm (audit-batch-2026-12 p2)", () => {
  it("a confirmed edition reads sent at the confirm time, not at its send_started_at", async () => {
    const started = "2026-11-13T07:00:00.000Z";
    const confirmed = "2026-11-14T23:00:00.000Z";
    seed("2026-W46", { started, sent: confirmed });
    seedEdition("2026-W46-5", { started, sent: confirmed });
    expect(await check(FRIDAY)).toMatchObject({ out: [`check: week=2026-W46 edition=2026-W46-5 sent at ${confirmed}`], code: 0 });
  });
});
