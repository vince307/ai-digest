import { createServer } from "node:net";
import { SMTPServer } from "smtp-server";
import { afterEach, describe, expect, it } from "vitest";
import { createTransport, type MailConfig } from "./mail/smtp";
import { runCheckMail, type RunCheckMailDeps } from "./run-check-mail";

// The daily wrapper (deploy/systemd/ai-digest-run.sh) reads the exit code of `check-mail`; the lines are for the journal.
const USER = "zzuser-7731";
const PASS = "zzpass-Q9x2k";
const FROM = "zzfrom-5521@sender.invalid";
const TO = "zzto-8842@reader.invalid";

interface Fake {
  server: SMTPServer;
  port: number;
  commands: string[];
  authOk: boolean;
}
const servers: Fake[] = [];

async function fakeServer(authOk = true): Promise<Fake> {
  const fake = { commands: [], authOk } as unknown as Fake;
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onMailFrom(_a, _s, cb) {
      fake.commands.push("MAIL");
      cb();
    },
    onData(stream, _s, cb) {
      fake.commands.push("DATA");
      stream.resume();
      stream.on("end", () => cb());
    },
    onAuth(a, _s, cb) {
      if (!fake.authOk) cb(new Error(`535 bad login for ${a.username} with ${a.password}`));
      else cb(null, { user: a.username });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  fake.server = server;
  fake.port = typeof addr === "object" && addr ? addr.port : 0;
  servers.push(fake);
  return fake;
}

afterEach(async () => {
  while (servers.length) {
    const s = servers.pop()!;
    await new Promise<void>((ok) => s.server.close(() => ok()));
  }
});

const envFor = (port: number, extra: Record<string, string> = {}): Record<string, string> => ({
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(port),
  SMTP_USER: USER,
  SMTP_PASS: PASS,
  MAIL_FROM: FROM,
  MAIL_TO: TO,
  ...extra,
});

async function check(env: Record<string, string | undefined>, args: string[] = [], over: Partial<RunCheckMailDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCheckMail(
    {
      env,
      transport: (c: MailConfig) => createTransport(c, { tls: { rejectUnauthorized: false }, socketTimeout: 5000 }),
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ...over,
    },
    args,
  );
  return { code, out, err, text: [...out, ...err].join("\n") };
}

describe("check-mail", () => {
  it("a reachable server with valid AUTH exits 0 and sends nothing", async () => {
    const fake = await fakeServer();
    const r = await check(envFor(fake.port));
    expect(r.code).toBe(0);
    expect(r.out).toEqual(["check-mail: ok host=***"]);
    expect(fake.commands).toEqual([]);
    for (const v of [USER, PASS, FROM, TO, "127.0.0.1"]) expect(r.text).not.toContain(v);
  });

  it("a refused AUTH exits 1 with the cause and no secret value", async () => {
    const fake = await fakeServer(false);
    const r = await check(envFor(fake.port));
    expect(r.code).toBe(1);
    expect(r.err).toHaveLength(1);
    expect(r.err[0]).toMatch(/^check-mail: failed \| /);
    for (const v of [USER, PASS, FROM, TO]) expect(r.text).not.toContain(v);
    expect(r.out).toEqual([]);
  });

  it("an unreachable port exits 1", async () => {
    const s = createServer();
    await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
    const a = s.address();
    const port = typeof a === "object" && a ? a.port : 0;
    await new Promise<void>((ok) => s.close(() => ok()));
    const r = await check(envFor(port));
    expect(r.code).toBe(1);
    expect(r.err[0]).toMatch(/^check-mail: failed \| /);
  });

  it("a missing variable exits 2 naming it, never a value", async () => {
    const env = envFor(1, { SMTP_HOST: "" });
    const r = await check(env);
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["check-mail: mail configuration missing or invalid: SMTP_HOST"]);
    expect(r.text).not.toContain(PASS);
  });

  it("any argument is usage, exit 2, and no connection is made", async () => {
    const fake = await fakeServer();
    const r = await check(envFor(fake.port), ["--now"]);
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["usage: check-mail"]);
  });

  it("closes the transport after verifying", async () => {
    let closed = false;
    const r = await check(envFor(1), [], {
      transport: () => ({ verify: async () => true, sendMail: async () => ({}), close: () => void (closed = true) }),
    });
    expect(r.code).toBe(0);
    expect(closed).toBe(true);
  });

  it("never calls sendMail", async () => {
    let sent = 0;
    const r = await check(envFor(1), [], {
      transport: () => ({ verify: async () => true, sendMail: async () => void (sent += 1) }),
    });
    expect(r.code).toBe(0);
    expect(sent).toBe(0);
  });
});
