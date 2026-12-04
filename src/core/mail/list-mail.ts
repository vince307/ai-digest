import type { Slot } from "../digest/edition";
import { NO_TRANSCRIPT_TITLE, SOURCES_FAILING_TITLE } from "../digest/owner-sections";
import { composeDigestMail } from "./compose";

/**
 * Removes the owner-facing sections (no transcript, failing sources) from a rendered digest: each block that starts with
 * the exact line `## <title>` up to the next `## ` heading or the end. Everything else stays; the render's single
 * blank-line separator and one trailing newline are kept.
 */
export function stripOwnerSections(markdown: string): string {
  const titles = new Set([`## ${NO_TRANSCRIPT_TITLE}`, `## ${SOURCES_FAILING_TITLE}`]);
  const kept: string[] = [];
  let cutting = false;
  for (const line of markdown.split("\n")) {
    if (line.startsWith("## ")) cutting = titles.has(line);
    if (!cutting) kept.push(line);
  }
  const out = kept.join("\n");
  if (out === markdown) return markdown;
  return `${out.replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "")}\n`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The owner's edition for one confirmed subscriber: the same subject and body plus a footer that says why the mail came
 * and how to leave, and the one-click unsubscribe headers (RFC 8058).
 */
export function composeListMail(input: {
  week: string;
  slot?: Slot;
  markdown: string;
  publicUrl: string;
  unsubscribeToken: string;
}): { subject: string; text: string; html: string; headers: Record<string, string> } {
  const token = encodeURIComponent(input.unsubscribeToken);
  const page = `${input.publicUrl}/newsletter/unsubscribe?token=${token}`;
  const api = `${input.publicUrl}/api/newsletter/unsubscribe?token=${token}`;
  // DESIGN-GAP: subscriber footer proposed by the plan (owner accepts it in a [human] row).
  const sentence = "Dostajesz ten mail, bo ten adres zapisano na newsletter AI Digest i zapis potwierdzono. Wypisz się jednym kliknięciem:";
  const footer = {
    text: `${sentence} ${page}`,
    html: `<hr style="border:0;border-top:1px solid #ececec;margin:20px 0"><p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${esc(sentence)} <a href="${esc(page)}" style="color:#0b57d0;text-decoration:none">Wypisz się</a></p>\n`,
  };
  const mail = composeDigestMail({ week: input.week, slot: input.slot, markdown: stripOwnerSections(input.markdown), footer });
  return { ...mail, headers: { "List-Unsubscribe": `<${api}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } };
}
