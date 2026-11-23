import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { crashAccepted, crashMode } from "./e2e-crash";

const good = { AI_DIGEST_E2E_CRASH: "1", AI_DIGEST_E2E_DIR: "/run/e2e", AI_DIGEST_ENGINE_ROOT: "/run/e2e/root" };
const refused: Record<string, Record<string, string | undefined>> = {
  "flag absent": { ...good, AI_DIGEST_E2E_CRASH: undefined },
  "flag 0": { ...good, AI_DIGEST_E2E_CRASH: "0" },
  "dir missing": { ...good, AI_DIGEST_E2E_DIR: undefined },
  "dir empty": { ...good, AI_DIGEST_E2E_DIR: "" },
  "dir relative": { ...good, AI_DIGEST_E2E_DIR: "run/e2e" },
  "root outside": { ...good, AI_DIGEST_ENGINE_ROOT: "/run/other" },
  "root missing": { ...good, AI_DIGEST_ENGINE_ROOT: undefined },
};

describe("crashAccepted", () => {
  it("accepts the flag with a root strictly inside the E2E dir", () => {
    expect(crashAccepted(good)).toBe(true);
  });
  for (const [name, env] of Object.entries(refused)) {
    it(`refuses: ${name}`, () => expect(crashAccepted(env)).toBe(false));
  }
});

describe("crashMode", () => {
  it("follows the header under an accepted env", () => {
    expect(crashMode(good, "server")).toBe("server");
    expect(crashMode(good, "client")).toBe("client");
    expect(crashMode(good, "other")).toBeNull();
    expect(crashMode(good, null)).toBeNull();
    expect(crashMode(good, undefined)).toBeNull();
  });
  for (const [name, env] of Object.entries(refused)) {
    it(`is null for both headers: ${name}`, () => {
      expect(crashMode(env, "server")).toBeNull();
      expect(crashMode(env, "client")).toBeNull();
    });
  }
});

function walk(path: string, out: string[]): void {
  if (statSync(path).isDirectory()) {
    for (const e of readdirSync(path)) {
      if (e === "node_modules") continue;
      walk(join(path, e), out);
    }
  } else out.push(path);
}

describe("AI_DIGEST_E2E_CRASH stays out of the shipped files", () => {
  it("is absent from deploy/, Dockerfile, .env.example and the image smoke", () => {
    const files: string[] = [];
    walk("deploy", files);
    files.push("Dockerfile", ".env.example", "scripts/image-smoke.sh");
    const hits = files.filter((f) => {
      if (f.endsWith("ai-digest-run.test.ts")) return false; // names it only to assert its absence
      return readFileSync(f, "utf8").includes("AI_DIGEST_E2E_CRASH");
    });
    expect(hits).toEqual([]);
  });
});
