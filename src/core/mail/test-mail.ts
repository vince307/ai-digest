import { htmlShell } from "./compose";

/**
 * DESIGN-GAP G3: the kit has no test-mail screen, so this copy is chosen here (Polish, plain): „To jest mail testowy
 * AI Digest wysłany z portalu.” / „… z wiersza poleceń.” + „Na ten adres trafi piątkowy digest.”
 */
export function composeTestMail(source: "portal" | "cli"): { subject: string; text: string; html: string } {
  const lead = `To jest mail testowy AI Digest wysłany z ${source === "portal" ? "portalu" : "wiersza poleceń"}.`;
  const tail = "Na ten adres trafi piątkowy digest.";
  return {
    subject: "AI Digest — mail testowy",
    text: `${lead} ${tail}`,
    html: htmlShell(`<p style="margin:0 0 10px">${lead}</p>\n<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">${tail}</p>\n`),
  };
}
