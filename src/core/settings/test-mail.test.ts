import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeDbError } from "../portal/log";
import { closeSettingsDbs, setRecipientsRow } from "../db/settings";
import { createTransport, readTransportConfig, type MailTransport } from "../mail/smtp";
import { sendTestMail, TEST_MAILS_PER_DAY, type TestMailDeps } from "./test-mail";

const NOW = new Date("2026-11-18T10:00:00.000Z");
const ADDR_A = "zzrecipient-a@reader.invalid";
const ADDR_B = "zzrecipient-b@reader.invalid";
const ADDR_BAD = "zzreject-c@reader.invalid";
const ADDR_BAD2 = "zzreject-d@reader.invalid";
const MAIL_TO = "zzfallback@reader.invalid";

interface Received {
  to: string[];
  raw: string;
}
interface Fake {
  server: SMTPServer;
  port: number;
  messages: Received[];
  mode: { dataHang: boolean };
  close: () => Promise<void>;
}
const fakes: Fake[] = [];
async function fakeServer(): Promise<Fake> {
  const messages: Received[] = [];
  const mode = { dataHang: false };
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onRcptTo(a, _s, cb) {
      if (a.address.startsWith("zzreject")) cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        messages.push({ to: session.envelope.rcptTo.map((r) => r.address), raw: Buffer.concat(chunks).toString("utf8") });
        if (!mode.dataHang) cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  const fake: Fake = {
    server,
    port: typeof addr === "object" && addr ? addr.port : 0,
    messages,
    mode,
    close: () => new Promise((ok) => server.close(() => ok())),
  };
  fakes.push(fake);
  return fake;
}

/** The text part is quoted-printable: undo the soft breaks and the =XX bytes. */
function decodeQp(raw: string): string {
  const bytes = Buffer.from(raw.replace(/=\r?\n/g, ""), "latin1").toString("latin1");
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === "=" && /^[0-9A-F]{2}$/i.test(bytes.slice(i + 1, i + 3))) {
      out.push(parseInt(bytes.slice(i + 1, i + 3), 16));
      i += 2;
    } else out.push(bytes.charCodeAt(i));
  }
  return Buffer.from(out).toString("utf8");
}

let root: string;
let fake: Fake;
let env: Record<string, string | undefined>;

function deps(over: Partial<TestMailDeps> = {}, socketTimeout?: number): TestMailDeps {
  const cfg = readTransportConfig(env);
  return {
    now: () => NOW,
    ...(cfg.ok
      ? { transport: createTransport(cfg.config, { tls: { rejectUnauthorized: false }, ...(socketTimeout ? { socketTimeout } : {}) }) }
      : {}),
    ...over,
  };
}
const portal = { fallback: "none", source: "portal" } as const;
const cli = { fallback: "env", source: "cli" } as const;
const store = (list: string) => setRecipientsRow(env, list, NOW);

beforeEach(async () => {
  fake = await fakeServer();
  root = mkdtempSync(join(tmpdir(), "test-mail-"));
  env = {
    AI_DIGEST_ROOT: root,
    MAIL_TO,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(fake.port),
    SMTP_USER: "zzuser",
    SMTP_PASS: "zzpass",
    MAIL_FROM: "zzfrom@sender.invalid",
  };
});
afterEach(async () => {
  closeSettingsDbs();
  await Promise.all(fakes.splice(0).map((f) => f.close()));
  rmSync(root, { recursive: true, force: true });
});

describe("sendTestMail", () => {
  it("cap constant is 5 per day", () => {
    expect(TEST_MAILS_PER_DAY).toBe(5);
  });

  it("sends one message to the whole stored list", async () => {
    store(`${ADDR_A}, ${ADDR_B}`);
    const r = await sendTestMail(env, portal, deps());
    expect(r).toEqual({ result: "sent", count: 2, source: "data" });
    expect(fake.messages).toHaveLength(1);
    expect([...fake.messages[0]!.to].sort()).toEqual([ADDR_A, ADDR_B]);
    expect(decodeQp(fake.messages[0]!.raw)).toContain("wysłany z portalu");
  });

  it("one address refused at RCPT is partial with the refused address returned", async () => {
    store(`${ADDR_A}, ${ADDR_BAD}`);
    const r = await sendTestMail(env, portal, deps());
    expect(r).toEqual({ result: "partial", count: 2, source: "data", accepted: 1, rejected: [ADDR_BAD] });
    expect(fake.messages[0]!.to).toEqual([ADDR_A]);
  });

  it("every address refused is failed", async () => {
    store(`${ADDR_BAD}, ${ADDR_BAD2}`);
    const r = await sendTestMail(env, portal, deps());
    expect(r).toMatchObject({ result: "failed", count: 2, source: "data" });
  });

  it("a lost reply after DATA is uncertain", async () => {
    store(ADDR_A);
    fake.mode.dataHang = true;
    const r = await sendTestMail(env, portal, deps({}, 400));
    expect(r).toMatchObject({ result: "uncertain", count: 1 });
  });

  it("portal with no stored list refuses no_list even when MAIL_TO is set, and sends nothing", async () => {
    const r = await sendTestMail(env, portal, deps());
    expect(r).toEqual({ result: "refused", reason: "no_list", count: 0, source: "none" });
    expect(fake.messages).toHaveLength(0);
  });

  it("cli with no stored list falls back to MAIL_TO", async () => {
    const r = await sendTestMail(env, cli, deps());
    expect(r).toEqual({ result: "sent", count: 1, source: "env" });
    expect(fake.messages[0]!.to).toEqual([MAIL_TO]);
    expect(decodeQp(fake.messages[0]!.raw)).toContain("wysłany z wiersza poleceń");
  });

  it("cli with neither a list nor MAIL_TO refuses no_list", async () => {
    const r = await sendTestMail({ ...env, MAIL_TO: undefined }, cli, deps());
    expect(r).toMatchObject({ result: "refused", reason: "no_list" });
  });

  it("a missing SMTP variable refuses smtp_config", async () => {
    store(ADDR_A);
    const r = await sendTestMail({ ...env, SMTP_HOST: undefined }, portal, deps({ transport: undefined }));
    expect(r).toMatchObject({ result: "refused", reason: "smtp_config", count: 1 });
  });

  it("a newer settings file refuses store for the portal; the CLI falls back to MAIL_TO", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const db = new Database(join(root, "data", "settings.db"));
    db.pragma("user_version = 99");
    db.close();
    expect(await sendTestMail(env, portal, deps())).toMatchObject({ result: "refused", reason: "store" });
    expect(fake.messages).toHaveLength(0);
    expect(await sendTestMail(env, cli, deps())).toMatchObject({ result: "sent", store: "too_new" });
    expect(fake.messages).toHaveLength(1);
  });

  it("an unreadable settings file refuses store", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    expect(await sendTestMail(env, portal, deps())).toMatchObject({ result: "refused", reason: "store" });
  });

  it("the CLI with an unreadable store still sends to MAIL_TO and carries store and fault", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    const r = await sendTestMail(env, cli, deps());
    expect(r).toMatchObject({ result: "sent", source: "env", store: "unreadable", count: 1 });
    expect(describeDbError(r.storeFault)).toMatch(/^\w+ SQLITE_NOTADB$/);
    expect(fake.messages).toHaveLength(1);
  });

  it("a refused store carries the store's own fault (list read and cap claim)", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    const r = await sendTestMail(env, portal, deps());
    expect(r).toMatchObject({ result: "refused", reason: "store" });
    expect(describeDbError("fault" in r ? r.fault : undefined)).toMatch(/^\w+ SQLITE_NOTADB$/);
  });

  it("a non-busy fault of the cap claim is a store refusal with that fault", async () => {
    store(ADDR_A);
    const raw = new Database(join(root, "data", "settings.db"));
    raw.exec("CREATE TRIGGER zz_block BEFORE INSERT ON settings WHEN NEW.key <> 'digest_recipients' BEGIN SELECT RAISE(ABORT, 'zzpath /secret/place'); END");
    raw.close();
    closeSettingsDbs();
    const r = await sendTestMail(env, portal, deps());
    expect(r).toMatchObject({ result: "refused", reason: "store" });
    expect("fault" in r && r.fault).toBeInstanceOf(Error);
    expect(describeDbError("fault" in r ? r.fault : undefined)).not.toContain("secret");
    expect(fake.messages).toHaveLength(0);
  });

  it("smtp_config names the missing variables, names only", async () => {
    store(ADDR_A);
    const r = await sendTestMail({ ...env, SMTP_HOST: undefined, SMTP_PASS: undefined }, portal, deps({ transport: undefined }));
    expect(r).toMatchObject({ result: "refused", reason: "smtp_config", missing: ["SMTP_HOST", "SMTP_PASS"] });
  });

  it.each([
    ["ECONNECTION", "uncertain"],
    ["ETIMEDOUT", "uncertain"],
  ] as const)("a transport error %s keeps its fault on the %s result", async (code, result) => {
    store(ADDR_A);
    const boom: MailTransport = {
      verify: async () => true,
      sendMail: async () => {
        throw Object.assign(new Error(`down ${ADDR_A}`), { code });
      },
    };
    const r = await sendTestMail(env, portal, deps({ transport: boom }));
    expect(r.result).toBe(result);
    expect(describeDbError("fault" in r ? r.fault : undefined)).toBe(`Error ${code}`);
  });

  it("the CLI never claims the cap: it sends after the portal's 5 and leaves the counter row alone", async () => {
    store(ADDR_A);
    for (let i = 0; i < TEST_MAILS_PER_DAY; i++) expect((await sendTestMail(env, portal, deps())).result).toBe("sent");
    const count = () => {
      const raw = new Database(join(root, "data", "settings.db"), { readonly: true });
      const rows = raw.prepare("SELECT key, value FROM settings WHERE key <> 'digest_recipients'").all();
      raw.close();
      return rows;
    };
    const before = count();
    expect((await sendTestMail(env, cli, deps())).result).toBe("sent");
    expect((await sendTestMail(env, cli, deps())).result).toBe("sent");
    expect(count()).toEqual(before);
    expect((await sendTestMail(env, portal, deps())).result).toBe("cap");
  });

  it("the CLI with no settings.db creates none", async () => {
    expect((await sendTestMail(env, cli, deps())).result).toBe("sent");
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("the 6th call on one Warsaw day is cap, the next Warsaw day sends again", async () => {
    store(ADDR_A);
    for (let i = 0; i < TEST_MAILS_PER_DAY; i++) expect((await sendTestMail(env, portal, deps())).result).toBe("sent");
    expect(await sendTestMail(env, portal, deps())).toMatchObject({ result: "cap", count: 1 });
    expect(fake.messages).toHaveLength(5);
    const next = new Date("2026-11-18T23:00:00.000Z"); // 00:00 on 19 Nov in Warsaw
    expect((await sendTestMail(env, portal, deps({ now: () => next }))).result).toBe("sent");
  });

  it("23:59 Warsaw still counts for the old day", async () => {
    store(ADDR_A);
    const late = new Date("2026-11-18T22:59:59.000Z");
    for (let i = 0; i < TEST_MAILS_PER_DAY; i++) await sendTestMail(env, portal, deps({ now: () => late }));
    expect((await sendTestMail(env, portal, deps({ now: () => NOW }))).result).toBe("cap");
  });

  it("a refusal never consumes the cap", async () => {
    store(ADDR_A);
    for (let i = 0; i < TEST_MAILS_PER_DAY + 1; i++) {
      const r = await sendTestMail({ ...env, SMTP_HOST: undefined }, portal, deps({ transport: undefined }));
      expect(r).toMatchObject({ result: "refused", reason: "smtp_config" });
    }
    for (let i = 0; i < TEST_MAILS_PER_DAY; i++) expect((await sendTestMail(env, portal, deps())).result).toBe("sent");
    expect((await sendTestMail(env, portal, deps())).result).toBe("cap");
  });

  it("a failed send still counts against the cap", async () => {
    store(ADDR_BAD);
    for (let i = 0; i < TEST_MAILS_PER_DAY; i++) expect((await sendTestMail(env, portal, deps())).result).toBe("failed");
    expect((await sendTestMail(env, portal, deps())).result).toBe("cap");
  });

  it("two concurrent calls: one sent, one busy, and the cap counts one", async () => {
    store(ADDR_A);
    let release: () => void = () => {};
    const gate = new Promise<void>((ok) => (release = ok));
    let calls = 0;
    const held: MailTransport = {
      verify: async () => true,
      sendMail: async () => {
        calls++;
        await gate;
        return { messageId: "<x>", accepted: [ADDR_A], rejected: [] };
      },
    };
    const first = sendTestMail(env, portal, deps({ transport: held }));
    await new Promise((ok) => setTimeout(ok, 50));
    const second = await sendTestMail(env, portal, deps({ transport: held }));
    expect(second).toMatchObject({ result: "busy" });
    release();
    expect((await first).result).toBe("sent");
    expect(calls).toBe(1);
    for (let i = 0; i < TEST_MAILS_PER_DAY - 1; i++) expect((await sendTestMail(env, portal, deps())).result).toBe("sent");
    expect((await sendTestMail(env, portal, deps())).result).toBe("cap");
  });
});
