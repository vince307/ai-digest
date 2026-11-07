import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveRoot } from "./paths";

describe("resolveRoot", () => {
  it("uses AI_DIGEST_ROOT when set", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "/srv/digest-root" })).toBe("/srv/digest-root");
  });

  it("trims the override and ignores a whitespace-only one", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "  /srv/digest-root \n" })).toBe("/srv/digest-root");
    expect(resolveRoot({ AI_DIGEST_ROOT: "   " })).toBe(resolve(__dirname, "../.."));
  });

  it("resolves a relative override against the working directory", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "some/rel" })).toBe(resolve(process.cwd(), "some/rel"));
  });

  it("defaults to the repo root, independent of the working directory", () => {
    expect(resolveRoot({})).toBe(resolve(__dirname, "../.."));
    expect(resolveRoot({ AI_DIGEST_ROOT: undefined })).toBe(resolve(__dirname, "../.."));
  });
});
