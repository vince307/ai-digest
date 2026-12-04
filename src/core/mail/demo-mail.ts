import { htmlShell } from "./compose";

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
