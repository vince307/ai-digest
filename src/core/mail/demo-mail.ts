import type { Slot } from "../digest/edition";
import { composeDigestMail, htmlShell } from "./compose";
import { stripOwnerSections } from "./list-mail";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * The demo link mail. DESIGN-GAP 10: the kit has no screen for it, so the copy is the plan's proposal (Polish, plain):
 * "Ktoś (zapewne Ty) poprosił o wejście do demo AI Digest na ten adres. Link działa 15 minut i otwiera podgląd na 7 dni.
 * Jeśli to nie Ty, zignoruj tę wiadomość." Pending the owner's accept-or-replace (a [human] row).
 */
export function composeDemoLinkMail(input: { link: string; ttlMinutes: number }): { subject: string; text: string; html: string } {
  const lead = "Ktoś (zapewne Ty) poprosił o wejście do demo AI Digest na ten adres.";
  const tail = `Link działa ${input.ttlMinutes} minut i otwiera podgląd na 7 dni. Jeśli to nie Ty, zignoruj tę wiadomość.`;
  const link = escapeHtml(input.link);
  const body =
    `<p style="margin:0 0 10px">${lead}</p>\n` +
    `<p style="margin:0 0 10px"><a href="${link}" style="color:#0b57d0;text-decoration:none">${link}</a></p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n`;
  return {
    subject: "AI Digest — link do demo",
    text: `${lead}\n\n${input.link}\n\n${tail}`,
    html: htmlShell(body),
  };
}

/**
 * The demo sample mail (FR-032): the subscriber edition's subject and body, the owner sections already stripped, a
 * „[Próbka] ” subject prefix and a footer saying why it came. No `List-Unsubscribe`: the address joins no list.
 * DESIGN-GAP 9: prefix and footer are the plan's proposal, pending the owner's accept-or-replace (a [human] row).
 */
export function composeDemoSampleMail(input: { week: string; slot?: Slot; markdown: string }): { subject: string; text: string; html: string } {
  const sentence = "Ta próbka przyszła, bo poprosiłeś o nią w demo AI Digest. Nie zapisuje Cię na żadną listę.";
  const footer = {
    text: sentence,
    html: `<hr style="border:0;border-top:1px solid #ececec;margin:20px 0"><p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${escapeHtml(sentence)}</p>\n`,
  };
  const mail = composeDigestMail({ week: input.week, slot: input.slot, markdown: stripOwnerSections(input.markdown), footer });
  return { ...mail, subject: `[Próbka] ${mail.subject}` };
}
