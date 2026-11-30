import { htmlShell } from "./compose";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The owner's contact inbox: where every tester request goes (a server constant, not configuration). */
export const TESTER_INBOX = "hello@ariom.cloud";

/**
 * DESIGN-GAP 3: the kit has no screen for this mail, so the subject and body are proposed here (Polish, plain),
 * pending the owner's accept-or-replace. The subject is constant; visitor text appears only in the body.
 */
export function composeTesterMail(input: { address: string; note: string }): { subject: string; text: string; html: string } {
  const note = input.note.trim() === "" ? "(brak notatki)" : input.note;
  const lead = "Zgłoszenie do testów AI Digest z formularza na stronie.";
  const reply = "Odpowiedź (Reply-To) trafi do zgłaszającego.";
  const tail =
    "To zgłoszenie nie jest zapisem na newsletter i nie daje dostępu: zaproszenie wysyłasz w portalu, w sekcji /guests.";
  const body =
    `<p style="margin:0 0 10px">${lead}</p>\n` +
    `<p style="margin:0 0 10px"><strong>Adres:</strong> ${escapeHtml(input.address)}</p>\n` +
    `<p style="margin:0 0 10px"><strong>Notatka:</strong></p>\n` +
    `<p style="margin:0 0 10px;white-space:pre-wrap">${escapeHtml(note)}</p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${reply}</p>\n` +
    `<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n`;
  return {
    subject: "AI Digest — zgłoszenie do testów",
    text: `${lead}\n\nAdres: ${input.address}\n\nNotatka:\n${note}\n\n${reply}\n${tail}\n`,
    html: htmlShell(body),
  };
}
