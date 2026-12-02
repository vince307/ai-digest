import { describe, expect, it } from "vitest";
import { composeDigestMail } from "./compose";
import { composeListMail } from "./list-mail";

const MD = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n";
const URL = "https://digest.example.test";
const TOKEN = "tok/en+1=";

describe("composeListMail", () => {
  it("carries the owner's subject and body, plus the footer with the page URL in text and HTML", () => {
    const owner = composeDigestMail({ week: "2026-W49", slot: 5, markdown: MD });
    const m = composeListMail({ week: "2026-W49", slot: 5, markdown: MD, publicUrl: URL, unsubscribeToken: TOKEN });
    const page = `${URL}/newsletter/unsubscribe?token=${encodeURIComponent(TOKEN)}`;
    expect(m.subject).toBe(owner.subject);
    expect(m.text.startsWith(owner.text)).toBe(true);
    expect(m.text).toContain("Dostajesz ten mail, bo ten adres zapisano na newsletter AI Digest i zapis potwierdzono. Wypisz się jednym kliknięciem: " + page);
    expect(m.html).toContain(`href="${page}"`);
    expect(m.html).toContain("Wypisz się</a>");
    expect(m.html).toContain("Treść.");
  });

  it("sets the one-click headers with the API URL and the encoded token", () => {
    const m = composeListMail({ week: "2026-W49", slot: 5, markdown: MD, publicUrl: URL, unsubscribeToken: TOKEN });
    expect(m.headers).toEqual({
      "List-Unsubscribe": `<${URL}/api/newsletter/unsubscribe?token=${encodeURIComponent(TOKEN)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});
