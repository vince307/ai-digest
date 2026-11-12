// scripts/audit-prod.sh against a fake `pnpm` on PATH. Offline: nothing here talks to a registry.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/audit-prod.sh");
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "audit-prod-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function fakePnpm(body: string): void {
  writeFileSync(join(dir, "pnpm"), `#!/bin/bash\n${body}\n`);
  chmodSync(join(dir, "pnpm"), 0o755);
}

function run(args: string[] = []): { code: number | null; out: string; err: string } {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const report = (advisories: Record<string, unknown>) =>
  JSON.stringify({ advisories, metadata: { vulnerabilities: { high: 0, critical: 0 } } });

describe("audit-prod.sh", () => {
  it("exits 0 with the ok line when there is no advisory", () => {
    fakePnpm(`echo '${report({})}'`);
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out.trim()).toBe("audit: ok prod high=0 critical=0");
  });

  it("exits 1 and names each high or critical advisory", () => {
    const advisories = {
      "1": { severity: "high", module_name: "left-pad", findings: [{ version: "1.0.0" }], url: "https://example.test/a1" },
      "2": { severity: "critical", module_name: "right-pad", findings: [{ version: "2.0.0" }], url: "https://example.test/a2" },
    };
    fakePnpm(`echo '${report(advisories)}'\nexit 1`);
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain("audit: high left-pad@1.0.0 https://example.test/a1");
    expect(r.out).toContain("audit: critical right-pad@2.0.0 https://example.test/a2");
    expect(r.out).toContain("audit: failed high=1 critical=1");
  });

  it("exits 0 for a moderate-only report", () => {
    fakePnpm(`echo '${report({ "3": { severity: "moderate", module_name: "m", findings: [{ version: "1.0.0" }], url: "u" } })}'`);
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain("audit: ok prod high=0 critical=0");
  });

  it("exits 3 with registry unavailable when pnpm prints nothing and crashes", () => {
    fakePnpm("echo 'ERR_PNPM_AUDIT_BAD_RESPONSE' >&2\nexit 1");
    const r = run();
    expect(r.code).toBe(3);
    expect(r.out).toContain("audit: registry unavailable |");
  });

  it("exits 3 for non-JSON output and for a JSON error object", () => {
    fakePnpm("echo '<html>502 Bad Gateway</html>'");
    expect(run().code).toBe(3);
    fakePnpm(`echo '{"error":{"code":"ERR_PNPM_AUDIT_BAD_RESPONSE"}}'\nexit 1`);
    const r = run();
    expect(r.code).toBe(3);
    expect(r.out).toContain("audit: registry unavailable |");
  });

  it("refuses an argument with usage and exit 2", () => {
    fakePnpm("exit 0");
    const r = run(["--x"]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("usage: audit-prod.sh");
  });
});
