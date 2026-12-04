import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nodemailer from "nodemailer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_SAMPLE_LIMITS, closeDemoDbs, consumeToken, openDemoWriter, requestLink } from "../db/demo";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "../db/editions";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { resetPortalLog } from "../portal/log";
import { sendDemoSample } from "./sample";

const NOW = new Date("2026-12-05T08:00:00.000Z");
const LABEL = "2026-W49-5";
const ADDRESS = "lead.probe@firma.test";
const MD =
  "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n\n## ⚠️ Bez transkryptu\n\n- ukryty film\n\n## ⚠️ Źródła z błędami\n\n- zepsute źródło\n";
const ENV = (root: string) => ({
  AI_DIGEST_ROOT: root,
  SMTP_HOST: "smtp.zz.invalid",
  SMTP_PORT: "587",
  SMTP_USER: "zzuser",
  SMTP_PASS: "zzpass",
  MAIL_FROM: "zzfrom@sender.invalid",
});

let root: string;
let env: Record<string, string | undefined>;
let logged: string[];
let sendMail: ReturnType<typeof vi.fn>;
let transport: MailTransport;
let clock: number;

/** A demo session for `address`: the contact entered once and holds a live session token. */
function session(address = ADDRESS): string {
  const db = openDemoWriter(env);
  const r = requestLink(db, address, new Date(clock));
  if (!r.ok) throw new Error("seed");
  const s = consumeToken(db, r.token, new Date(clock));
  if (s === "invalid") throw new Error("seed");
  return s.sessionToken;
}
function edition(label = LABEL) {
  const s = createEditionStore(openEditionsWriter(root));
  s.saveBuilt(label, `digest/${label}.md`, NOW);
  s.markSent(label, new Date(NOW.getTime() - 3_600_000));
  mkdirSync(join(root, "digest"), { recursive: true });
  writeFileSync(join(root, "digest", `${label}.md`), MD);
}
const run = (token: string, d: Partial<Parameters<typeof sendDemoSample>[0]> = {}) =>
  sendDemoSample({ env, sessionToken: token, now: () => new Date(clock), transport, ...d });
const words = () => logged.filter((l) => l.startsWith("portal: demo_sample="));
const failure = (props: Record<string, unknown>) =>
  Object.assign(new Error("secret reply text lead.probe@firma.test"), props);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "demo-sample-"));
  env = ENV(root);
  clock = NOW.getTime();
  logged = [];
  sendMail = vi.fn(async () => undefined);
  transport = { sendMail } as unknown as MailTransport;
  resetPortalLog();
  for (const m of ["log", "error", "warn", "info"] as const)
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
});
afterEach(() => {
  vi.restoreAllMocks();
  closeDemoDbs();
  closeEditionsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("sendDemoSample", () => {
  it("mails the latest sent edition to the session's address only, with the sample subject, footer and no list headers", async () => {
    edition();
    const token = session();
    expect(await run(token)).toEqual({ result: "sent" });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const m = sendMail.mock.calls[0]![0] as {
      to: string;
      subject: string;
      text: string;
      html: string;
      headers?: unknown;
    };
    expect(m.to).toBe(ADDRESS);
    expect(m.subject.startsWith("[Próbka] AI Digest W49")).toBe(true);
    expect(m.text).not.toContain("Bez transkryptu");
    expect(m.text).not.toContain("Źródła z błędami");
    expect(m.text).toContain("Ta próbka przyszła, bo poprosiłeś o nią w demo AI Digest.");
    expect(m.html).toContain("Nie zapisuje Cię na żadną listę.");
    expect(m.headers).toBeUndefined();
    expect(words()).toEqual(["portal: demo_sample=sent"]);
  });

  it("builds a real RFC 822 message with no List-Unsubscribe header", async () => {
    edition();
    const stream = nodemailer.createTransport({ streamTransport: true, buffer: true });
    const raw: string[] = [];
    const real = {
      sendMail: async (msg: Parameters<MailTransport["sendMail"]>[0]) => {
        const info = (await stream.sendMail(msg)) as { message: Buffer };
        raw.push(info.message.toString("utf8"));
      },
    } as unknown as MailTransport;
    expect(await run(session(), { transport: real })).toEqual({ result: "sent" });
    expect(raw[0]).toMatch(/^Subject: =\?UTF-8\?|^Subject: \[Pr/im);
    expect(raw[0]!.toLowerCase()).not.toContain("list-unsubscribe");
  });

  it("takes the address from the session row, never from anything else: a forged contact id or address cannot redirect it", async () => {
    edition();
    const mine = session();
    session("other.person@firma.test");
    // the only request-derived input is the token; extra fields on the deps object are ignored
    const forged = { address: "victim@firma.test", contactId: 2, to: "victim@firma.test" } as unknown as Partial<
      Parameters<typeof sendDemoSample>[0]
    >;
    await run(mine, forged);
    expect(sendMail.mock.calls.map((c) => (c[0] as { to: string }).to)).toEqual([ADDRESS]);
  });

  it("an ended or unknown session sends nothing", async () => {
    edition();
    session();
    expect(await run("not-a-token")).toEqual({ result: "refused", reason: "session" });
    const db = openDemoWriter(env);
    db.prepare("DELETE FROM contacts").run();
    expect(await run("also-gone")).toEqual({ result: "refused", reason: "session" });
    expect(sendMail).not.toHaveBeenCalled();
    expect(words()).toEqual([
      "portal: demo_sample=refused reason=session",
      "portal: demo_sample=refused reason=session",
    ]);
  });

  it("an absent demo.db is a refused session and creates nothing", async () => {
    edition();
    expect(await run("x")).toEqual({ result: "refused", reason: "session" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("a second sample the same day is capped per contact; the one past the global cap is capped globally", async () => {
    edition();
    const token = session();
    expect(await run(token)).toEqual({ result: "sent" });
    expect(await run(token)).toEqual({ result: "capped", reason: "contact" });
    for (let i = 0; i < DEMO_SAMPLE_LIMITS.global24h - 1; i++)
      expect(await run(session(`p${i}@firma.test`))).toEqual({ result: "sent" });
    expect(await run(session("last@firma.test"))).toEqual({ result: "capped", reason: "global" });
    expect(sendMail).toHaveBeenCalledTimes(DEMO_SAMPLE_LIMITS.global24h);
    expect(words().at(-1)).toBe("portal: demo_sample=capped reason=global");
    clock += 25 * 3_600_000;
    expect(await run(session("fresh@firma.test"))).toEqual({ result: "sent" });
  });

  it("a certain failure does not consume the slot, an uncertain one does", async () => {
    edition();
    const token = session();
    sendMail.mockRejectedValueOnce(failure({ code: "EENVELOPE", responseCode: 550, command: "RCPT TO" }));
    expect(await run(token)).toEqual({ result: "failed" });
    expect(await run(token)).toEqual({ result: "sent" });

    const other = session("other@firma.test");
    sendMail.mockRejectedValueOnce(failure({ code: "ETIMEDOUT" }));
    expect(await run(other)).toEqual({ result: "uncertain" });
    expect(await run(other)).toEqual({ result: "capped", reason: "contact" });
    expect(words()[0]).toMatch(/^portal: demo_sample=failed smtp=550 stage=rcpt/);
    expect(words()[2]).toMatch(/^portal: demo_sample=uncertain stage=conn/);
  });

  it("no edition or an absent editions.db answers none and spends no slot", async () => {
    const token = session();
    expect(await run(token)).toEqual({ result: "none" });
    edition();
    expect(await run(token)).toEqual({ result: "sent" });
  });

  it("a missing digest file or missing SMTP configuration is refused, nothing sent, no slot spent", async () => {
    const e = createEditionStore(openEditionsWriter(root));
    e.saveBuilt(LABEL, `digest/${LABEL}.md`, NOW);
    e.markSent(LABEL, NOW);
    const token = session();
    expect(await run(token)).toEqual({ result: "refused", reason: "file" });
    mkdirSync(join(root, "digest"), { recursive: true });
    writeFileSync(join(root, "digest", `${LABEL}.md`), MD);
    expect(await run(token, { env: { ...env, SMTP_HOST: undefined } })).toEqual({
      result: "refused",
      reason: "config",
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(await run(token)).toEqual({ result: "sent" });
  });

  it("no journal line contains an address or the error text", async () => {
    edition();
    const token = session();
    sendMail.mockRejectedValueOnce(failure({ code: "ETIMEDOUT" }));
    await run(token);
    await run("gone");
    await run(token);
    await run(token);
    expect(logged.join("\n")).not.toContain("@");
    expect(logged.join("\n")).not.toContain("secret reply text");
  });
});
