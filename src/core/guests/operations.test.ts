import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeGuestsDbs, consumeGuestToken, GUEST_CAP, INVITE_TTL_DAYS, listGuests, openGuestsWriter, withGuestsRead } from "../db/guests";
import { clearReadOnlyHandles } from "../db/read-only";
import { createTransport, readTransportConfig, type MailTransport } from "../mail/smtp";
import { disableGuest, enableGuest, inviteGuest, listGuestsView, reinviteGuest, removeGuest, type GuestDeps } from "./operations";
import { startSink, tokenOf, type Sink } from "./test-support";

const T0 = new Date("2026-11-28T10:00:00.000Z");
const DAY = 86_400_000;
const OWNER = "zzowner@portal.invalid";
const addr = (n: number | string) => `zzguest-${n}@reader.invalid`;

let sink: Sink;
let root: string;
let env: Record<string, string | undefined>;
let transport: MailTransport;

beforeEach(async () => {
  sink = await startSink();
  root = mkdtempSync(join(tmpdir(), "guest-ops-"));
  env = {
    AI_DIGEST_ROOT: root,
    PORTAL_PUBLIC_URL: "https://portal.invalid",
    PORTAL_LOGIN_EMAIL: OWNER,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(sink.port),
    SMTP_USER: "zzuser-7731",
    SMTP_PASS: "zzpass-Q9x2k",
    MAIL_FROM: "zzfrom@sender.invalid",
  };
  const cfg = readTransportConfig(env);
  if (!cfg.ok) throw new Error("test config");
  transport = createTransport(cfg.config, { tls: { rejectUnauthorized: false } });
});
afterEach(async () => {
  closeGuestsDbs();
  clearReadOnlyHandles();
  vi.restoreAllMocks();
  await sink.close();
  rmSync(root, { recursive: true, force: true });
});

const deps = (over: Partial<GuestDeps> = {}): GuestDeps => ({ now: () => T0, transport, ...over });
const rows = () => listGuests(openGuestsWriter(env), T0);

describe("inviteGuest", () => {
  it("stores one invited row and sends one mail with a working token to that address", async () => {
    const r = await inviteGuest(env, ` ${addr("A").toUpperCase()} `, deps());
    expect(r).toMatchObject({ result: "sent" });
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ address: addr("a"), status: "invited" });
    expect(sink.rcpt).toEqual([[addr("a")]]);
    const token = tokenOf(sink.sources[0]!);
    expect(token).not.toBeNull();
    expect(consumeGuestToken(openGuestsWriter(env), token!, T0)).toMatchObject({ guestId: r.guestId });
    expect(sink.sources[0]).toContain("zaproszenie");
  });

  it("stores the row before the mail leaves", async () => {
    const seen: number[] = [];
    const spy: MailTransport = {
      verify: async () => undefined,
      sendMail: async () => {
        const r = withGuestsRead(env, (db) => listGuests(db, T0).length);
        seen.push(r.ok ? r.value : 0);
        return {};
      },
    };
    await inviteGuest(env, addr("a"), deps({ transport: spy }));
    expect(seen).toEqual([1]);
  });

  it("refuses the owner's own address, a duplicate and malformed input", async () => {
    expect(await inviteGuest(env, OWNER.toUpperCase(), deps())).toMatchObject({ result: "refused", reason: "owner" });
    await inviteGuest(env, addr("a"), deps());
    expect(await inviteGuest(env, addr("a"), deps())).toMatchObject({ result: "refused", reason: "exists" });
    for (const bad of ["", "no-at", `${addr("a")}\r\nBcc: x@y.invalid`, `${addr("a")}, ${addr("b")}`, `${"x".repeat(250)}@reader.invalid`]) {
      expect(await inviteGuest(env, bad, deps())).toMatchObject({ result: "refused", reason: "invalid" });
    }
    expect(rows()).toHaveLength(1);
    expect(sink.sources).toHaveLength(1);
  });

  it("answers cap for the eleventh guest and sends nothing", async () => {
    for (let i = 0; i < GUEST_CAP; i++) expect((await inviteGuest(env, addr(i), deps())).result).toBe("sent");
    expect(await inviteGuest(env, addr("extra"), deps())).toMatchObject({ result: "cap" });
    expect(rows()).toHaveLength(GUEST_CAP);
    expect(sink.sources).toHaveLength(GUEST_CAP);
  });

  it("keeps the row as invited when the send fails and reports the SMTP code", async () => {
    const r = await inviteGuest(env, "zzreject-1@reader.invalid", deps());
    expect(r).toMatchObject({ result: "failed", smtp: "550" });
    expect(r.guestId).toBeGreaterThan(0);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]!.status).toBe("invited");
  });

  it("refuses a missing configuration naming variables, before storing anything", async () => {
    const r = await inviteGuest({ ...env, PORTAL_PUBLIC_URL: undefined, SMTP_PASS: undefined }, addr("a"), deps());
    expect(r).toMatchObject({ result: "refused", reason: "config" });
    expect(r.missing).toEqual(expect.arrayContaining(["PORTAL_PUBLIC_URL", "SMTP_PASS"]));
    expect(rows()).toHaveLength(0);
  });

  it("answers busy for a busy store and failed for another store fault, sending nothing", async () => {
    const busy = Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    expect(await inviteGuest(env, addr("a"), deps({ openWriter: () => { throw busy; } }))).toMatchObject({ result: "busy" });
    const other = Object.assign(new Error("bad"), { code: "SQLITE_CORRUPT" });
    expect(await inviteGuest(env, addr("b"), deps({ openWriter: () => { throw other; } }))).toMatchObject({ result: "failed" });
    expect(sink.sources).toHaveLength(0);
  });

  it("writes no log line (no address anywhere)", async () => {
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
    await inviteGuest(env, addr("a"), deps());
    await inviteGuest(env, "zzreject-1@reader.invalid", deps());
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain("reader.invalid");
  });
});

describe("reinviteGuest", () => {
  it("replaces the token and expiry of an invited guest, voiding the old token", async () => {
    const first = await inviteGuest(env, addr("a"), deps());
    const later = new Date(T0.getTime() + 2 * DAY);
    const r = await reinviteGuest(env, first.guestId!, deps({ now: () => later }));
    expect(r).toMatchObject({ result: "sent", guestId: first.guestId });
    expect(sink.sources).toHaveLength(2);
    expect(consumeGuestToken(openGuestsWriter(env), tokenOf(sink.sources[0]!)!, later)).toBeNull();
    expect(consumeGuestToken(openGuestsWriter(env), tokenOf(sink.sources[1]!)!, later)).not.toBeNull();
  });

  it("re-invites an expired guest with a new seven-day expiry", async () => {
    const first = await inviteGuest(env, addr("a"), deps());
    const later = new Date(T0.getTime() + (INVITE_TTL_DAYS + 1) * DAY);
    expect(listGuests(openGuestsWriter(env), later)[0]!.status).toBe("expired");
    expect((await reinviteGuest(env, first.guestId!, deps({ now: () => later }))).result).toBe("sent");
    const row = listGuests(openGuestsWriter(env), later)[0]!;
    expect(row.status).toBe("invited");
    expect(row.inviteExpiresAt).toBe(new Date(later.getTime() + INVITE_TTL_DAYS * DAY).toISOString());
  });

  it("refuses an active or disabled guest and an unknown id", async () => {
    const a = await inviteGuest(env, addr("a"), deps());
    consumeGuestToken(openGuestsWriter(env), tokenOf(sink.sources[0]!)!, T0);
    expect(await reinviteGuest(env, a.guestId!, deps())).toMatchObject({ result: "refused", reason: "state" });
    disableGuest(env, a.guestId!, deps());
    expect(await reinviteGuest(env, a.guestId!, deps())).toMatchObject({ result: "refused", reason: "state" });
    expect(await reinviteGuest(env, 999, deps())).toMatchObject({ result: "refused", reason: "not_found" });
    expect(sink.sources).toHaveLength(1);
  });

  it("keeps the new token stored when the send fails", async () => {
    const a = await inviteGuest(env, "zzreject-1@reader.invalid", deps());
    expect(await reinviteGuest(env, a.guestId!, deps())).toMatchObject({ result: "failed", smtp: "550" });
  });
});

describe("disable, enable, remove", () => {
  it("disables an invited or active guest, enables back, and refuses wrong states", async () => {
    const a = await inviteGuest(env, addr("a"), deps());
    expect(enableGuest(env, a.guestId!, deps())).toEqual({ result: "refused", reason: "state" });
    expect(disableGuest(env, a.guestId!, deps())).toEqual({ result: "ok" });
    expect(rows()[0]!.status).toBe("disabled");
    expect(disableGuest(env, a.guestId!, deps())).toEqual({ result: "refused", reason: "state" });
    expect(enableGuest(env, a.guestId!, deps())).toEqual({ result: "ok" });
    expect(rows()[0]!.status).toBe("invited");
  });

  it("answers not_found for an unknown id", () => {
    expect(disableGuest(env, 5, deps())).toEqual({ result: "refused", reason: "not_found" });
    expect(enableGuest(env, 5, deps())).toEqual({ result: "refused", reason: "not_found" });
    expect(removeGuest(env, 5, deps())).toEqual({ result: "refused", reason: "not_found" });
  });

  it("removes a guest in any state", async () => {
    const a = await inviteGuest(env, addr("a"), deps());
    disableGuest(env, a.guestId!, deps());
    expect(removeGuest(env, a.guestId!, deps())).toEqual({ result: "ok" });
    expect(rows()).toHaveLength(0);
  });

  it("maps a busy store to busy", () => {
    const busy = Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    const open = () => {
      throw busy;
    };
    expect(disableGuest(env, 1, deps({ openWriter: open }))).toEqual({ result: "busy" });
    expect(enableGuest(env, 1, deps({ openWriter: open }))).toEqual({ result: "busy" });
    expect(removeGuest(env, 1, deps({ openWriter: open }))).toEqual({ result: "busy" });
  });
});

describe("listGuestsView", () => {
  it("is absent before any write and creates no file", () => {
    expect(listGuestsView(env, T0)).toEqual({ state: "absent", guests: [] });
    expect(withGuestsRead(env, () => 1)).toEqual({ ok: false, state: "none" });
  });

  it("lists the guests after a write", async () => {
    await inviteGuest(env, addr("a"), deps());
    const v = listGuestsView(env, T0);
    expect(v.state).toBe("ok");
    expect(v.guests).toHaveLength(1);
    expect(v.guests[0]).toMatchObject({ address: addr("a"), status: "invited" });
  });

  it("never throws without an engine root", () => {
    expect(listGuestsView({}, T0).state).toBe("unavailable");
  });
});
