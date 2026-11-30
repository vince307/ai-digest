import { describe, expect, it } from "vitest";
import { TESTER_INBOX, composeTesterMail } from "./tester-mail";

describe("composeTesterMail", () => {
  it("has a constant subject and names the address and the note in the text", () => {
    const a = composeTesterMail({ address: "ala@example.org", note: "Chcę sprawdzić digest" });
    const b = composeTesterMail({ address: "ola@example.net", note: "" });
    expect(a.subject).toBe("AI Digest — zgłoszenie do testów");
    expect(b.subject).toBe(a.subject);
    expect(a.text).toContain("ala@example.org");
    expect(a.text).toContain("Chcę sprawdzić digest");
    expect(b.text).toContain("(brak notatki)");
    expect(a.text).toContain("/guests");
  });
  it("escapes visitor text in the HTML part", () => {
    const m = composeTesterMail({ address: "a&b@example.org", note: "<script>alert(1)</script> & co" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).toContain("a&amp;b@example.org");
    expect(m.html).toContain("&amp; co");
  });
  it("sends to the owner's contact inbox", () => {
    expect(TESTER_INBOX).toBe("hello@ariom.cloud");
  });
});
