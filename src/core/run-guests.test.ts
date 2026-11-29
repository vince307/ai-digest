import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeGuestsDbs, consumeGuestToken, openGuestsWriter } from "./db/guests";
import { clearReadOnlyHandles } from "./db/read-only";
import { startSink, tokenOf, type Sink } from "./guests/test-support";
import { createTransport, readTransportConfig } from "./mail/smtp";
import { runGuests, type RunGuestsDeps } from "./run-guests";

const NOW = new Date("2026-11-28T10:00:00.000Z");
const A = "zzguest-a@reader.invalid";
const PASS = "zzpass-Q9x2k";

let sink: Sink;
let root: string;
let out: string[];
let err: string[];
let env: Record<string, string | undefined>;

beforeEach(async () => {
  sink = await startSink();
  root = mkdtempSync(join(tmpdir(), "run-guests-"));
  out = [];
  err = [];
  env = { PORTAL_PUBLIC_URL: "https://portal.invalid", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(sink.port), SMTP_USER: "zzuser-7731", SMTP_PASS: PASS, MAIL_FROM: "zzfrom@sender.invalid" };
});
afterEach(async () => {
  closeGuestsDbs();
  clearReadOnlyHandles();
  await sink.close();
  rmSync(root, { recursive: true, force: true });
});

function deps(over: Partial<RunGuestsDeps> = {}): RunGuestsDeps {
  const cfg = readTransportConfig(env);
  return {
    root,
    env,
    now: () => NOW,
    ...(cfg.ok ? { transport: createTransport(cfg.config, { tls: { rejectUnauthorized: false } }) } : {}),
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
}
const run = (...args: string[]) => runGuests(deps(), args);
const all = () => [...out, ...err];

describe("runGuests", () => {
  it("invite: stores, mails with a working token, prints the id and fixed words, exit 0", async () => {
    expect(await run("invite", A)).toBe(0);
    expect(out).toEqual(["guests: invite result=sent id=1"]);
    expect(sink.rcpt).toEqual([[A]]);
    const token = tokenOf(sink.sources[0]!);
    expect(consumeGuestToken(openGuestsWriter({ AI_DIGEST_ROOT: root }), token!, NOW)).toMatchObject({ guestId: 1 });
  });

  it("invite: refusals exit 1 with a reason, cap and failed send too", async () => {
    await run("invite", A);
    out.length = 0;
    expect(await run("invite", A)).toBe(1);
    expect(out).toEqual(["guests: invite result=refused reason=exists"]);
    out.length = 0;
    expect(await run("invite", "zzreject-1@reader.invalid")).toBe(1);
    expect(out).toEqual(["guests: invite result=failed id=2 smtp=550"]);
    out.length = 0;
    expect(await run("invite", "not an address")).toBe(1);
    expect(out).toEqual(["guests: invite result=refused reason=invalid"]);
  });

  it("invite: the cap line exits 1", async () => {
    for (let i = 0; i < 10; i++) await run("invite", `zzguest-${i}@reader.invalid`);
    out.length = 0;
    expect(await run("invite", "zzguest-x@reader.invalid")).toBe(1);
    expect(out).toEqual(["guests: invite result=cap"]);
  });

  it("invite and reinvite need PORTAL_PUBLIC_URL: exit 2 naming it, never a value, nothing stored", async () => {
    env.PORTAL_PUBLIC_URL = undefined;
    expect(await runGuests(deps(), ["invite", A])).toBe(2);
    expect(await runGuests(deps(), ["reinvite", "1"])).toBe(2);
    expect(err.join("\n")).toContain("PORTAL_PUBLIC_URL");
    expect(all().join("\n")).not.toContain(PASS);
    expect(sink.sources).toHaveLength(0);
    env.PORTAL_PUBLIC_URL = "https://portal.invalid";
    env.SMTP_PASS = undefined;
    err.length = 0;
    expect(await runGuests(deps(), ["invite", A])).toBe(2);
    expect(err.join("\n")).toContain("SMTP_PASS");
  });

  it("reinvite, disable, enable, remove print the id and fixed words, with their exits", async () => {
    await run("invite", A);
    out.length = 0;
    expect(await run("reinvite", "1")).toBe(0);
    expect(await run("disable", "1")).toBe(0);
    expect(await run("disable", "1")).toBe(1);
    expect(await run("reinvite", "1")).toBe(1);
    expect(await run("enable", "1")).toBe(0);
    expect(await run("remove", "1")).toBe(0);
    expect(await run("remove", "1")).toBe(1);
    expect(out).toEqual([
      "guests: reinvite result=sent id=1",
      "guests: disable result=ok id=1",
      "guests: disable result=refused reason=state id=1",
      "guests: reinvite result=refused reason=state id=1",
      "guests: enable result=ok id=1",
      "guests: remove result=ok id=1",
      "guests: remove result=refused reason=not_found id=1",
    ]);
  });

  it("disable, enable, remove and list need no mail variable", async () => {
    await run("invite", A);
    env = {};
    out.length = 0;
    expect(await runGuests(deps(), ["disable", "1"])).toBe(0);
    expect(await runGuests(deps(), ["list"])).toBe(0);
    expect(await runGuests(deps(), ["remove", "1"])).toBe(0);
  });

  it("list: one line per guest with status and dates, the address only here", async () => {
    await run("invite", A);
    out.length = 0;
    expect(await run("list")).toBe(0);
    expect(out).toEqual([`guest id=1 status=invited activated=- last_login=- address=${A}`]);
  });

  it("list on an absent store prints a fixed line and exits 0", async () => {
    expect(await run("list")).toBe(0);
    expect(out).toEqual(["guests: none"]);
  });

  it("no line other than list contains an address", async () => {
    await run("invite", A);
    await run("invite", "zzreject-1@reader.invalid");
    await run("invite", A);
    await run("reinvite", "1");
    await run("disable", "1");
    await run("enable", "1");
    await run("remove", "2");
    const lines = all();
    expect(lines.length).toBeGreaterThan(0);
    for (const l of lines) expect(l).not.toContain("@");
  });

  it("usage errors exit 2: no subcommand, unknown, missing or bad argument, extra argument", async () => {
    for (const args of [[], ["bogus"], ["invite"], ["reinvite", "x"], ["disable"], ["remove", "1", "2"], ["list", "x"], ["invite", A, "b"]]) {
      err.length = 0;
      expect(await runGuests(deps(), args)).toBe(2);
      expect(err[0]).toMatch(/^usage: guests /);
    }
  });
});
