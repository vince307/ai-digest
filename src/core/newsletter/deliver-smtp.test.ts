import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "../db/editions";
import { closeNewsletterDbs, confirm, openNewsletterWriter, recordSignup } from "../db/newsletter";
import { closeNewsletterSendsDbs } from "../db/newsletter-sends";
import { clearReadOnlyHandles } from "../db/read-only";
import { createTransport } from "../mail/smtp";
import { deliverEdition } from "./deliver";

const NOW = new Date("2026-12-05T08:00:00.000Z");
const MD = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n";
let root: string;
let server: SMTPServer | undefined;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deliver-smtp-"));
});
afterEach(async () => {
  closeNewsletterDbs();
  closeEditionsDbs();
  closeNewsletterSendsDbs();
  clearReadOnlyHandles();
  await new Promise<void>((ok) => (server ? server.close(() => ok()) : ok()));
  server = undefined;
  rmSync(root, { recursive: true, force: true });
});

describe("deliverEdition over a real SMTP exchange", () => {
  it("the received message carries the one-click headers and exactly one recipient", async () => {
    const received: { to: string[]; raw: string }[] = [];
    server = new SMTPServer({
      logger: false,
      authOptional: false,
      onAuth: (_a, _s, cb) => cb(null, { user: "u" }),
      onData(stream, session, cb) {
        const chunks: Buffer[] = [];
        stream.on("data", (c: Buffer) => chunks.push(c));
        stream.on("end", () => {
          received.push({ to: session.envelope.rcptTo.map((r) => r.address), raw: Buffer.concat(chunks).toString("utf8").replace(/\r?\n[ \t]+/g, " ") });
          cb();
        });
      },
    });
    await new Promise<void>((ok) => server!.listen(0, "127.0.0.1", ok));
    const port = (server.server.address() as { port: number }).port;

    const db = openNewsletterWriter({ AI_DIGEST_ROOT: root });
    for (const n of ["a", "b"]) {
      const r = recordSignup(db, `zzsub-${n}@reader.invalid`, NOW);
      if (r.kind !== "mail") throw new Error("seed");
      confirm(db, r.confirmToken, NOW);
    }
    const s = createEditionStore(openEditionsWriter(root));
    s.saveBuilt("2026-W49-5", "digest/2026-W49-5.md", NOW);
    s.markSent("2026-W49-5", new Date(NOW.getTime() - 3_600_000));
    mkdirSync(join(root, "digest"), { recursive: true });
    writeFileSync(join(root, "digest", "2026-W49-5.md"), MD);

    const out: string[] = [];
    const code = await deliverEdition({
      env: { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port), SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "zzfrom@sender.invalid", PORTAL_PUBLIC_URL: "https://digest.example.test" },
      root,
      now: () => NOW,
      sleep: async () => {},
      readFile: (p) => readFileSync(p, "utf8"),
      createTransport: (c) => createTransport(c, { tls: { rejectUnauthorized: false } }),
      out: (l) => out.push(l),
      err: (l) => out.push(l),
    });
    expect(code).toBe(0);
    expect(received).toHaveLength(2);
    for (const m of received) {
      expect(m.to).toHaveLength(1);
      expect(m.raw).toMatch(/^List-Unsubscribe: <https:\/\/digest\.example\.test\/api\/newsletter\/unsubscribe\?token=[^>]+>\r?$/m);
      expect(m.raw).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click\r?$/m);
    }
    expect(received.map((m) => m.to[0])).toEqual(["zzsub-a@reader.invalid", "zzsub-b@reader.invalid"]);
    expect(out.join("\n")).not.toContain("@");
  });
});
