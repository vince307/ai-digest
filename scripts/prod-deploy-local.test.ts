// prod-deploy-local.sh with ssh and prod-verify replaced by stubs. No network, no Docker (only the rollback path,
// which builds nothing, and the refusals before any build).
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-deploy-local.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
let dir: string;

// The ssh stub answers the unit check from STUB_UNITS and ad-deploy-root from STUB_DEPLOY_RC; it logs every call.
const SSH_STUB = `#!/bin/bash
echo "SSH $*" >>"$STUB_DIR/log"
case "$*" in
  *"systemctl is-active"*) printf '%s\\n' \${STUB_UNITS-inactive inactive inactive inactive} ;;
  *"ad-deploy-root deploy"*) [[ "\${STUB_DEPLOY_RC:-0}" == 0 ]] && printf 'portal=restarted health=healthy\\napp_tag=x\\nresult=deployed\\n'; exit "\${STUB_DEPLOY_RC:-0}" ;;
esac
`;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-deploy-local-test-"));
  writeFileSync(join(dir, "ssh"), SSH_STUB);
  writeFileSync(join(dir, "verify"), '#!/bin/bash\necho "VERIFY $*" >>"$STUB_DIR/log"\nexit "${VERIFY_RC:-0}"\n');
  writeFileSync(join(dir, "key"), "not a key");
  chmodSync(join(dir, "ssh"), 0o755);
  chmodSync(join(dir, "verify"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    timeout: 30_000,
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      STUB_DIR: dir,
      PROD_ROOT_SSH: "root@server.example",
      PROD_ROOT_SSH_KEY: join(dir, "key"),
      PROD_DEPLOY_LOCAL_SSH: join(dir, "ssh"),
      PROD_DEPLOY_LOCAL_VERIFY: join(dir, "verify"),
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  let log = "";
  try {
    log = readFileSync(join(dir, "log"), "utf8");
  } catch {
    // no call was made
  }
  return { code: r.status, out: r.stdout, err: r.stderr, log };
}

describe("prod-deploy-local.sh", () => {
  it.each([[[]], [["deploy"]], [["push", SHA]], [["deploy", "abc"]], [["rollback", SHA, "x"]]])("usage %j exits 2", (args) => {
    const r = run(args as string[]);
    expect(r.code).toBe(2);
    expect(r.log).toBe("");
  });

  it("refuses without a root target or key, naming no value", () => {
    expect(run(["rollback", SHA], { PROD_ROOT_SSH: "" }).code).toBe(2);
    const r = run(["rollback", SHA], { PROD_ROOT_SSH_KEY: join(dir, "missing") });
    expect(r.code).toBe(2);
    expect(r.err).not.toContain(dir);
    expect(r.log).toBe("");
  });

  it("rollback deploys the kept image through ad-deploy-root, then verifies", () => {
    const r = run(["rollback", SHA]);
    if (r.code === 1 && /Friday/.test(r.err)) return; // the real clock is in the Friday window
    expect(r.code).toBe(0);
    expect(r.log).toContain(`ad-deploy-root deploy ${SHA}`);
    expect(r.log).toContain(`VERIFY ${SHA}`);
    expect(r.out).toContain("result=deployed");
  });

  it("stops when a scheduled unit is running, before any deploy", () => {
    const r = run(["rollback", SHA], { STUB_UNITS: "inactive active inactive inactive" });
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("ad-deploy-root");
  });

  it("a unit whose last run failed is idle: the deploy goes on", () => {
    const r = run(["rollback", SHA], { STUB_UNITS: "failed inactive inactive inactive" });
    if (/Friday/.test(r.err)) return;
    expect(r.code).toBe(0);
    expect(r.log).toContain(`ad-deploy-root deploy ${SHA}`);
  });

  it.each(["active", "activating", "deactivating", "reloading"])("refuses as busy when a unit is %s", (word) => {
    const r = run(["rollback", SHA], { STUB_UNITS: `inactive inactive failed ${word}` });
    if (/Friday/.test(r.err)) return;
    expect(r.code).toBe(1);
    expect(r.err).toContain("is running");
    expect(r.err).not.toContain("did not answer");
    expect(r.log).not.toContain("ad-deploy-root");
  });

  it.each([[""], ["inactive inactive inactive"], ["inactive inactive inactive inactive inactive"], ["inactive inactive inactive bogus"]])(
    "refuses without a proper answer (%j), saying the server did not answer",
    (units) => {
      const r = run(["rollback", SHA], { STUB_UNITS: units });
      if (/Friday/.test(r.err)) return;
      expect(r.code).toBe(1);
      expect(r.err).toContain("did not answer");
      expect(r.err).not.toContain("is running");
      expect(r.log).not.toContain("ad-deploy-root");
    },
  );

  it("a failed ad-deploy-root is exit 1 and no verify", () => {
    const r = run(["rollback", SHA], { STUB_DEPLOY_RC: "1" });
    if (/Friday/.test(r.err)) return;
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("VERIFY");
  });

  it("passes the verify exit through", () => {
    const r = run(["rollback", SHA], { VERIFY_RC: "3" });
    if (/Friday/.test(r.err)) return;
    expect(r.code).toBe(3);
  });
});
