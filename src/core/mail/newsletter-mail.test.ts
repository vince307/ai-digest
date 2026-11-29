import { describe, expect, it } from "vitest";
import { composeConfirmMail } from "./newsletter-mail";

const urls = { confirmUrl: "https://portal.invalid/newsletter/confirm?token=abc_DEF-1", unsubscribeUrl: "https://portal.invalid/newsletter/unsubscribe?token=xyz_789" };

describe("composeConfirmMail", () => {
  it("has the fixed Polish subject and both links in the text and the HTML parts", () => {
    const m = composeConfirmMail(urls);
    expect(m.subject).toBe("AI Digest — potwierdź zapis na digest");
    expect(m.text).toContain(urls.confirmUrl);
    expect(m.text).toContain(urls.unsubscribeUrl);
    expect(m.html).toContain(`href="${urls.confirmUrl}"`);
    expect(m.html).toContain(`href="${urls.unsubscribeUrl}"`);
  });

  it("escapes HTML in the links", () => {
    const m = composeConfirmMail({ ...urls, confirmUrl: 'https://portal.invalid/x?a=1&b="<2>' });
    expect(m.html).toContain("&amp;b=&quot;&lt;2&gt;");
    expect(m.html).not.toContain('b="<2>');
  });

  it.each(["\r", "\n", "\0"])("refuses a link carrying %j", (c) => {
    expect(() => composeConfirmMail({ ...urls, confirmUrl: `${urls.confirmUrl}${c}x` })).toThrow();
    expect(() => composeConfirmMail({ ...urls, unsubscribeUrl: `${urls.unsubscribeUrl}${c}x` })).toThrow();
  });
});
