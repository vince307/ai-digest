// Reads the SMTP sink's mailbox (tests/e2e/support/smtp-sink.ts). Test-only.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const mailDir = () => join(process.env.AI_DIGEST_E2E_DIR ?? "", "mail");
const files = () => {
  try {
    return readdirSync(mailDir())
      .filter((f) => /^\d+\.eml$/.test(f))
      .sort((a, b) => parseInt(a) - parseInt(b));
  } catch {
    return [];
  }
};

/** Take this BEFORE the request that sends a mail. */
export const mailCount = () => files().length;

/** Decoded text of a raw message (quoted-printable and soft line breaks undone). */
function decode(raw: string): string {
  return raw.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/** The login link of the first mail beyond `count`; polls (no fixed sleep) until one arrives or the timeout. */
export async function waitForLinkAfter(count: number, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const list = files();
    if (list.length > count) {
      const text = decode(readFileSync(join(mailDir(), list[count]), "utf8"));
      const m = text.match(/https?:\/\/127\.0\.0\.1:\d+\/login\/verify\?[^\s"<>]*[^\s"<>.]/); // the text part ends the link with a full stop
      if (!m) throw new Error("mailbox: no login link in the mail");
      return m[0];
    }
    if (Date.now() > deadline) throw new Error(`mailbox: no mail beyond ${count} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The decoded text of the first mail beyond `count`; polls (no fixed sleep) until one arrives or the timeout. */
export async function waitForMailAfter(count: number, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const list = files();
    if (list.length > count) return decode(readFileSync(join(mailDir(), list[count]), "utf8"));
    if (Date.now() > deadline) throw new Error(`mailbox: no mail beyond ${count} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The raw (undecoded) first mail beyond `count`, headers included; polls like `waitForMailAfter`. */
export async function waitForRawMailAfter(count: number, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const list = files();
    if (list.length > count) return readFileSync(join(mailDir(), list[count]), "utf8");
    if (Date.now() > deadline) throw new Error(`mailbox: no mail beyond ${count} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The Subject header with RFC 2047 words (Q or B) decoded. */
export const subjectOf = (head: string): string =>
  (head.match(/^Subject: (.*)$/im)?.[1] ?? "").replace(
    /=\?UTF-8\?([QB])\?(.*?)\?=/gi,
    (_m, enc: string, body: string) =>
      enc.toUpperCase() === "B"
        ? Buffer.from(body, "base64").toString("utf8")
        : Buffer.from(
            body
              .replace(/_/g, " ")
              .replace(/=([0-9A-F]{2})/gi, (_x, h: string) => String.fromCharCode(parseInt(h, 16))),
            "latin1",
          ).toString("utf8"),
  );

/** Headers of a raw mail with folded lines joined; the body is not needed. */
export const headers = (raw: string) => raw.split(/\r?\n\r?\n/)[0]!.replace(/\r?\n[ \t]+/g, " ");

/** Raw mails beyond `count` whose To header names `address`. */
export function mailsTo(address: string, count: number): string[] {
  return files()
    .slice(count)
    .map((f) => readFileSync(join(mailDir(), f), "utf8"))
    .filter((raw) => headers(raw).match(/^To: (.*)$/im)?.[1]?.toLowerCase().includes(address.toLowerCase()));
}

/** The link on `path` (default the login link) of the first mail beyond `count` addressed to `address`; polls (no fixed sleep) until it arrives. */
export async function waitForLinkTo(
  address: string,
  count: number,
  timeoutMs = 20_000,
  path = "/login/verify",
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const [raw] = mailsTo(address, count);
    if (raw) {
      const m = decode(raw).match(new RegExp(`https?://127\\.0\\.0\\.1:\\d+${path}\\?[^\\s"<>]*[^\\s"<>.]`));
      if (!m) throw new Error(`mailbox: no ${path} link in the mail`);
      return m[0];
    }
    if (Date.now() > deadline) throw new Error(`mailbox: no mail to the address beyond ${count} within ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
