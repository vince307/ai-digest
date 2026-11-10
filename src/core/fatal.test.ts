import { describe, expect, it } from "vitest";
import { fatalLine } from "./fatal";

describe("fatalLine", () => {
  it("hides URL userinfo and does not cut the message at 200 chars", () => {
    const long = "x".repeat(300);
    const line = fatalLine(new Error(`connect http://u:s3cret@100.64.1.2:8888 failed ${long}`));
    expect(line).toContain("http://***@100.64.1.2:8888");
    expect(line).not.toContain("s3cret");
    expect(line).toContain(long);
  });

  it("stringifies a non-Error", () => {
    expect(fatalLine("boom http://a:b@h/")).toBe("boom http://***@h/");
  });
});
