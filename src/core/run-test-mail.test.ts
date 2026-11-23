import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs, setRecipientsRow } from "./db/settings";
import { createTransport, readTransportConfig } from "./mail/smtp";
import { runTestMail, type RunTestMailDeps } from "./run-test-mail";

const NOW = new Date("2026-11-18T10:00:00.000Z");
const ADDR_A = "zzrecipient-a@reader.invalid";
const ADDR_BAD = "zzreject-c@reader.invalid";
const MAIL_TO = "zzfallback@reader.invalid";
const PASS = "zzpass-Q9x2k";

let server: SMTPServer;
let port = 0;
let messages: string[][];
let root: string;
let out: string[];
let err: string[];
let env: Record<string, string | undefined>;

beforeEach(async () => {
  messages = [];
  server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onRcptTo(a, _s, cb) {
      if (a.address.startsWith("zzreject")) cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, session, cb) {
      stream.resume();
      stream.on("end", () => {
        messages.push(session.envelope.rcptTo.map((r) => r.address));
        cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  port = typeof addr === "object" && addr ? addr.port : 0;
  root = mkdtempSync(join(tmpdir(), "run-test-mail-"));
  out = [];
  err = [];
  env = { MAIL_TO, SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port), SMTP_USER: "zzuser-7731", SMTP_PASS: PASS, MAIL_FROM: "zzfrom@sender.invalid" };
});
afterEach(async () => {
  closeSettingsDbs();
  await new Promise<void>((ok) => server.close(() => ok()));
  rmSync(root, { recursive: true, force: true });
});

function deps(over: Partial<RunTestMailDeps> = {}): RunTestMailDeps {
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
const all = () => [...out, ...err].join("\n");

describe("runTestMail", () => {
  it("sends to the stored list: one line with counts only, exit 0", async () => {
    setRecipientsRow({ AI_DIGEST_ROOT: root }, `${ADDR_A}, zzrecipient-b@reader.invalid`, NOW);
    expect(await runTestMail(deps(), [])).toBe(0);
    expect(out).toEqual(["test-mail: sent recipients=2 source=data"]);
    expect(messages).toHaveLength(1);
    for (const secret of [ADDR_A, "reader.invalid", PASS, "zzuser-7731", "127.0.0.1"]) expect(all()).not.toContain(secret);
  });

  it("falls back to MAIL_TO with source=env", async () => {
    expect(await runTestMail(deps(), [])).toBe(0);
    expect(out).toEqual(["test-mail: sent recipients=1 source=env"]);
    expect(messages[0]).toEqual([MAIL_TO]);
  });

  it("a partial rejection is exit 1 and names the count, never the address", async () => {
    setRecipientsRow({ AI_DIGEST_ROOT: root }, `${ADDR_A}, ${ADDR_BAD}`, NOW);
    expect(await runTestMail(deps(), [])).toBe(1);
    expect(out).toEqual(["test-mail: partial recipients=2 source=data rejected=1"]);
    expect(all()).not.toContain("reader.invalid");
  });

  it("no list and no MAIL_TO is refused no_list, exit 1", async () => {
    expect(await runTestMail(deps({ env: { ...env, MAIL_TO: undefined } }), [])).toBe(1);
    expect(out).toEqual(["test-mail: refused recipients=0 source=none reason=no_list"]);
  });

  it("missing SMTP configuration is refused smtp_config, exit 1, without values", async () => {
    const bad = { ...env, SMTP_HOST: undefined };
    expect(await runTestMail(deps({ env: bad, transport: undefined }), [])).toBe(1);
    expect(out).toEqual(["test-mail: refused recipients=1 source=env reason=smtp_config missing=SMTP_HOST"]);
  });

  it("the CLI is free of the daily cap: the sixth run is still sent", async () => {
    for (let i = 0; i < 6; i++) expect(await runTestMail(deps(), [])).toBe(0);
    expect(out.at(-1)).toBe("test-mail: sent recipients=1 source=env");
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("a broken store falls back to MAIL_TO like send: sent, store word and the store's own fault last, never a path or message", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    expect(await runTestMail(deps(), [])).toBe(0);
    expect(out).toEqual(["test-mail: sent recipients=1 source=env store=unreadable | SqliteError SQLITE_NOTADB"]);
    expect(all()).not.toContain(root);
  });

  it("an uncertain send ends with the error name and code, not its message or address", async () => {
    const boom = {
      verify: async () => true,
      sendMail: async () => {
        throw Object.assign(new Error(`lost ${ADDR_A} at /srv/x`), { code: "ETIMEDOUT" });
      },
    };
    expect(await runTestMail(deps({ transport: boom }), [])).toBe(1);
    expect(out).toEqual(["test-mail: uncertain recipients=1 source=env | Error ETIMEDOUT"]);
    expect(all()).not.toContain("reader.invalid");
    expect(all()).not.toContain("/srv/x");
  });

  it("an argument is usage, exit 2, nothing sent", async () => {
    expect(await runTestMail(deps(), ["x"])).toBe(2);
    expect(err).toEqual(["usage: test-mail"]);
    expect(messages).toHaveLength(0);
  });
});
