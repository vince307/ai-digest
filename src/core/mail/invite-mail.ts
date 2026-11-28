import { htmlShell } from "./compose";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const dateFmt = new Intl.DateTimeFormat("pl-PL", { timeZone: "Europe/Warsaw", day: "numeric", month: "long", year: "numeric" });

/**
 * DESIGN-GAP 3: the kit has no invitation-mail screen, so this copy is proposed here (Polish, plain), pending the
 * maintainer's accept-or-replace: "Zostałeś zaproszony do czytania materiałów w AI Digest. Kliknij link, aby wejść:
 * <link>. Link działa tylko raz i do <data>. Później logujesz się, wpisując swój adres na stronie /login."
 * The mail names no owner address: the guest knows who invited them.
 */
export function composeInviteMail(input: { link: string; expiresAt: string }): { subject: string; text: string; html: string } {
  const until = dateFmt.format(new Date(input.expiresAt));
  const lead = "Zostałeś zaproszony do czytania materiałów w prywatnym portalu AI Digest. Kliknij link, aby wejść:";
  const tail = `Link działa tylko raz i do ${until}. Później logujesz się, wpisując swój adres na stronie /login. Jeśli to nie do Ciebie, zignoruj tę wiadomość.`;
  const link = escapeHtml(input.link);
  const body =
    `<p style="margin:0 0 10px">${lead}</p>\n` +
    `<p style="margin:0 0 10px"><a href="${link}" style="color:#0b57d0;text-decoration:none">${link}</a></p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n`;
  return { subject: "AI Digest — zaproszenie", text: `${lead} ${input.link}. ${tail}`, html: htmlShell(body) };
}
