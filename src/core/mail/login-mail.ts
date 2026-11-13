import { htmlShell } from "./compose";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/**
 * DESIGN-GAP 5: the kit has no login-mail screen, so this copy is chosen here (Polish, plain):
 * "Kliknij link, aby zalogować się do AI Digest: <link>. Link działa 15 minut i tylko raz.
 * Jeśli to nie Ty prosiłeś o link, zignoruj tę wiadomość." Pending the maintainer's accept-or-replace (row 3.8).
 */
export function composeLoginMail(input: { link: string; ttlMinutes: number }): {
  subject: string;
  text: string;
  html: string;
} {
  const tail = `Link działa ${input.ttlMinutes} minut i tylko raz. Jeśli to nie Ty prosiłeś o link, zignoruj tę wiadomość.`;
  const lead = "Kliknij link, aby zalogować się do AI Digest:";
  const link = escapeHtml(input.link);
  const body =
    `<p style="margin:0 0 10px">${lead}</p>\n` +
    `<p style="margin:0 0 10px"><a href="${link}" style="color:#0b57d0;text-decoration:none">${link}</a></p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n`;
  return {
    subject: "AI Digest — link logowania",
    text: `${lead} ${input.link}. ${tail}`,
    html: htmlShell(body),
  };
}
