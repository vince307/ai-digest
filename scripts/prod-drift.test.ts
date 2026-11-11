// prod-drift.sh with AD_OPS_SSH and PROD_DRIFT_GH pointed at stub scripts (canned stdout and exit codes). No network.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-drift.sh");
const HEAD = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
let dir: string;
let ssh: string;
let gh: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-drift-test-"));
  ssh = join(dir, "ssh-stub");
  writeFileSync(ssh, '#!/bin/bash\nprintf "%s" "$STUB_OUT"\nexit "${STUB_RC:-0}"\n');
  gh = join(dir, "gh-stub");
  // `gh api <path> ...`: the status path answers STUB_STATE, the commits/main path answers STUB_HEAD.
  writeFileSync(
    gh,
    '#!/bin/bash\n[[ "${STUB_GH_RC:-0}" != 0 ]] && { echo "gh: HTTP 502" >&2; exit "$STUB_GH_RC"; }\ncase "$2" in\n  */status) printf "%s\\n" "$STUB_STATE" ;;\n  *) printf "%s\\n" "$STUB_HEAD" ;;\nesac\n',
  );
  chmodSync(ssh, 0o755);
  chmodSync(gh, 0o755);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[], o: { tag?: string; head?: string; state?: string; sshRc?: number; ghRc?: number } = {}) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      AD_OPS_SSH: ssh,
      PROD_DRIFT_GH: gh,
      STUB_OUT: `app_tag=${o.tag ?? HEAD}\nimage_present=yes\n`,
      STUB_RC: String(o.sshRc ?? 0),
      STUB_HEAD: o.head ?? HEAD,
      STUB_STATE: o.state ?? "success",
      STUB_GH_RC: String(o.ghRc ?? 0),
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("prod-drift.sh", () => {
  it("exits 0 and says in sync when production runs the head of main", () => {
    const r = run([]);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`prod-drift: in sync ${HEAD}`);
  });
  it("exits 1 on drift and prints both shas and the head's ci-local state", () => {
    const r = run([], { tag: OTHER, state: "pending" });
    expect(r.code).toBe(1);
    expect(r.out).toContain(OTHER);
    expect(r.out).toContain(HEAD);
    expect(r.out).toContain("ci-local: pending");
  });
  it("reports ci-local as none when the head has no such status", () => {
    const r = run([], { tag: OTHER, state: "" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("ci-local: none");
  });
  it("exits 2 for any argument", () => {
    expect(run(["x"]).code).toBe(2);
    expect(run([HEAD]).code).toBe(2);
  });
  it("exits 4 when ssh itself fails (255)", () => {
    expect(run([], { sshRc: 255 }).code).toBe(4);
  });
  it("exits 4 when gh fails", () => {
    expect(run([], { ghRc: 1 }).code).toBe(4);
  });
  it("prints no host or secret-looking text", () => {
    const r = run([], { tag: OTHER });
    expect(r.out + r.err).not.toMatch(/ad-ops|token|password|\d+\.\d+\.\d+\.\d+/i);
  });
});
