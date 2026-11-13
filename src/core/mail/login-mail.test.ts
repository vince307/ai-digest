import { describe, expect, it } from "vitest";
import { composeLoginMail } from "./login-mail";

describe("composeLoginMail", () => {
  const link = "https://portal.example.test/login/verify?token=abc_DEF-1&next=%2Fx%3Fy%3D1";
  const mail = composeLoginMail({ link, ttlMinutes: 15 });

  it("has the Polish subject and the chosen copy in the text part", () => {
    expect(mail.subject).toBe("AI Digest — link logowania");
    expect(mail.text).toBe(
      `Kliknij link, aby zalogować się do AI Digest: ${link}. Link działa 15 minut i tylko raz. ` +
        "Jeśli to nie Ty prosiłeś o link, zignoruj tę wiadomość.",
    );
  });

  it("html part uses the 640 px inline shell and escapes the link", () => {
    expect(mail.html).toContain("max-width:640px");
    expect(mail.html).toContain('href="https://portal.example.test/login/verify?token=abc_DEF-1&amp;next=%2Fx%3Fy%3D1"');
    expect(mail.html).not.toContain("token=abc_DEF-1&next");
    expect(mail.html).toContain("Link działa 15 minut i tylko raz.");
  });

  it("escapes markup smuggled through the link", () => {
    const evil = composeLoginMail({ link: 'https://x.test/?a="><script>1</script>', ttlMinutes: 15 });
    expect(evil.html).not.toContain("<script>");
  });
});
