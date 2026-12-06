import { spawnSync } from "node:child_process";
import { RECIPIENTS_STORE_ERE, SENT_REJECTED_ERE } from "../../deploy/engine-line-fixtures";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./db/items";
import { createDigestStore } from "./db/digests";
import { renderDigest } from "./digest/render";
import { isoWeek } from "./digest/week";
import { openDatabase, type Db } from "./db/open";
import { createSummaryStore } from "./db/summaries";
import { createTranscriptStore } from "./db/transcripts";
import { composeDigestMail } from "./mail/compose";
import { createTransport, type MailConfig } from "./mail/smtp";
import { runBuildDigest } from "./run-build-digest";
import { openEditionsWriter, closeEditionsDbs } from "./db/editions";
import { runSend, type RunSendDeps } from "./run-send";
import { closeSettingsDbs, setRecipientsRow } from "./db/settings";
import { writeFileAtomic } from "./fs-atomic";
import { effectiveRecipients } from "./settings/recipients";
import { faultyDb } from "./test-fault-db";

const REPO = resolve(__dirname, "../..");
const W44 = new Date("2026-10-30T05:00:00Z");
const W45 = new Date("2026-11-06T05:00:00Z");
const W46 = new Date("2026-11-13T05:00:00Z");
const V = (n: number) => `vid${String(n).padStart(8, "0")}`;

// Distinctive fake credentials: the leak test greps for each value.
const USER = "zzuser-7731";
const PASS = "zzpass-Q9x2k";
const FROM = "zzfrom-5521@sender.invalid";
const TO = "zzto-8842@reader.invalid";

let dir: string;
const dbPath = () => join(dir, "data", "ai-digest.db");

function withDb<T>(fn: (db: Db) => T): T {
  const db = openDatabase(dbPath());
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

const addReady = (n: number) =>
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
    } satisfies NewItem);
    createTranscriptStore(db).recordAttempt(
      V(n),
      { status: "ok", mechanism: "primary", language: "en", trackKind: "manual", text: "hello", chars: 5 },
      "2026-11-10T00:00:00Z",
    );
    createSummaryStore(db).save({
      itemId: V(n),
      summary: {
        tldr: "Krótko.",
        whats_new: ["Nowość"],
        for_whom: "Dla devów",
        verdict: "watch",
        verdict_reason: "Powód",
        highlights: [],
        tags: [],
      },
      model: "m",
      promptSha256: "h",
      inputChars: 1,
      trimmed: false,
      usage: null,
      costUsd: null,
      createdAt: "2026-11-12T00:00:00Z",
    });
  });

/** The previous image's build (a legacy week row, no editions): the week-keyed paths of `send` stay covered by it. */
function build(now: Date): number {
  const db = openDatabase(dbPath());
  try {
    const store = createDigestStore(db);
    const week = isoWeek(now);
    const relPath = `digest/${week.label}.md`;
    const existing = store.digest(week.label);
    if (existing && (existing.sentAt != null || existing.sendStartedAt != null)) return 0;
    db.transaction(() => {
      store.saveDigest(week.label, relPath, now);
      store.claim(week.label, store.eligible(now).ready, now);
      const { text } = renderDigest({ week: week.week, buildDate: now, entries: store.entries(week.label), labels: new Map([["UC1", "@Kanał"]]), sources: [] });
      writeFileAtomic(join(dir, relPath), text);
    }).immediate();
    return 0;
  } finally {
    db.close();
  }
}

interface Row {
  sent_at: string | null;
  send_started_at: string | null;
}
const row = (week: string) =>
  withDb((db) => db.prepare("SELECT sent_at, send_started_at FROM digests WHERE week = ?").get(week) as Row | undefined);

// ---- fake SMTP server -------------------------------------------------------------------------

interface Received {
  from: string;
  to: string[];
  raw: string;
  secureAtAuth: boolean;
}
interface Fake {
  server: SMTPServer;
  port: number;
  messages: Received[];
  connections: () => number;
  mode: {
    /** onAuth accepts this many logins, then rejects with the echo message. */
    authAccepts: number;
    rcptReject: boolean;
    /** Rejects this many RCPT commands, then accepts again (a failure of one week only). */
    rcptRejects: number;
    /** Rejects the RCPT of this exact address (lower-case). */
    rejectAddress?: string;
    dataReject: boolean;
    dataHang: boolean;
    /** Text of the 250 reply to the end of DATA (default: the library's own). */
    dataReply?: string;
  };
  close: () => Promise<void>;
}

const servers: Fake[] = [];

async function fakeServer(opts: { noStarttls?: boolean } = {}): Promise<Fake> {
  let auths = 0;
  const messages: Received[] = [];
  let connections = 0;
  const mode: Fake["mode"] = { authAccepts: Infinity, rcptReject: false, rcptRejects: 0, dataReject: false, dataHang: false };
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    ...(opts.noStarttls ? { disabledCommands: ["STARTTLS"], allowInsecureAuth: true } : {}),
    onConnect(_s, cb) {
      connections++;
      cb();
    },
    onAuth(auth, session, cb) {
      auths++;
      (session as unknown as { zzSecure: boolean }).zzSecure = session.secure;
      if (auths > mode.authAccepts) {
        cb(new Error(`535 bad login for ${auth.username} with ${auth.password}`));
        return;
      }
      cb(null, { user: auth.username });
    },
    onRcptTo(a, _s, cb) {
      if (mode.rcptReject || mode.rcptRejects-- > 0 || (mode.rejectAddress !== undefined && a.address.toLowerCase() === mode.rejectAddress)) {
        const e = Object.assign(new Error("550 no such user"), { responseCode: 550 });
        cb(e);
        return;
      }
      cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        messages.push({
          from: session.envelope.mailFrom ? session.envelope.mailFrom.address : "",
          to: session.envelope.rcptTo.map((r) => r.address),
          raw: Buffer.concat(chunks).toString("utf8"),
          secureAtAuth: (session as unknown as { zzSecure: boolean }).zzSecure === true,
        });
        if (mode.dataHang) return; // drain, never reply: the real lost-reply shape
        if (mode.dataReject) cb(Object.assign(new Error("554 rejected after data"), { responseCode: 554 }));
        else if (mode.dataReply) cb(null, mode.dataReply);
        else cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const fake: Fake = {
    server,
    port,
    messages,
    connections: () => connections,
    mode,
    close: () => new Promise((ok) => server.close(() => ok())),
  };
  servers.push(fake);
  return fake;
}

async function freePort(): Promise<number> {
  const s = createServer();
  await new Promise<void>((ok) => s.listen(0, "127.0.0.1", ok));
  const a = s.address();
  const port = typeof a === "object" && a ? a.port : 0;
  await new Promise<void>((ok) => s.close(() => ok()));
  return port;
}

// ---- message decoding (no mail parser dependency) --------------------------------------------

function decodeWord(h: string): string {
  // Adjacent encoded words are joined byte-wise: a multi-byte character may be split between two of them.
  return h.replace(/(?:=\?UTF-8\?[BQ]\?[^?]*\?=\s*)+/gi, (run) => {
    const bufs = [...run.matchAll(/=\?UTF-8\?([BQ])\?([^?]*)\?=/gi)].map((m) =>
      m[1]!.toUpperCase() === "B"
        ? Buffer.from(m[2]!, "base64")
        : Buffer.from(decodeQp(m[2]!.replace(/_/g, " ")), "utf8"),
    );
    return Buffer.concat(bufs).toString("utf8");
  });
}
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
function splitPart(raw: string): { headers: string; body: string } {
  const i = raw.indexOf("\r\n\r\n");
  return { headers: raw.slice(0, i).replace(/\r\n[ \t]+/g, " "), body: raw.slice(i + 4) };
}
function decodeBody(headers: string, body: string): string {
  const enc = /content-transfer-encoding:\s*(\S+)/i.exec(headers)?.[1]?.toLowerCase();
  if (enc === "base64") return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  if (enc === "quoted-printable") return decodeQp(body);
  return body;
}
function parseMessage(raw: string) {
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
    return p ? decodeBody(p.headers, p.body).replace(/\r\n/g, "\n") : undefined;
  };
  return { subject, text: find("text/plain"), html: find("text/html") };
}

// ---- runner harness ---------------------------------------------------------------------------

interface Run {
  code: number;
  out: string[];
  err: string[];
}
type Over = Partial<RunSendDeps>;

function envFor(port: number): Record<string, string> {
  return {
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(port),
    SMTP_USER: USER,
    SMTP_PASS: PASS,
    MAIL_FROM: FROM,
    MAIL_TO: TO,
  };
}

function send(port: number, now: Date, args: string[] = [], over: Over = {}, socketTimeout?: number): Promise<Run> {
  const out: string[] = [];
  const err: string[] = [];
  const deps: RunSendDeps = {
    root: dir,
    env: envFor(port),
    openDatabase,
    now: () => now,
    readFile: (p) => readFileSync(p, "utf8"),
    transport: (c: MailConfig) =>
      createTransport(c, { tls: { rejectUnauthorized: false }, ...(socketTimeout ? { socketTimeout } : {}) }),
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
  return runSend(deps, args).then((code) => ({ code, out, err }));
}

const all = (r: Run) => [...r.out, ...r.err].join("\n");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-send-"));
});
afterEach(async () => {
  closeSettingsDbs();
  closeEditionsDbs();
  while (servers.length) await servers.pop()!.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("open failure (DG-3)", () => {
  it("the line carries the error name and code, scrubbed, and nothing is sent", async () => {
    const r = await send(1, W46, [], {
      openDatabase: () => {
        throw Object.assign(new TypeError("cannot open http://u:s3cret@h/x"), { code: "SQLITE_CANTOPEN" });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["TypeError: cannot open http://***@h/x | SQLITE_CANTOPEN"]);
  });
});

describe("automatic path", () => {
  it("sends the stored week once, with a text and an html part, and writes both markers", async () => {
    addReady(1);
    expect(build(W46)).toBe(0);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(r.out.some((l) => l.startsWith("send: week=2026-W46 sent message_id="))).toBe(true);
    expect(fake.messages).toHaveLength(1);
    const m = fake.messages[0]!;
    expect(m.from).toBe(FROM);
    expect(m.to).toEqual([TO]);
    expect(m.secureAtAuth).toBe(true);
    const file = readFileSync(join(dir, "digest", "2026-W46.md"), "utf8");
    const parsed = parseMessage(m.raw);
    expect(parsed.subject).toBe(composeDigestMail({ week: "2026-W46", markdown: file }).subject);
    expect(parsed.text?.trimEnd()).toBe(file.replace(/\r\n/g, "\n").trimEnd());
    expect(parsed.html).toContain("<h1");
    const after = row("2026-W46")!;
    expect(after.sent_at).not.toBeNull();
    expect(after.send_started_at).not.toBeNull();
  });

  it("a second run says already sent and opens no connection", async () => {
    build(W46);
    const fake = await fakeServer();
    await send(fake.port, W46);
    const connections = fake.connections();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(r.out.join("\n")).toMatch(/^send: week=2026-W46 already sent at \S+; nothing sent$/m);
    expect(fake.messages).toHaveLength(1);
    expect(fake.connections()).toBe(connections);
  });

  it("explicit send of a sent week sends again and moves sent_at", async () => {
    build(W46);
    const fake = await fakeServer();
    await send(fake.port, W46);
    const first = row("2026-W46")!.sent_at;
    const r = await send(fake.port, new Date("2026-11-14T05:00:00Z"), ["2026-W46"]);
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(2);
    expect(row("2026-W46")!.sent_at).not.toBe(first);
  });

  it("sends an empty week too", async () => {
    expect(build(W46)).toBe(0);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(1);
    expect(parseMessage(fake.messages[0]!.raw).subject).toBe("AI Digest W46 — 0 warto obejrzeć");
  });

  it("sends certainly unsent older weeks oldest first, then the current week", async () => {
    build(W44);
    build(W45);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(fake.messages.map((m) => parseMessage(m.raw).subject.slice(0, 14))).toEqual([
      "AI Digest W44 ",
      "AI Digest W45 ",
      "AI Digest W46 ",
    ]);
    expect(r.out.filter((l) => /^send: week=\S+ sent /.test(l)).map((l) => l.slice(0, 24))).toEqual([
      "send: week=2026-W44 sent",
      "send: week=2026-W45 sent",
      "send: week=2026-W46 sent",
    ]);
    for (const w of ["2026-W44", "2026-W45", "2026-W46"]) expect(row(w)!.sent_at).not.toBeNull();
    expect(all(r)).not.toContain("unsent older week");
  });

  it("an uncertain older week raises an alarm and is never sent; the current week is", async () => {
    build(W45);
    build(W46);
    withDb((db) => db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?").run("2026-11-07T05:00:00.000Z", "2026-W45"));
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("send: week=2026-W45 uncertain");
    expect(fake.messages).toHaveLength(1);
    expect(parseMessage(fake.messages[0]!.raw).subject).toContain("W46");
    expect(row("2026-W45")).toEqual({ sent_at: null, send_started_at: "2026-11-07T05:00:00.000Z" });
    expect(row("2026-W46")!.sent_at).not.toBeNull();
  });

  it("a certain failure of an older week stops the run: the current week is not sent", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    fake.mode.rcptRejects = 1; // only W45's RCPT fails; a run that went on would send W46
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("week=2026-W45 failed");
    expect(all(r)).toContain("marker=cleared");
    expect(fake.messages).toHaveLength(0);
    expect(row("2026-W45")).toEqual({ sent_at: null, send_started_at: null });
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("a certain failure of an older week names the current week as not tried (#10)", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    fake.mode.rcptRejects = 1;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(r.err).toContain("send: week=2026-W46 not tried: an older week's send failed");
    expect(r.err.findIndex((l) => l.includes("marker=cleared"))).toBeLessThan(
      r.err.indexOf("send: week=2026-W46 not tried: an older week's send failed"),
    );
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("an unexpected throw names the current week in the error line (#6)", async () => {
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, [], {
      openDatabase: (path) => {
        const real = openDatabase(path);
        return new Proxy(real, {
          get: (t, k) => {
            if (k === "prepare") {
              return () => {
                throw new Error("boom");
              };
            }
            const v = Reflect.get(t, k) as unknown;
            return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
          },
        });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toHaveLength(1);
    expect(r.err[0]).toMatch(/^send: week=2026-W46 error: .*boom/);
    expect(fake.messages).toHaveLength(0);
  });

  it("a lost reply for an older week keeps its marker, stops the run, and the next run alarms then sends the current week", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    fake.mode.dataHang = true;
    const r = await send(fake.port, W46, [], {}, 600);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=kept");
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W46")!.send_started_at).toBeNull();
    fake.mode.dataHang = false;
    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(1);
    expect(all(r2)).toContain("send: week=2026-W45 uncertain");
    expect(fake.messages).toHaveLength(2);
    expect(row("2026-W46")!.sent_at).not.toBeNull();
  }, 20_000);

  it("an older week that cannot be composed is skipped (exit 1, SE-7) and the current week is sent", async () => {
    build(W45);
    build(W46);
    rmSync(join(dir, "digest", "2026-W45.md"));
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(r.err.some((l) => l.startsWith("send: week=2026-W45 skipped: cannot compose the mail: "))).toBe(true);
    expect(row("2026-W45")).toEqual({ sent_at: null, send_started_at: null });
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W46")!.sent_at).not.toBeNull();
  });

  it("an older week that cannot be composed does not stop the run, and the explicit send of it stays exit 2", async () => {
    build(W45);
    rmSync(join(dir, "digest", "2026-W45.md"));
    const fake = await fakeServer();
    const r = await send(fake.port, W45, ["2026-W45"]);
    expect(r.code).toBe(2);
    expect(all(r)).toContain("week=2026-W45 cannot compose the mail");
    expect(all(r)).not.toContain("skipped");
  });

  it("the success line carries the message id and the redacted server reply (SE-2)", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.dataReply = `OK queued for ${TO} pass ${PASS}`;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    const line = r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!;
    expect(line).toMatch(/^send: week=2026-W46 sent message_id=<[^>\s]+> response="250 OK queued for \*\*\* pass \*\*\*"$/);
    for (const v of [USER, PASS, FROM, TO]) expect(all(r)).not.toContain(v);
  });

  it("markSent failing after delivery: its own line, marker kept, later weeks not tried, next run says uncertain (SE-3)", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, [], {
      openDatabase: (p) =>
        faultyDb(openDatabase(p), (sql) =>
          sql.includes("SET sent_at") ? new Error("disk I/O error") : undefined,
        ),
    });
    expect(r.code).toBe(1);
    expect(r.err).toContain("send: week=2026-W45 sent but not recorded marker=kept | Error: disk I/O error");
    expect(all(r)).not.toContain("failed stage=");
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W45")!.send_started_at).not.toBeNull();
    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(1);
    expect(all(r2)).toContain("week=2026-W45 uncertain");
    expect(fake.messages).toHaveLength(2);
  });

  it("a failing marker restore after a certain failure: marker=kept and a restore line (SE-4)", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.rcptReject = true;
    const r = await send(fake.port, W46, [], {
      openDatabase: (p) =>
        faultyDb(openDatabase(p), (sql, call) =>
          sql.includes("SET send_started_at") && call >= 2 ? new Error("disk I/O error") : undefined,
        ),
    });
    expect(r.code).toBe(1);
    expect(r.err.some((l) => l.includes("failed stage=") && l.includes("marker=kept"))).toBe(true);
    expect(r.err).toContain("send: week=2026-W46 marker restore failed | Error: disk I/O error");
    expect(row("2026-W46")!.send_started_at).not.toBeNull();
  });

  it("an older certain week is sent even when the current week is not built (exit 1)", async () => {
    build(W45);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W45")!.sent_at).not.toBeNull();
    expect(all(r)).toContain("send: week=2026-W46 not built");
  });

  it("an older certain week is sent when the current week is already sent (exit 0)", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    await send(fake.port, W46, ["2026-W46"]);
    expect(fake.messages).toHaveLength(1);
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(2);
    expect(row("2026-W45")!.sent_at).not.toBeNull();
    expect(all(r)).toContain("send: week=2026-W46 already sent");
  });

  it("verifies the transport once for a run that sends two weeks", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    let verifies = 0;
    const r = await send(fake.port, W46, [], {
      transport: (c: MailConfig) => {
        const t = createTransport(c, { tls: { rejectUnauthorized: false } });
        return {
          verify: () => {
            verifies++;
            return t.verify();
          },
          sendMail: (m) => t.sendMail(m),
        };
      },
    });
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(2);
    expect(verifies).toBe(1);
  });

  it("an explicit send of the current week leaves a certainly unsent older week alone", async () => {
    build(W45);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, ["2026-W46"]);
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W45")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("no row for the current week: not built, exit 1, nothing sent", async () => {
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(r.out.concat(r.err).join("\n")).toContain("send: week=2026-W46 not built; run build-digest first");
    expect(fake.connections()).toBe(0);
  });
});

describe("recipients list (S-09)", () => {
  const A = "zza-1111@list.invalid";
  const B = "zzb-2222@list.invalid";
  const store = (text: string) => setRecipientsRow({ AI_DIGEST_ROOT: dir }, text, W46);

  it("two stored addresses get one message with both in the envelope and To; no address reaches a line", async () => {
    addReady(1);
    build(W46);
    store(`${A},${B}`);
    const fake = await fakeServer();
    // deps.env carries no AI_DIGEST_ROOT: the list is read from deps.root (plan review F2)
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]!.to).toEqual([A, B]);
    expect(/^to:.*$/im.exec(fake.messages[0]!.raw.replace(/\r\n[ \t]+/g, " "))?.[0]).toContain(A);
    expect(r.out).toContain("send: recipients=data count=2");
    for (const addr of [A, B, TO]) expect(all(r)).not.toContain(addr);
  });

  it("a recipient refused at RCPT: the week is marked sent, the line ends rejected=1, exit 1", async () => {
    addReady(1);
    build(W46);
    store(`${A},${B}`);
    const fake = await fakeServer();
    fake.mode.rcptRejects = 1;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]!.to).toHaveLength(1);
    expect(row("2026-W46")!.sent_at).not.toBeNull();
    const line = r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!;
    expect(line.endsWith(" rejected=1")).toBe(true);
    for (const addr of [A, B]) expect(all(r)).not.toContain(addr);
  });

  it("a refused second address: rejected_idx=2 before rejected=1, the line still matches SENT_REJECTED_ERE, no address", async () => {
    addReady(1);
    build(W46);
    store(`${A},${B}`);
    const fake = await fakeServer();
    fake.mode.rejectAddress = B;
    const r = await send(fake.port, W46);
    const line = r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!;
    expect(line).toMatch(/ rejected_idx=2 rejected=1$/);
    expect(line).toMatch(new RegExp(SENT_REJECTED_ERE));
    expect(line).not.toContain("list_missed=");
    for (const addr of [A, B]) expect(all(r)).not.toContain(addr);
  });

  it("a store fault puts list_missed=yes on the sent line, before the rejected fields", async () => {
    addReady(1);
    build(W46);
    writeFileSync(join(dir, "data", "settings.db"), "not a database");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    const line = r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!;
    expect(line).toMatch(/ list_missed=yes$/);
  });

  it("a store fault and a refused address together: list_missed=yes comes before rejected_idx and rejected, SENT_REJECTED_ERE matches", async () => {
    addReady(1);
    build(W46);
    const fake = await fakeServer();
    fake.mode.rejectAddress = B;
    const r = await send(fake.port, W46, [], {
      recipients: () => ({ list: [A, B], source: "env", store: "unreadable" }) as ReturnType<typeof effectiveRecipients>,
    });
    const line = r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!;
    expect(line).toMatch(/ list_missed=yes rejected_idx=2 rejected=1$/);
    expect(line).toMatch(new RegExp(SENT_REJECTED_ERE));
    for (const addr of [A, B]) expect(all(r)).not.toContain(addr);
  });

  it("no store fault: no list_missed on the sent line", async () => {
    addReady(1);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out.find((l) => l.startsWith("send: week=2026-W46 sent"))!).not.toContain("list_missed");
  });

  it("a partial older week does not stop the current week (plan review F3)", async () => {
    build(W45);
    build(W46);
    store(`${A},${B}`);
    const fake = await fakeServer();
    fake.mode.rcptRejects = 1; // only the first message loses one recipient
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(2);
    expect(row("2026-W45")!.sent_at).not.toBeNull();
    expect(row("2026-W46")!.sent_at).not.toBeNull();
  });

  it("a missing engine root sends to MAIL_TO, says store=no_root with no fault tail and exits 1", async () => {
    addReady(1);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, [], { recipients: (env) => effectiveRecipients({ MAIL_TO: env.MAIL_TO }) });
    expect(r.code).toBe(1);
    expect(fake.messages[0]!.to).toEqual([TO]);
    expect(r.out).toContain("send: recipients=env count=1 store=no_root");
  });

  it("an unreadable store sends to MAIL_TO, says store=unreadable and exits 1", async () => {
    addReady(1);
    build(W46);
    writeFileSync(join(dir, "data", "settings.db"), "not a database");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]!.to).toEqual([TO]);
    expect(r.out).toContain("send: recipients=env count=1 store=unreadable | SqliteError SQLITE_NOTADB");
    const recipientsLine = r.out.find((l) => l.startsWith("send: recipients="))!;
    expect(recipientsLine).toMatch(new RegExp(RECIPIENTS_STORE_ERE));
    expect(recipientsLine).not.toContain(dir);
    expect(r.out.some((l) => l.startsWith("send: week=2026-W46 sent message_id="))).toBe(true);
  });

  it("nothing stored: MAIL_TO, a recipients=env line, exit 0 and the week line unchanged", async () => {
    addReady(1);
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(fake.messages[0]!.to).toEqual([TO]);
    expect(r.out).toContain("send: recipients=env count=1");
    expect(r.out.filter((l) => l.startsWith("send: week=")).every((l) => !l.includes("rejected="))).toBe(true);
  });
});

describe("interruption (test-plan #6)", () => {
  it("markSent failing after the 250 keeps the marker; the next automatic run refuses; explicit re-sends", async () => {
    build(W46);
    const fake = await fakeServer();
    // Make the sent_at write fail after the server accepted the message.
    const raw = new Database(dbPath());
    raw.exec(
      "CREATE TRIGGER zz_fail_sent BEFORE UPDATE OF sent_at ON digests BEGIN SELECT RAISE(ABORT, 'disk gone'); END",
    );
    raw.close();
    const r1 = await send(fake.port, W46);
    expect(r1.code).toBe(1);
    expect(fake.messages).toHaveLength(1);
    expect(row("2026-W46")).toMatchObject({ sent_at: null });
    expect(row("2026-W46")!.send_started_at).not.toBeNull();
    expect(all(r1)).toContain("marker=kept");

    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(1);
    expect(all(r2)).toMatch(/send: week=2026-W46 uncertain: a send started at \S+ was not confirmed; check the inbox, then run send --confirm 2026-W46 \(delivered\) or send 2026-W46 \(not delivered\)/);
    expect(fake.messages).toHaveLength(1);

    const raw2 = new Database(dbPath());
    raw2.exec("DROP TRIGGER zz_fail_sent");
    raw2.close();
    const r3 = await send(fake.port, W46, ["2026-W46"]);
    expect(r3.code).toBe(0);
    expect(fake.messages).toHaveLength(2);
    expect(row("2026-W46")!.sent_at).not.toBeNull();
  });
});

describe("failure stages", () => {
  it("AUTH rejected at verify(): exit 1, no marker, a later run sends", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.authAccepts = 0;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
    expect(fake.messages).toHaveLength(0);
    fake.mode.authAccepts = Infinity;
    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(0);
    expect(fake.messages).toHaveLength(1);
  });

  it("a server that offers no STARTTLS never sees AUTH on port 587-style config", async () => {
    build(W46);
    const fake = await fakeServer({ noStarttls: true });
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(0);
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("no listener: exit 1, nothing written", async () => {
    build(W46);
    const r = await send(await freePort(), W46);
    expect(r.code).toBe(1);
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("AUTH accepted at verify() but rejected in sendMail: marker cleared", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.authAccepts = 1;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=cleared");
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("RCPT rejected (550): marker cleared", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.rcptReject = true;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=cleared");
    expect(row("2026-W46")!.send_started_at).toBeNull();
  });

  it("end of DATA rejected (554): marker cleared", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.dataReject = true;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=cleared");
    expect(row("2026-W46")!.send_started_at).toBeNull();
  });

  it("lost reply after DATA (real nodemailer timeout): marker kept, next automatic run says uncertain", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.dataHang = true;
    const r = await send(fake.port, W46, [], {}, 600);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=kept");
    expect(row("2026-W46")!.sent_at).toBeNull();
    expect(row("2026-W46")!.send_started_at).not.toBeNull();
    expect(fake.messages).toHaveLength(1);
    fake.mode.dataHang = false;
    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(1);
    expect(all(r2)).toContain("uncertain");
    expect(fake.messages).toHaveLength(1);
  }, 20_000);

  it("explicit mode, certain failure of a sent week: the previous marker comes back, sent_at unchanged", async () => {
    build(W46);
    const fake = await fakeServer();
    await send(fake.port, W46);
    const before = row("2026-W46")!;
    fake.mode.rcptReject = true;
    const r = await send(fake.port, new Date("2026-11-14T05:00:00Z"), ["2026-W46"]);
    expect(r.code).toBe(1);
    expect(row("2026-W46")).toEqual(before);
  });
});

describe("concurrent build (plan-review F2)", () => {
  it("the mail carries an item claimed after the first compose; a build after the marker claims nothing", async () => {
    build(W46);
    const fake = await fakeServer();
    const real = (c: MailConfig) => createTransport(c, { tls: { rejectUnauthorized: false } });
    const r = await send(fake.port, W46, [], {
      transport: (c) => {
        const t = real(c);
        return {
          sendMail: (m) => t.sendMail(m),
          verify: async () => {
            const v = await t.verify();
            addReady(7);
            expect(build(W46)).toBe(0);
            return v;
          },
        };
      },
    });
    expect(r.code).toBe(0);
    expect(parseMessage(fake.messages[0]!.raw).text).toContain("Film 7");
    addReady(8);
    build(W46);
    const file = readFileSync(join(dir, "digest", "2026-W46.md"), "utf8");
    expect(file).not.toContain("Film 8");
  });
});

describe("secrets (risk #7)", () => {
  it("no configured value reaches stdout or stderr, even when the server echoes the login", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.authAccepts = 0;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    const text = all(r);
    for (const v of [USER, PASS, FROM, TO]) expect(text).not.toContain(v);
    expect(text).not.toContain("127.0.0.1");
    expect(text).toContain("***");
  });

  it("the sendMail-stage failure does not leak either", async () => {
    build(W46);
    const fake = await fakeServer();
    fake.mode.authAccepts = 1;
    const r = await send(fake.port, W46);
    const text = all(r);
    for (const v of [USER, PASS, FROM, TO]) expect(text).not.toContain(v);
  });
});

describe("fail closed", () => {
  it("no configuration: exit 2, all six names on stderr, no database created", async () => {
    const r = await send(1, W46, [], { env: {} });
    expect(r.code).toBe(2);
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) expect(r.err.join("\n")).toContain(n);
    expect(existsSync(dbPath())).toBe(false);
  });

  it.each([[["--force"]], [["2026-W46", "2026-W45"]], [["2026-46"]], [["2026-W4"]]])("usage error for %j", async (args) => {
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, args);
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("usage: send");
    expect(fake.connections()).toBe(0);
  });

  it("explicit week with no row: exit 2", async () => {
    build(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, ["2026-W30"]);
    expect(r.code).toBe(2);
    expect(fake.connections()).toBe(0);
  });

  it("missing digest file or no summary line: exit 2, nothing sent, no marker", async () => {
    build(W46);
    const fake = await fakeServer();
    const file = join(dir, "digest", "2026-W46.md");
    writeFileSync(file, "# no summary line here\n");
    const r1 = await send(fake.port, W46);
    expect(r1.code).toBe(2);
    rmSync(file);
    const r2 = await send(fake.port, W46);
    expect(r2.code).toBe(2);
    expect(fake.connections()).toBe(0);
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });
});

// ---- editions (two-weekly-editions, phase 2) --------------------------------------------------------------------

const TUE = new Date("2026-11-10T05:00:00Z"); // 2026-W46 Tuesday
const edBuild = (now: Date, args: string[] = []) =>
  runBuildDigest(
    { root: dir, openDatabase, now: () => now, channels: () => new Map([["UC1", "@Kanał"]]), writeFile: writeFileAtomic, out: () => {}, err: () => {} },
    args,
  );
const edRow = (label: string) => {
  const db = new Database(join(dir, "data", "editions.db"), { readonly: true });
  try {
    return db.prepare("SELECT sent_at, send_started_at FROM editions WHERE label = ?").get(label) as Row | undefined;
  } finally {
    db.close();
  }
};
const subjectOf = (fake: Fake, i = 0) => parseMessage(fake.messages[i]!.raw).subject;

describe("editions: automatic path", () => {
  it("sends the Friday edition with the edition token and today's subject, and mirrors the markers into the week row", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(r.out.find((l) => l.startsWith("send: week="))).toMatch(/^send: week=2026-W46 sent edition=2026-W46-5 message_id=/);
    expect(subjectOf(fake)).toBe("AI Digest W46 — 1 warto obejrzeć");
    const e = edRow("2026-W46-5")!;
    expect(e.sent_at).not.toBeNull();
    expect(row("2026-W46")).toEqual(e);
    const again = await send(fake.port, W46);
    expect(again.out.some((l) => /^send: week=2026-W46 edition=2026-W46-5 already sent at /.test(l))).toBe(true);
    expect(fake.messages).toHaveLength(1);
  });

  it("--tuesday sends W-2 and never W-5; the subject names the slot once the week has a Tuesday edition", async () => {
    addReady(1);
    edBuild(TUE, ["--tuesday"]);
    addReady(2);
    edBuild(W46);
    const fake = await fakeServer();
    const t = await send(fake.port, TUE, ["--tuesday"]);
    expect(t.code).toBe(0);
    expect(fake.messages).toHaveLength(1);
    expect(subjectOf(fake)).toBe("AI Digest W46 · wtorek — 1 warto obejrzeć");
    expect(edRow("2026-W46-5")).toEqual({ sent_at: null, send_started_at: null });
    const f = await send(fake.port, W46);
    expect(f.out.find((l) => l.startsWith("send: week="))).toMatch(/^send: week=2026-W46 sent edition=2026-W46-5 /);
    expect(subjectOf(fake, 1)).toBe("AI Digest W46 · piątek — 1 warto obejrzeć");
  });

  it("the mirror: the first edition sets the week row, the second leaves it, an explicit resend of the first moves it", async () => {
    addReady(1);
    edBuild(TUE, ["--tuesday"]);
    addReady(2);
    edBuild(W46);
    const fake = await fakeServer();
    await send(fake.port, TUE, ["--tuesday"]);
    const tueSent = edRow("2026-W46-2")!.sent_at;
    expect(row("2026-W46")!.sent_at).toBe(tueSent);
    await send(fake.port, W46);
    expect(row("2026-W46")!.sent_at).toBe(tueSent);
    expect(edRow("2026-W46-5")!.sent_at).not.toBe(tueSent);
    await send(fake.port, new Date("2026-11-13T09:00:00Z"), ["2026-W46-2"]);
    const resent = edRow("2026-W46-2")!.sent_at;
    expect(resent).not.toBe(tueSent);
    expect(row("2026-W46")!.sent_at).toBe(resent);
  });

  it("older unsent editions and legacy weeks go first, oldest label first", async () => {
    addReady(1);
    edBuild(W45); // 2026-W45-5 (Friday edition of the older week)
    addReady(2);
    edBuild(TUE, ["--tuesday"]);
    addReady(3);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(r.out.filter((l) => l.startsWith("send: week=")).map((l) => /edition=(\S+)/.exec(l)![1])).toEqual(["2026-W45-5", "2026-W46-2", "2026-W46-5"]);
  });

  it("a legacy older week (no edition rows) is still sent first with today's lines", async () => {
    addReady(1);
    edBuild(W46);
    // a legacy week row older than the editions
    withDb((db) => {
      db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W44','digest/2026-W44.md','2026-10-30T00:00:00Z','2026-10-30T00:00:00Z')").run();
    });
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(dir, "digest"), { recursive: true });
    writeFileSync(join(dir, "digest", "2026-W44.md"), "# AI Digest — tydzień 44\n\n1 nowych · 1 warto obejrzeć · 0 przejrzeć · 0 pomiń\n");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    const lines = r.out.filter((l) => l.startsWith("send: week="));
    expect(lines[0]).toMatch(/^send: week=2026-W44 sent message_id=/);
    expect(lines[1]).toMatch(/^send: week=2026-W46 sent edition=2026-W46-5 /);
  });

  it("a current week with a legacy row and no editions is sent as before", async () => {
    addReady(1);
    withDb((db) => {
      db.prepare("INSERT INTO digests (week, path, created_at, built_at) VALUES ('2026-W46','digest/2026-W46.md','2026-11-12T00:00:00Z','2026-11-12T00:00:00Z')").run();
    });
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(dir, "digest"), { recursive: true });
    writeFileSync(join(dir, "digest", "2026-W46.md"), "# AI Digest — tydzień 46\n\n1 nowych · 1 warto obejrzeć · 0 przejrzeć · 0 pomiń\n");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out.find((l) => l.startsWith("send: week="))).toMatch(/^send: week=2026-W46 sent message_id=/);
    expect(subjectOf(fake)).toBe("AI Digest W46 — 1 warto obejrzeć");
  });

  it("--tuesday with no Tuesday edition is not built (exit 1)", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, TUE, ["--tuesday"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("send: week=2026-W46 edition=2026-W46-2 not built; run build-digest first");
    expect(fake.messages).toHaveLength(0);
  });
});

describe("editions: explicit labels", () => {
  it("a bare week with editions is refused (exit 2) and names the labels", async () => {
    addReady(1);
    edBuild(TUE, ["--tuesday"]);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, ["2026-W46"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("send: week=2026-W46 has editions; name one: 2026-W46-2, 2026-W46-5");
    expect(fake.messages).toHaveLength(0);
  });

  it("an unknown edition label is exit 2 and another argument is usage", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    expect((await send(fake.port, W46, ["2026-W46-2"])).code).toBe(2);
    const bad = await send(fake.port, W46, ["2026-W46-3"]);
    expect(bad.code).toBe(2);
    expect(bad.err.join("\n")).toContain("usage: send [--tuesday|<YYYY-Www-d>|<YYYY-Www>] | send --confirm <YYYY-Www-d|YYYY-Www>");
  });

  it("an explicit label re-sends a sent edition", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    await send(fake.port, W46);
    const again = await send(fake.port, W46, ["2026-W46-5"]);
    expect(again.code).toBe(0);
    expect(fake.messages).toHaveLength(2);
  });
});

describe("editions: failures", () => {
  it("a certain failure restores both markers; the next run sends", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    fake.mode.rcptReject = true;
    const r = await send(fake.port, W46);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("send: week=2026-W46 edition=2026-W46-5 failed stage=");
    expect(all(r)).toContain("marker=cleared");
    expect(edRow("2026-W46-5")).toEqual({ sent_at: null, send_started_at: null });
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
    fake.mode.rcptReject = false;
    expect((await send(fake.port, W46)).code).toBe(0);
  });

  it("a lost reply keeps the markers and the next run says uncertain naming the edition", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    fake.mode.dataHang = true;
    const r = await send(fake.port, W46, [], {}, 400);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("marker=kept");
    expect(edRow("2026-W46-5")!.send_started_at).not.toBeNull();
    expect(row("2026-W46")!.send_started_at).toBe(edRow("2026-W46-5")!.send_started_at);
    fake.mode.dataHang = false;
    const next = await send(fake.port, W46);
    expect(next.code).toBe(1);
    expect(next.out.find((l) => l.includes("uncertain"))).toMatch(/^send: week=2026-W46 edition=2026-W46-5 uncertain: a send started at .* run send --confirm 2026-W46-5 \(delivered\) or send 2026-W46-5 \(not delivered\)$/);
  });

  it("the sent line still matches the rejected ERE with the edition token after `sent`", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    fake.mode.rejectAddress = TO.toLowerCase();
    const extra = { recipients: () => ({ list: [TO, "second@reader.invalid"], source: "data" as const, store: "ok" as const }) };
    const r = await send(fake.port, W46, [], extra as Over);
    const line = r.out.find((l) => l.startsWith("send: week="))!;
    expect(line).toMatch(new RegExp(SENT_REJECTED_ERE));
    expect(line).toContain("sent edition=2026-W46-5 ");
  });

  it("an editions.db fault at the send start leaves the week row untouched and sends nothing", async () => {
    addReady(1);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46, [], {
      openEditions: (root: string) => faultyDb(openEditionsWriter(root), (sql) => (/UPDATE editions SET send_started_at/.test(sql) ? new Error("boom") : undefined)),
    });
    expect(r.code).toBe(2);
    expect(fake.messages).toHaveLength(0);
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });
});

describe("real entry point under tsx", () => {
  it("exits 2 naming SMTP_HOST when the six variables are absent", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO", "ANTHROPIC_API_KEY"]) delete env[n];
    const r = spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), "send"], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("SMTP_HOST");
    expect(existsSync(dbPath())).toBe(false);
  }, 60_000);
});

describe("editions: orphaned week and by-the-week sent older edition (audit-m3-fixes p6)", () => {
  const markWeekSent = (week: string, at: string) =>
    withDb((db) => db.prepare("UPDATE digests SET sent_at = ?, send_started_at = ? WHERE week = ?").run(at, at, week));

  it("a sent week whose Tuesday file survives without edition rows says by=week orphaned=1 and exits 1", async () => {
    build(W46);
    markWeekSent("2026-W46", "2026-11-13T07:00:05.000Z");
    writeFileSync(join(dir, "digest", "2026-W46-2.md"), "# tuesday\n");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out).toContain("send: week=2026-W46 already sent at 2026-11-13T07:00:05.000Z; nothing sent by=week orphaned=1");
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(0);
  });

  it("a week row sent on a Tuesday with no file and no edition rows is orphaned too (restore case)", async () => {
    build(W46);
    markWeekSent("2026-W46", "2026-11-10T07:00:05.000Z");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out).toContain("send: week=2026-W46 already sent at 2026-11-10T07:00:05.000Z; nothing sent by=week orphaned=1");
    expect(r.code).toBe(1);
    expect(fake.messages).toHaveLength(0);
  });

  it("a legacy sent week with only its week file keeps today's line and exit 0", async () => {
    build(W46);
    markWeekSent("2026-W46", "2026-11-13T07:00:05.000Z");
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out).toContain("send: week=2026-W46 already sent at 2026-11-13T07:00:05.000Z; nothing sent");
    expect(r.code).toBe(0);
  });

  it("an older edition sent by the previous image (week row only) is not listed again (#9)", async () => {
    addReady(1);
    edBuild(W45);
    markWeekSent("2026-W45", "2026-11-07T07:00:05.000Z");
    addReady(2);
    edBuild(W46);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.code).toBe(0);
    expect(all(r)).not.toContain("2026-W45");
    expect(fake.messages).toHaveLength(1);
  });
});

describe("send --confirm (audit-batch-2026-12 p2)", () => {
  const STARTED = "2026-11-13T07:00:00.000Z";
  const NOW = "2026-11-13T09:00:00.000Z";
  const noMail = (args: string[], opts: { now?: string; runActive?: RunSendDeps["runActive"] } = {}) => {
    const out: string[] = [];
    const err: string[] = [];
    let transports = 0;
    const deps: RunSendDeps = {
      root: dir,
      env: {},
      openDatabase,
      now: () => new Date(opts.now ?? NOW),
      ...(opts.runActive ? { runActive: opts.runActive } : {}),
      readFile: (p) => readFileSync(p, "utf8"),
      transport: () => {
        transports += 1;
        throw new Error("no SMTP expected");
      },
      out: (l) => out.push(l),
      err: (l) => err.push(l),
    };
    return runSend(deps, args).then((code) => ({ code, out, err, transports: () => transports }));
  };
  const mark = (label: string, started: string | null, sent: string | null = null) => {
    const db = new Database(join(dir, "data", "editions.db"));
    try {
      db.prepare("UPDATE editions SET send_started_at = ?, sent_at = ? WHERE label = ?").run(started, sent, label);
    } finally {
      db.close();
    }
  };
  const markWeek = (week: string, started: string | null, sent: string | null = null) =>
    withDb((db) => db.prepare("UPDATE digests SET send_started_at = ?, sent_at = ? WHERE week = ?").run(started, sent, week));

  it("an uncertain edition is confirmed with sent_at = the confirm time, mirrored, no SMTP", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    markWeek("2026-W46", STARTED);
    const r = await noMail(["--confirm", "2026-W46-5"]);
    expect(r.out).toContain(`send: week=2026-W46 edition=2026-W46-5 confirmed sent_at=${NOW} (no mail)`);
    expect(r.code).toBe(0);
    expect(r.transports()).toBe(0);
    expect(edRow("2026-W46-5")).toEqual({ sent_at: NOW, send_started_at: STARTED });
    expect(row("2026-W46")).toEqual({ sent_at: NOW, send_started_at: STARTED });
    const db = openEditionsWriter(dir);
    expect(db.prepare("SELECT label FROM editions WHERE label < ? AND sent_at IS NULL").all("2026-W47-5")).toEqual([]);
    closeEditionsDbs();
  });

  it.each([
    ["unsent", null, null],
    ["sent", STARTED, "2026-11-13T07:00:05.000Z"],
  ])("a %s edition is refused: not uncertain, exit 1, nothing written", async (state, started, sent) => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", started, sent);
    const before = edRow("2026-W46-5");
    const r = await noMail(["--confirm", "2026-W46-5"]);
    expect(r.out).toContain(`send: week=2026-W46 edition=2026-W46-5 not uncertain (state=${state === "unsent" ? "fresh" : "sent"}); nothing confirmed`);
    expect(r.code).toBe(1);
    expect(edRow("2026-W46-5")).toEqual(before);
  });

  it("a confirm 40 h after send_started_at writes the confirm time, prints it and the list hint (OB-433)", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    markWeek("2026-W46", STARTED);
    const LATE = "2026-11-15T05:00:00.000Z";
    const r = await noMail(["--confirm", "2026-W46-5"], { now: LATE });
    expect(r.code).toBe(0);
    expect(r.transports()).toBe(0);
    expect(r.out).toEqual([
      `send: week=2026-W46 edition=2026-W46-5 confirmed sent_at=${LATE} (no mail)`,
      "send: week=2026-W46 edition=2026-W46-5 list: systemctl start ai-digest-newsletter.service (within 36 h)",
    ]);
    expect(edRow("2026-W46-5")).toEqual({ sent_at: LATE, send_started_at: STARTED });
    expect(row("2026-W46")).toEqual({ sent_at: LATE, send_started_at: STARTED });
  });

  it("a legacy week confirmed late gets the confirm time and the hint", async () => {
    build(W46);
    markWeek("2026-W46", STARTED);
    const LATE = "2026-11-15T05:00:00.000Z";
    const r = await noMail(["--confirm", "2026-W46"], { now: LATE });
    expect(r.code).toBe(0);
    expect(r.out[1]).toBe("send: week=2026-W46 list: systemctl start ai-digest-newsletter.service (within 36 h)");
    expect(row("2026-W46")).toEqual({ sent_at: LATE, send_started_at: STARTED });
  });

  it("a live run-active marker refuses the confirm and writes nothing", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    markWeek("2026-W46", STARTED);
    const r = await noMail(["--confirm", "2026-W46-5"], { runActive: () => ({ mode: "friday" }) });
    expect(r.code).toBe(1);
    expect(all(r)).toContain("send: week=2026-W46 edition=2026-W46-5 not confirmed: run active (mode=friday); try again after it ends");
    expect(all(r)).not.toContain("confirmed sent_at");
    expect(edRow("2026-W46-5")).toEqual({ sent_at: null, send_started_at: STARTED });
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: STARTED });
  });

  it("a stale or absent run-active marker does not stop the confirm", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    const r = await noMail(["--confirm", "2026-W46-5"], { runActive: () => null });
    expect(r.code).toBe(0);
    expect(edRow("2026-W46-5")!.sent_at).toBe(NOW);
  });

  it("the default marker reader refuses on a live marker file of the root", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(join(dir, "data", "run-active"), `mode=friday started=${Math.floor(new Date(NOW).getTime() / 1000) - 60}\n`);
    const r = await noMail(["--confirm", "2026-W46-5"]);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("not confirmed: run active (mode=friday)");
    expect(edRow("2026-W46-5")!.sent_at).toBeNull();
  });

  it("a failed week mirror leaves the edition uncertain: no sent edition behind an unsent week row (impl review)", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    markWeek("2026-W46", STARTED);
    withDb((db) => db.exec("CREATE TRIGGER no_mirror BEFORE UPDATE OF sent_at ON digests BEGIN SELECT RAISE(ABORT, 'mirror refused'); END"));
    const r = await noMail(["--confirm", "2026-W46-5"]);
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("send: week=2026-W46 edition=2026-W46-5 confirm failed | ");
    expect(edRow("2026-W46-5")).toEqual({ sent_at: null, send_started_at: STARTED });
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: STARTED });
  });

  it("an unknown edition is refused with exit 1", async () => {
    addReady(1);
    edBuild(W46);
    const r = await noMail(["--confirm", "2026-W46-2"]);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("not uncertain (state=missing); nothing confirmed");
  });

  it("an edition uncertain only through the week row takes the week row's send_started_at", async () => {
    addReady(1);
    edBuild(W46);
    markWeek("2026-W46", STARTED);
    expect(edRow("2026-W46-5")!.send_started_at).toBeNull();
    const r = await noMail(["--confirm", "2026-W46-5"]);
    expect(r.code).toBe(0);
    expect(edRow("2026-W46-5")).toEqual({ sent_at: NOW, send_started_at: null });
    expect(row("2026-W46")!.sent_at).toBe(NOW);
  });

  it("a legacy uncertain week is confirmed on the week row", async () => {
    build(W46);
    markWeek("2026-W46", STARTED);
    const r = await noMail(["--confirm", "2026-W46"]);
    expect(r.out).toContain(`send: week=2026-W46 confirmed sent_at=${NOW} (no mail)`);
    expect(r.code).toBe(0);
    expect(row("2026-W46")).toEqual({ sent_at: NOW, send_started_at: STARTED });
  });

  it("a legacy week that is not uncertain is refused", async () => {
    build(W46);
    const r = await noMail(["--confirm", "2026-W46"]);
    expect(r.code).toBe(1);
    expect(all(r)).toContain("send: week=2026-W46 not uncertain (state=fresh); nothing confirmed");
    expect(row("2026-W46")).toEqual({ sent_at: null, send_started_at: null });
  });

  it("a bare week of a week with editions keeps today's refusal", async () => {
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    const r = await noMail(["--confirm", "2026-W46"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("send: week=2026-W46 has editions; name one: 2026-W46-5");
  });

  it.each([[["--confirm"]], [["--confirm", "--tuesday"]], [["--confirm", "2026-W46-5", "2026-W46-2"]]])("usage error for %j", async (args) => {
    const r = await noMail(args);
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("usage: send");
  });

  it("the usage line lists --confirm and the uncertain refusal names both ways", async () => {
    const u = await noMail(["--bogus"]);
    expect(u.err.join("\n")).toContain("--confirm");
    addReady(1);
    edBuild(W46);
    mark("2026-W46-5", STARTED);
    const fake = await fakeServer();
    const r = await send(fake.port, W46);
    expect(r.out.find((l) => l.includes("uncertain"))).toContain("send --confirm 2026-W46-5 (delivered) or send 2026-W46-5 (not delivered)");
  });
});
