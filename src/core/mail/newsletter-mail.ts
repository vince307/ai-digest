import { htmlShell } from "./compose";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * DESIGN-GAP 5: the kit has no confirmation-mail screen, so this copy is proposed here (Polish, plain), pending the
 * maintainer's accept-or-replace. The mail names no address; it goes only to the address that was typed.
 */
export function composeConfirmMail(input: { confirmUrl: string; unsubscribeUrl: string }): { subject: string; text: string; html: string } {
  for (const url of [input.confirmUrl, input.unsubscribeUrl]) {
    if (/[\r\n\0]/.test(url)) throw new Error("newsletter mail link carries a control character");
  }
  const lead = "Ktoś (mamy nadzieję, że Ty) zapisał ten adres na cotygodniowy digest AI Digest. Aby potwierdzić zapis, kliknij link:";
  const tail = "Link jest ważny 7 dni. Jeśli to nie Ty, zignoruj tę wiadomość: bez potwierdzenia nic nie wyślemy.";
  const unsub = "Rezygnacja z zapisu:";
  const confirm = escapeHtml(input.confirmUrl);
  const out = escapeHtml(input.unsubscribeUrl);
  const body =
    `<p style="margin:0 0 10px">${lead}</p>\n` +
    `<p style="margin:0 0 10px"><a href="${confirm}" style="color:#0b57d0;text-decoration:none">${confirm}</a></p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${unsub} <a href="${out}" style="color:#6b6b6b">${out}</a></p>\n`;
  return {
    subject: "AI Digest — potwierdź zapis na digest",
    text: `${lead} ${input.confirmUrl}\n\n${tail}\n\n${unsub} ${input.unsubscribeUrl}\n`,
    html: htmlShell(body),
  };
}
