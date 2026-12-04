import { describe, expect, it } from "vitest";
import { composeDemoLinkMail } from "./demo-mail";

describe("composeDemoLinkMail", () => {
  const link = "https://portal.example.test/login/verify?token=abc_DEF-1";
  const mail = composeDemoLinkMail({ link, ttlMinutes: 15 });

  it("has the Polish subject and names what the demo is, the 15-minute link and where the request came from", () => {
    expect(mail.subject).toBe("AI Digest — link do demo");
    expect(mail.text).toContain("Ktoś (zapewne Ty) poprosił o wejście do demo AI Digest na ten adres.");
    expect(mail.text).toContain("Link działa 15 minut i otwiera podgląd na 7 dni.");
    expect(mail.text).toContain("Jeśli to nie Ty, zignoruj tę wiadomość.");
    expect(mail.text).toContain(link);
  });

  it("takes the minutes from the caller", () => {
    expect(composeDemoLinkMail({ link, ttlMinutes: 30 }).text).toContain("Link działa 30 minut");
  });

  it("html part uses the 640 px inline shell and escapes the link", () => {
    const m = composeDemoLinkMail({ link: "https://p.test/login/verify?token=a&b=1", ttlMinutes: 15 });
    expect(m.html).toContain("max-width:640px");
    expect(m.html).toContain('href="https://p.test/login/verify?token=a&amp;b=1"');
    expect(m.html).not.toContain("token=a&b");
  });

  it("escapes markup smuggled through the link", () => {
    expect(composeDemoLinkMail({ link: 'https://x.test/?a="><script>1</script>', ttlMinutes: 15 }).html).not.toContain("<script>");
  });

  it("is not a list mail: no unsubscribe wording", () => {
    expect(mail.text.toLowerCase()).not.toContain("wypis");
    expect(mail.html.toLowerCase()).not.toContain("unsubscribe");
  });
});
