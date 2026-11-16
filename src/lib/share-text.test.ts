import { describe, expect, it } from "vitest";
import { withSource } from "./share-text";

describe("withSource", () => {
  const source = { title: "A [b] title", url: "https://example.com/x" };
  it("appends one source line in the share language, with the brackets of the title escaped", () => {
    expect(withSource("Body", source, "en")).toBe("Body\n\nSource: [A \\[b\\] title](https://example.com/x)");
    expect(withSource("Body\n", source, "pl")).toBe("Body\n\nŹródło: [A \\[b\\] title](https://example.com/x)");
  });
});
