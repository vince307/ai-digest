import { describe, expect, it } from "vitest";
import { engineRootInsideE2eDir } from "./e2e-dir";

describe("engineRootInsideE2eDir", () => {
  const ok = { AI_DIGEST_E2E_DIR: "/run/e2e", AI_DIGEST_ENGINE_ROOT: "/run/e2e/root" };

  it("accepts a root strictly inside an absolute dir", () => {
    expect(engineRootInsideE2eDir(ok)).toBe(true);
    expect(engineRootInsideE2eDir({ AI_DIGEST_E2E_DIR: "/run/e2e", AI_DIGEST_ROOT: "/run/e2e/a/b" })).toBe(true);
  });

  it("refuses an empty, missing or relative dir", () => {
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_E2E_DIR: "" })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_E2E_DIR: undefined })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_E2E_DIR: "run/e2e" })).toBe(false);
  });

  it("refuses a missing, relative, equal or outside root", () => {
    expect(engineRootInsideE2eDir({ AI_DIGEST_E2E_DIR: "/run/e2e" })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_ENGINE_ROOT: "root" })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_ENGINE_ROOT: "/run/e2e" })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_ENGINE_ROOT: "/run/other" })).toBe(false);
    expect(engineRootInsideE2eDir({ ...ok, AI_DIGEST_ENGINE_ROOT: "/run/e2e/../other" })).toBe(false);
  });
});
