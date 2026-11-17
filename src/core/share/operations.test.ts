import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  beginSend,
  closeShareDbs,
  countSendsSince,
  createShare,
  finishGeneration,
  finishSend,
  readShare,
  recentRecipients,
  shareDbPath,
} from "../db/share";
import { createTransport, readTransportConfig } from "../mail/smtp";
import type { ItemResult } from "../status/items";
import { previewShare, saveShareDraft, sendShare, type SendDeps } from "./operations";
import { SENDS_PER_DAY } from "./rules";

const NOW = new Date("2026-11-16T10:00:00.000Z");
const ADDR_A = "zzrecipient-a@reader.invalid";
const ADDR_B = "zzrecipient-b@reader.invalid";
const ADDR_BAD = "zzreject-c@reader.invalid";
const SUBJECT = "zzsubject-4417";
const BODY = "## Context\n\nzzbody-9921 **bold**";
const ITEM = "yt-abc123";
const SOURCE = { title: "Film źródłowy", url: "https://www.youtube.com/watch?v=abc123" };

interface Received {
  to: string[];
  raw: string;
}
interface Fake {
  server: SMTPServer;
  port: number;
  messages: Received[];
  mode: { rcptReject: boolean; dataHang: boolean };
  close: () => Promise<void>;
}
const fakes: Fake[] = [];
async function fakeServer(): Promise<Fake> {
  const messages: Received[] = [];
  const mode = { rcptReject: false, dataHang: false };
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth: (a, _s, cb) => cb(null, { user: a.username }),
    onRcptTo(_a, _s, cb) {
      if (mode.rcptReject || _a.address.startsWith("zzreject"))
        cb(Object.assign(new Error("550 no such user"), { responseCode: 550 }));
      else cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        messages.push({
          to: session.envelope.rcptTo.map((r) => r.address),
          raw: Buffer.concat(chunks).toString("utf8"),
        });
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

let root: string;
let fake: Fake;
let env: Record<string, string | undefined>;
let logs: string[];

function deps(over: Partial<SendDeps> = {}, socketTimeout?: number): SendDeps {
  const cfg = readTransportConfig(env);
  return {
    now: () => NOW,
    readItem: () => ({ state: "ok", item: { id: ITEM, ...SOURCE } }) as unknown as ItemResult,
    log: { logError: (l: string) => logs.push(l) },
    ...(cfg.ok
      ? {
          transport: createTransport(cfg.config, {
            tls: { rejectUnauthorized: false },
            ...(socketTimeout ? { socketTimeout } : {}),
          }),
        }
      : {}),
    ...over,
  };
}
function draft(item = ITEM, when = NOW): number {
  const id = createShare(env, { itemId: item, threadId: 1, language: "en", model: "m" }, when);
  finishGeneration(env, id, { status: "draft", reason: null, subject: "S", markdown: "M" }, when);
  return id;
}
const input = (shareId: number, over: Record<string, unknown> = {}) => ({
  itemId: ITEM,
  shareId,
  subject: SUBJECT,
  markdown: BODY,
  recipientsText: `${ADDR_A}, ${ADDR_B}`,
  ...over,
});

beforeEach(async () => {
  fake = await fakeServer();
  root = mkdtempSync(join(tmpdir(), "share-ops-"));
  logs = [];
  env = {
    AI_DIGEST_ROOT: root,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(fake.port),
    SMTP_USER: "zzuser",
    SMTP_PASS: "zzpass",
    MAIL_FROM: "zzfrom@sender.invalid",
  };
});
afterEach(async () => {
  closeShareDbs();
  await Promise.all(fakes.splice(0).map((f) => f.close()));
  rmSync(root, { recursive: true, force: true });
});

describe("sendShare", () => {
  it("sends one message to both typed recipients, dedupes, and records the row as sent", async () => {
    const id = draft();
    const r = await sendShare(
      env,
      input(id, { recipientsText: `${ADDR_A};${ADDR_B.toUpperCase()}, ${ADDR_A}` }),
      deps(),
    );
    expect(r.status).toBe("sent");
    expect(fake.messages).toHaveLength(1);
    expect([...fake.messages[0]!.to].sort()).toEqual([ADDR_A, ADDR_B]);
    expect(fake.messages[0]!.raw).toContain("zzbody-9921");
    const row = readShare(env, id)!;
    expect(row.status).toBe("sent");
    expect(row.recipients).toEqual([ADDR_A, ADDR_B]);
    expect(row.html).toContain("<strong>bold</strong>");
  });

  it("a per-address RCPT refusal is a partial send: row sent with reason partial, accepted recipients only, counts and no address in the line", async () => {
    const id = draft();
    const r = await sendShare(env, input(id, { recipientsText: `${ADDR_A}, ${ADDR_BAD}` }), deps());
    expect(r).toMatchObject({ status: "partial", accepted: 1, total: 2, rejected: [ADDR_BAD] });
    expect(fake.messages).toHaveLength(1);
    expect(fake.messages[0]!.to).toEqual([ADDR_A]);
    const row = readShare(env, id)!;
    expect(row).toMatchObject({ status: "sent", reason: "partial", recipients: [ADDR_A] });
    expect(recentRecipients(env)).toEqual([ADDR_A]);
    expect(logs).toContainEqual(
      expect.stringMatching(/^portal: share_send=partial recipients=2 accepted=1 rejected=1$/),
    );
    for (const secret of [ADDR_A, ADDR_BAD, "reader.invalid", "550"]) expect(logs.join("\n")).not.toContain(secret);
  });

  it("every recipient refused stays a certain failure: draft with send_failed", async () => {
    const id = draft();
    const r = await sendShare(env, input(id, { recipientsText: `${ADDR_BAD}, zzreject-d@reader.invalid` }), deps());
    expect(r).toEqual({ status: "failed" });
    expect(readShare(env, id)).toMatchObject({ status: "draft", reason: "send_failed" });
    expect(logs.some((l) => l.startsWith("portal: share_send=failed recipients=2"))).toBe(true);
  });

  it("a store error after the server accepted the mail is uncertain, never failed, and nothing is resent", async () => {
    const id = draft();
    const real = deps().transport!;
    const transport = {
      ...real,
      sendMail: async (m: Parameters<typeof real.sendMail>[0]) => {
        const info = await real.sendMail(m);
        // Break the store between the accepted mail and its record (another connection, like a failing disk).
        const other = new Database(shareDbPath(env)!);
        other.exec("DROP TABLE shares");
        other.close();
        return info;
      },
    };
    const r = await sendShare(env, input(id), deps({ transport }));
    expect(r).toEqual({ status: "uncertain" });
    expect(fake.messages).toHaveLength(1);
    expect(logs.some((l) => l.startsWith("portal: share_send=uncertain recipients=2"))).toBe(true);
    expect(logs.some((l) => l.includes("share_send=failed"))).toBe(false);
    // The store failure is its own line; the send line keeps the SMTP outcome.
    expect(logs.filter((l) => l.startsWith("portal: share_db=error"))).toHaveLength(1);
  });

  it("a transport that cannot be created fails before beginSend: the row is still a draft and nothing is sent", async () => {
    const id = draft();
    const r = await sendShare(
      env,
      input(id),
      deps({
        transport: undefined,
        makeTransport: () => {
          throw new TypeError("no transport");
        },
      }),
    );
    expect(r).toEqual({ status: "failed" });
    expect(readShare(env, id)).toMatchObject({ status: "draft" });
    expect(readShare(env, id)!.reason).not.toBe("send_failed");
    expect(logs.some((l) => l.startsWith("portal: share_send=failed recipients=2 | TypeError"))).toBe(true);
  });

  it("a store error while returning a refused send to draft keeps the SMTP outcome: failed with smtp=550 and one share_db line", async () => {
    const id = draft();
    const transport = {
      verify: async () => undefined,
      sendMail: async () => {
        const other = new Database(shareDbPath(env)!);
        other.exec("DROP TABLE shares");
        other.close();
        throw Object.assign(new Error("550 no such user"), { responseCode: 550 });
      },
    };
    const r = await sendShare(env, input(id), deps({ transport }));
    expect(r).toEqual({ status: "failed" });
    expect(logs.filter((l) => l.startsWith("portal: share_send=failed recipients=2 smtp=550"))).toHaveLength(1);
    expect(logs.filter((l) => l.startsWith("portal: share_db=error"))).toHaveLength(1);
    expect(logs.join("\n")).not.toContain("no such user");
  });

  it("a close that throws after delivery changes nothing: the send is still sent", async () => {
    const id = draft();
    const cfg = readTransportConfig(env);
    if (!cfg.ok) throw new Error("config");
    const real = createTransport(cfg.config, { tls: { rejectUnauthorized: false } });
    const transport = {
      verify: real.verify.bind(real),
      sendMail: real.sendMail.bind(real),
      close: () => {
        real.close?.();
        throw new Error("close failed");
      },
    };
    const r = await sendShare(env, input(id), deps({ transport: undefined, makeTransport: () => transport }));
    expect(r.status).toBe("sent");
    expect(readShare(env, id)!.status).toBe("sent");
    expect(fake.messages).toHaveLength(1);
  });

  it("refuses 11 recipients and a subject with CR/LF, sending nothing and keeping the draft", async () => {
    const id = draft();
    const eleven = Array.from({ length: 11 }, (_, i) => `u${i}@reader.invalid`).join(",");
    expect(await sendShare(env, input(id, { recipientsText: eleven }), deps())).toMatchObject({
      status: "invalid",
      field: "recipients",
    });
    expect(await sendShare(env, input(id, { subject: "A\r\nBcc: x@y.com" }), deps())).toMatchObject({
      status: "invalid",
      field: "subject",
    });
    expect(await sendShare(env, input(id, { recipientsText: `${ADDR_A}\r\nBcc: e@x.com` }), deps())).toMatchObject({
      status: "invalid",
      field: "recipients",
    });
    expect(fake.messages).toHaveLength(0);
    expect(readShare(env, id)!.status).toBe("draft");
  });

  it("answers cap on the 11th send of the Warsaw day, counting from Warsaw midnight and not a rolling 24 hours", async () => {
    const id = draft();
    const yesterday = new Date("2026-11-15T22:30:00.000Z"); // 23:30 on the 15th in Warsaw
    for (let i = 0; i < SENDS_PER_DAY; i++) {
      const s = draft("yt-other", yesterday);
      expect(beginSend(env, s, { subject: "S", markdown: "M", recipients: [ADDR_A] }, yesterday, false, 99)).toBe("ok");
    }
    // the previous Warsaw day does not count against today
    expect(await sendShare(env, input(id), deps())).toMatchObject({ status: "sent" });
    const today = new Date("2026-11-15T23:30:00.000Z"); // 00:30 on the 16th in Warsaw
    for (let i = 0; i < SENDS_PER_DAY - 1; i++) {
      const s = draft("yt-other", today);
      beginSend(env, s, { subject: "S", markdown: "M", recipients: [ADDR_A] }, today, false, 99);
    }
    const id2 = draft();
    expect(await sendShare(env, input(id2), deps())).toEqual({ status: "cap" });
    expect(fake.messages).toHaveLength(1);
    expect(readShare(env, id2)!.status).toBe("draft");
  });

  it("two concurrent sends of one draft deliver exactly one mail", async () => {
    const id = draft();
    const [a, b] = await Promise.all([sendShare(env, input(id), deps()), sendShare(env, input(id), deps())]);
    expect([a.status, b.status].sort()).toEqual(["busy", "sent"]);
    expect(fake.messages).toHaveLength(1);
  });

  it("a 550 reply is a certain failure: the row is back to draft and not counted", async () => {
    const id = draft();
    fake.mode.rcptReject = true;
    expect(await sendShare(env, input(id), deps())).toEqual({ status: "failed" });
    expect(logs).toContainEqual(expect.stringMatching(/^portal: share_send=failed recipients=2 smtp=550 \| Error/));
    const row = readShare(env, id)!;
    expect(row.status).toBe("draft");
    expect(row.reason).toBe("send_failed");
    expect(countSendsSince(env, new Date(NOW.getTime() - 86_400_000))).toBe(0);
  });

  it("a lost reply after DATA is uncertain; a second send needs the explicit confirmation", async () => {
    const id = draft();
    fake.mode.dataHang = true;
    expect(await sendShare(env, input(id), deps({}, 400))).toEqual({ status: "uncertain" });
    expect(readShare(env, id)!.status).toBe("uncertain");
    fake.mode.dataHang = false;
    const before = fake.messages.length;
    expect(await sendShare(env, input(id), deps())).toEqual({ status: "busy" });
    expect(fake.messages).toHaveLength(before);
    expect(await sendShare(env, input(id, { confirmUncertain: true }), deps())).toMatchObject({ status: "sent" });
    expect(fake.messages).toHaveLength(before + 1);
  });

  it("missing SMTP configuration names the variables, sends nothing and leaves the row as it was", async () => {
    const id = draft();
    delete env.SMTP_HOST;
    const r = await sendShare(env, input(id), deps({ transport: undefined }));
    expect(r).toEqual({ status: "smtp_unconfigured", names: ["SMTP_HOST"] });
    expect(fake.messages).toHaveLength(0);
    expect(readShare(env, id)!.status).toBe("draft");
  });

  it("an absent share.db is not_found and creates no file; a foreign item or a sent row is refused", async () => {
    expect(await sendShare(env, input(1), deps())).toEqual({ status: "not_found" });
    expect(existsSync(shareDbPath(env)!)).toBe(false);
    const id = draft();
    expect(await sendShare(env, input(id, { itemId: "yt-else" }), deps())).toEqual({ status: "not_found" });
    expect(await sendShare(env, input(id), deps())).toMatchObject({ status: "sent" });
    expect(await sendShare(env, input(id), deps())).toEqual({ status: "closed" });
    expect(fake.messages).toHaveLength(1);
  });

  it("a sending row older than 10 minutes is settled to uncertain, never resent automatically", async () => {
    const id = draft();
    const old = new Date(NOW.getTime() - 11 * 60_000);
    beginSend(env, id, { subject: "S", markdown: "M", recipients: [ADDR_A] }, old, false, 10);
    expect(await sendShare(env, input(id), deps())).toEqual({ status: "busy" });
    expect(readShare(env, id)!.status).toBe("uncertain");
    expect(fake.messages).toHaveLength(0);
  });

  it("log lines carry a count and a word, never an address, subject or body", async () => {
    const id = draft();
    await sendShare(env, input(id), deps());
    fake.mode.rcptReject = true;
    const id2 = draft();
    await sendShare(env, input(id2), deps());
    const text = logs.join("\n");
    expect(text).toMatch(/portal: share_send=sent recipients=2/);
    expect(text).toMatch(/portal: share_send=failed recipients=2/);
    for (const secret of [ADDR_A, ADDR_B, SUBJECT, "zzbody", "zzpass", "zzuser", "reader.invalid"])
      expect(text).not.toContain(secret);
  });
});

describe("saveShareDraft and previewShare", () => {
  it("saves a draft, refuses a closed row and an invalid field, and is not_found without share.db", () => {
    expect(saveShareDraft(env, input(1), deps())).toEqual({ status: "not_found" });
    expect(existsSync(shareDbPath(env)!)).toBe(false);
    const id = draft();
    expect(saveShareDraft(env, input(id), deps())).toEqual({ status: "saved" });
    expect(readShare(env, id)).toMatchObject({
      subject: SUBJECT,
      markdown: BODY,
      recipients: [ADDR_A, ADDR_B],
      edited: true,
    });
    expect(saveShareDraft(env, input(id, { subject: "A\nB" }), deps())).toEqual({ status: "invalid" });
    const sentId = draft();
    beginSend(env, sentId, { subject: "S", markdown: "M", recipients: [ADDR_A] }, NOW, false, 10);
    finishSend(env, sentId, { status: "uncertain" }, NOW);
    expect(saveShareDraft(env, input(sentId), deps())).toEqual({ status: "closed" });
  });

  it("a store error while saving is an error result (not closed) and one share_db line in the journal", () => {
    const id = draft();
    const other = new Database(shareDbPath(env)!);
    other.exec("DROP TABLE shares");
    other.close();
    expect(saveShareDraft(env, input(id), deps())).toEqual({ status: "error" });
    expect(logs.filter((l) => l.startsWith("portal: share_db=error"))).toHaveLength(1);
  });

  it("previews escaped HTML and refuses an invalid subject", () => {
    const base = { subject: "T", markdown: "<script>x</script> **b**", language: "en" as const, source: SOURCE };
    const r = previewShare(base);
    expect(r).toHaveProperty("html");
    expect((r as { html: string }).html).not.toContain("<script>");
    expect(previewShare({ ...base, subject: "" })).toEqual({ status: "invalid" });
  });
});
