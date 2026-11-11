import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTransport, type MailConfig } from "./mail/smtp";
import { runNotifyFailure, type RunNotifyFailureDeps } from "./run-notify-failure";

const REPO = resolve(__dirname, "../..");
const USER = "zzuser-7731";
const PASS = "zzpass-Q9x2k";
const FROM = "zzfrom-5521@sender.invalid";
const TO = "zzto-8842@reader.invalid";
const YT = "zzyt-AIza55k31";
const OAUTH = "zzoauth-sk-ant-oat-77x";
const ANTH = "zzanth-sk-ant-api-12q";

interface Fake {
  server: SMTPServer;
  port: number;
  raws: string[];
  rcptReject: boolean;
}
const servers: Fake[] = [];
let dir: string;

async function fakeServer(): Promise<Fake> {
  const raws: string[] = [];
  const fake = { raws, rcptReject: false } as Fake;
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onRcptTo(_a, _s, cb) {
      if (fake.rcptReject) cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, _s, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        raws.push(Buffer.concat(chunks).toString("utf8"));
        cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  fake.server = server;
  fake.port = typeof addr === "object" && addr ? addr.port : 0;
  servers.push(fake);
  return fake;
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-notify-"));
});
afterEach(async () => {
  while (servers.length) {
    const s = servers.pop()!;
    await new Promise<void>((ok) => s.server.close(() => ok()));
  }
  rmSync(dir, { recursive: true, force: true });
});

function decodeQp(s: string): string {
  const bytes: number[] = [];
  const t = s.replace(/=\r?\n/g, "");
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "=" && /^[0-9A-Fa-f]{2}$/.test(t.slice(i + 1, i + 3))) {
      bytes.push(parseInt(t.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...Buffer.from(t[i]!, "utf8"));
  }
  return Buffer.from(bytes).toString("utf8");
}
function decodeWord(h: string): string {
  return h.replace(/(?:=\?UTF-8\?[BQ]\?[^?]*\?=\s*)+/gi, (run) =>
    Buffer.concat(
      [...run.matchAll(/=\?UTF-8\?([BQ])\?([^?]*)\?=/gi)].map((m) =>
        m[1]!.toUpperCase() === "B"
          ? Buffer.from(m[2]!, "base64")
          : Buffer.from(decodeQp(m[2]!.replace(/_/g, " ")), "utf8"),
      ),
    ).toString("utf8"),
  );
}
function splitPart(raw: string) {
  const i = raw.indexOf("\r\n\r\n");
  return { headers: raw.slice(0, i).replace(/\r\n[ \t]+/g, " "), body: raw.slice(i + 4) };
}
function decodeBody(headers: string, body: string): string {
  const enc = /content-transfer-encoding:\s*(\S+)/i.exec(headers)?.[1]?.toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") return decodeQp(body);
  return body;
}
function parse(raw: string) {
  const top = splitPart(raw);
  const subject = decodeWord(/^subject:\s*(.*)$/im.exec(top.headers)?.[1] ?? "");
  const boundary = /boundary="?([^";\s]+)"?/i.exec(top.headers)?.[1];
  const parts = boundary
    ? top.body
        .split(`--${boundary}`)
        .slice(1, -1)
        .map((p) => splitPart(p.replace(/^\r\n/, "")))
    : [top];
  const find = (type: string) => {
    const p = parts.find((x) => new RegExp(`content-type:\\s*${type}`, "i").test(x.headers));
    return p ? decodeBody(p.headers, p.body).replace(/\r\n/g, "\n") : "";
  };
  return { subject, text: find("text/plain"), html: find("text/html"), all: decodeBody(top.headers, top.body) };
}

function envFor(port: number, extra: Record<string, string> = {}): Record<string, string> {
  return {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(port),
    SMTP_USER: USER,
    SMTP_PASS: PASS,
    MAIL_FROM: FROM,
    MAIL_TO: TO,
    YOUTUBE_API_KEY: YT,
    CLAUDE_CODE_OAUTH_TOKEN: OAUTH,
    ...extra,
  };
}

async function notify(
  env: Record<string, string | undefined>,
  args: string[],
  stdin: string,
  over: Partial<RunNotifyFailureDeps> = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runNotifyFailure(
    {
      env,
      transport: (c: MailConfig) => createTransport(c, { tls: { rejectUnauthorized: false }, socketTimeout: 5000 }),
      readStdin: async () => stdin,
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ...over,
    },
    args,
  );
  return { code, out, err, text: [...out, ...err].join("\n") };
}

const DAILY = ["--unit", "ai-digest-daily.service", "--status", "1"];

describe("notify-failure", () => {
  it("mails the journal: Polish subject, first line, escaped HTML <pre>", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, "line one\n<b>boom</b> & more");
    expect(r.code).toBe(0);
    expect(r.out).toContain("notify-failure: sent unit=ai-digest-daily.service");
    expect(fake.raws).toHaveLength(1);
    const m = parse(fake.raws[0]!);
    expect(m.subject).toBe("AI Digest — błąd: ai-digest-daily.service (exit 1)");
    expect(m.text.startsWith("Codzienny run (fetch → transcripts → summarise) zakończył się błędem.")).toBe(true);
    expect(m.text).toContain("line one\n<b>boom</b> & more");
    expect(m.html).toContain("<pre");
    expect(m.html).toContain("&lt;b&gt;boom&lt;/b&gt; &amp; more");
    expect(m.html).not.toContain("<b>boom</b>");
  });

  it("the check unit gets the alarm subject", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), ["--unit", "ai-digest-check.service", "--status", "1"], "check: not built");
    expect(r.code).toBe(0);
    expect(parse(fake.raws[0]!).subject).toBe("AI Digest — alarm: digest tygodnia nie wyszedł");
  });

  it("no secret value reaches the message or any output line", async () => {
    const fake = await fakeServer();
    const body = [`pass ${PASS}`, `user ${USER}`, `yt ${YT}`, `oauth ${OAUTH}`, `anth ${ANTH}`].join("\n");
    const r = await notify(envFor(fake.port, { ANTHROPIC_API_KEY: ANTH }), DAILY, body);
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    const seen = [m.subject, m.text, m.html, m.all, r.text].join("\n");
    for (const v of [PASS, USER, YT, OAUTH, ANTH]) expect(seen).not.toContain(v);
    expect(m.text).toContain("***");
  });

  it("a mail value inside a longer secret never leaves a fragment of that secret (one pass, longest first)", async () => {
    const fake = await fakeServer();
    const token = `zzhead-${USER}-zztail-91x`;
    const r = await notify(envFor(fake.port, { CLAUDE_CODE_OAUTH_TOKEN: token }), DAILY, `oauth ${token}`);
    expect(r.code).toBe(0);
    const m = parse(fake.raws[0]!);
    const seen = [m.subject, m.text, m.html, m.all, r.text].join("\n");
    for (const v of ["zzhead-", "-zztail-91x", USER]) expect(seen).not.toContain(v);
  });

  it("a very long journal line is cut, so one line cannot blow the mail size", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, `short\n${"x".repeat(50_000)}`);
    expect(r.code).toBe(0);
    const t = parse(fake.raws[0]!).text;
    expect(t).toContain("short\n");
    expect(t).not.toContain("x".repeat(2_001));
    expect(t).toContain("x".repeat(2_000));
    expect(t).toMatch(/obcięto 48000 znaków/);
  });

  it("empty stdin still sends, saying the journal is empty", async () => {
    const fake = await fakeServer();
    const r = await notify(envFor(fake.port), DAILY, "");
    expect(r.code).toBe(0);
    expect(parse(fake.raws[0]!).text).toContain("(brak wpisów w dzienniku)");
  });

  it("a body over 500 lines keeps the last 500 and says how many were cut", async () => {
    const fake = await fakeServer();
    const lines = Array.from({ length: 520 }, (_, i) => `entry-${i + 1}`);
    const r = await notify(envFor(fake.port), DAILY, lines.join("\n"));
    expect(r.code).toBe(0);
    const t = parse(fake.raws[0]!).text;
    expect(t).not.toContain("entry-20\n");
    expect(t).toContain("entry-21\n");
    expect(t).toContain("entry-520");
    expect(t).toMatch(/pominięto 20 /);
  });

  it("a bad unit or a missing flag exits 2 and sends nothing", async () => {
    const fake = await fakeServer();
    for (const args of [
      ["--unit", "sshd.service", "--status", "1"],
      ["--unit", "ai-digest-daily.service;rm", "--status", "1"],
      ["--unit", "ai-digest-daily.service"],
      ["--status", "1"],
      [],
    ]) {
      const r = await notify(envFor(fake.port), args, "x");
      expect(r.code).toBe(2);
    }
    expect(fake.raws).toHaveLength(0);
  });

  it("a missing SMTP_HOST exits 2 naming the variable", async () => {
    const env = envFor(1);
    delete (env as Record<string, string | undefined>).SMTP_HOST;
    const r = await notify(env, DAILY, "x");
    expect(r.code).toBe(2);
    expect(r.text).toContain("SMTP_HOST");
  });

  it("a refused recipient exits 1 with a failed line", async () => {
    const fake = await fakeServer();
    fake.rcptReject = true;
    const r = await notify(envFor(fake.port), DAILY, "x");
    expect(r.code).toBe(1);
    expect(r.err.join("\n")).toMatch(/^notify-failure: failed /m);
    expect(r.text).not.toContain(PASS);
  });
});

describe("real entry point under tsx", () => {
  it("exits 2 naming SMTP_HOST when the variables are absent", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) delete env[n];
    const r = spawnSync(
      join(REPO, "node_modules/.bin/tsx"),
      [join(REPO, "src/core/cli.ts"), "notify-failure", "--unit", "ai-digest-daily.service", "--status", "1"],
      { cwd: dir, env, encoding: "utf8", input: "journal" },
    );
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("SMTP_HOST");
  }, 60_000);
});
