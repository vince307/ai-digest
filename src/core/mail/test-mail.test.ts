import { describe, expect, it } from "vitest";
import { composeTestMail } from "./test-mail";

describe("composeTestMail", () => {
  it("has the Polish subject and names the portal as the source", () => {
    const m = composeTestMail("portal");
    expect(m.subject).toBe("AI Digest — mail testowy");
    expect(m.text).toBe("To jest mail testowy AI Digest wysłany z portalu. Na ten adres trafi piątkowy digest.");
  });

  it("names the command line as the source for the CLI", () => {
    expect(composeTestMail("cli").text).toBe(
      "To jest mail testowy AI Digest wysłany z wiersza poleceń. Na ten adres trafi piątkowy digest.",
    );
  });

  it("html part uses the 640 px inline shell and carries the same copy", () => {
    const m = composeTestMail("portal");
    expect(m.html).toContain("max-width:640px");
    expect(m.html).toContain("wysłany z portalu.");
    expect(m.html).toContain("Na ten adres trafi piątkowy digest.");
  });
});
