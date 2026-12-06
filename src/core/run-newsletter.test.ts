import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeNewsletterDbs, confirm, newsletterDbPath, openNewsletterWriter, recordSignup } from "./db/newsletter";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "./db/editions";
import { closeNewsletterSendsDbs, createDeliveryStore, openNewsletterSendsWriter, subscriberKey } from "./db/newsletter-sends";
import { clearReadOnlyHandles } from "./db/read-only";
import { NEWSLETTER_CHECK_PREDATES_ERE, NEWSLETTER_USAGE_PREDATES } from "../../deploy/engine-line-fixtures";
import { runNewsletter, USAGE, type RunNewsletterDeps } from "./run-newsletter";

const NOW = new Date("2026-11-29T10:00:00.000Z");
const DAY = 86_400_000;
const A = "zzsub-a@reader.invalid";
const B = "zzsub-b@reader.invalid";

let root: string;
let out: string[];
let err: string[];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "run-newsletter-"));
  out = [];
  err = [];
});
afterEach(() => {
  closeNewsletterDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const deps = (over: Partial<RunNewsletterDeps> = {}): RunNewsletterDeps => ({
  root,
  env: {},
  now: () => NOW,
  out: (l) => out.push(l),
  err: (l) => err.push(l),
  ...over,
});
const run = (...args: string[]) => runNewsletter(deps(), args);
const env = () => ({ AI_DIGEST_ROOT: root });
const seed = () => {
  const db = openNewsletterWriter(env());
  const a = recordSignup(db, A, NOW);
  recordSignup(db, B, NOW);
  return a;
};

describe("runNewsletter", () => {
  it("counts: absent store prints store=absent, exit 0, creates nothing", async () => {
    expect(await run("counts")).toBe(0);
    expect(out).toEqual(["newsletter: counts store=absent"]);
    expect(existsSync(newsletterDbPath(env())!)).toBe(false);
  });

  it("counts: prints the numbers", async () => {
    seed();
    expect(await run("counts")).toBe(0);
    expect(out).toEqual(["newsletter: counts confirmed=0 pending=2"]);
  });

  it("remove: ok, then not_found (exit 1), invalid (exit 1); no address is echoed", async () => {
    seed();
    expect(await run("remove", A)).toBe(0);
    expect(await run("remove", A)).toBe(1);
    expect(await run("remove", "nope")).toBe(1);
    expect(out).toEqual(["newsletter: remove result=ok", "newsletter: remove result=not_found", "newsletter: remove result=invalid"]);
    const everything = [...out, ...err].join("\n");
    expect(everything).not.toContain("reader.invalid");
  });

  it("remove on an absent store is not_found and creates nothing", async () => {
    expect(await run("remove", A)).toBe(1);
    expect(out).toEqual(["newsletter: remove result=not_found"]);
    expect(existsSync(newsletterDbPath(env())!)).toBe(false);
  });

  it("prune: absent store prints store=absent; otherwise deleted and the remaining counts", async () => {
    expect(await run("prune")).toBe(0);
    expect(out).toEqual(["newsletter: prune store=absent"]);
    expect(existsSync(newsletterDbPath(env())!)).toBe(false);
    out.length = 0;
    seed();
    const later = deps({ now: () => new Date(NOW.getTime() + 8 * DAY) });
    expect(await runNewsletter(later, ["prune"])).toBe(0);
    expect(out).toEqual(["newsletter: prune deleted=2 pending=0 confirmed=0"]);
  });

  it("an unreadable store is exit 2 with store=unavailable and the fault name, never an address", async () => {
    openNewsletterWriter(env()).pragma("user_version = 9");
    closeNewsletterDbs();
    clearReadOnlyHandles();
    expect(await run("counts")).toBe(2);
    expect(err[0]).toMatch(/^newsletter: counts store=unavailable( \| [A-Za-z]+ [A-Z_]+)?$/);
  });

  it("usage errors are exit 2", async () => {
    expect(await run()).toBe(2);
    expect(await run("bogus")).toBe(2);
    expect(await run("counts", "extra")).toBe(2);
    expect(await run("remove")).toBe(2);
    expect(await run("prune", "x")).toBe(2);
    expect(err.every((l) => l.startsWith("usage: newsletter"))).toBe(true);
  });

  it("ignores process.env for the root: the root argument wins and a set AI_DIGEST_ROOT is not read", async () => {
    expect(await runNewsletter(deps({ env: { AI_DIGEST_ROOT: "/nonexistent-elsewhere" } }), ["counts"])).toBe(0);
    expect(out).toEqual(["newsletter: counts store=absent"]);
  });
});

describe("runNewsletter send", () => {
  it("takes no argument: usage, exit 2", async () => {
    expect(await run("send", "now")).toBe(2);
    expect(err).toEqual([USAGE]);
  });

  it("with no sent edition it prints the skipped word and exits 0 without a transport", async () => {
    let created = 0;
    const code = await runNewsletter(
      deps({
        createTransport: () => {
          created++;
          throw new Error("no transport expected");
        },
      }),
      ["send"],
    );
    expect(code).toBe(0);
    expect(out).toEqual(["newsletter: send skipped reason=no_edition"]);
    expect(created).toBe(0);
  });

  it("USAGE names send and differs from the text the previous image printed", () => {
    expect(USAGE).toBe("usage: newsletter counts | remove <address> | prune | send | check");
    expect(new RegExp(NEWSLETTER_CHECK_PREDATES_ERE).test(USAGE)).toBe(false);
    expect(new RegExp(NEWSLETTER_CHECK_PREDATES_ERE).test("usage: newsletter counts | remove <address> | prune | send")).toBe(true);
    expect(new RegExp(NEWSLETTER_CHECK_PREDATES_ERE).test(NEWSLETTER_USAGE_PREDATES)).toBe(true);
    expect(USAGE).not.toBe(NEWSLETTER_USAGE_PREDATES);
  });
});

describe("runNewsletter check", () => {
  it("takes no argument: usage, exit 2", async () => {
    expect(await run("check", "now")).toBe(2);
    expect(err).toEqual([USAGE]);
  });

  it("with no store it prints the no_edition line, exits 0, and creates nothing", async () => {
    expect(await run("check")).toBe(0);
    expect(out).toEqual(["newsletter: check edition=none confirmed=0 rows=0 result=skipped reason=no_edition"]);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("a partial list: the partial line, no token or address, exit 1", async () => {
    const ed = createEditionStore(openEditionsWriter(root));
    ed.saveBuilt("2026-W48-5", "digest/2026-W48-5.md", NOW);
    ed.markSent("2026-W48-5", new Date(NOW.getTime() - 3_600_000));
    closeEditionsDbs();
    const db = openNewsletterWriter(env());
    const tokens: string[] = [];
    for (const a of [A, B]) {
      const r = recordSignup(db, a, new Date(NOW.getTime() - DAY));
      if (r.kind !== "mail") throw new Error("seed");
      confirm(db, r.confirmToken, new Date(NOW.getTime() - DAY));
      tokens.push(r.unsubscribeToken);
    }
    const sends = createDeliveryStore(openNewsletterSendsWriter(root));
    sends.begin("2026-W48-5", subscriberKey(tokens[0]!), NOW);
    sends.markSent("2026-W48-5", subscriberKey(tokens[0]!), NOW);
    closeNewsletterSendsDbs();
    expect(await run("check")).toBe(1);
    expect(out).toEqual(["newsletter: check edition=2026-W48-5 confirmed=2 rows=1 result=partial reason=left"]);
    expect(out.join("") + err.join("")).not.toMatch(/@|zzsub/);
  });
});
