// prod-verify.sh with AD_OPS_SSH pointed at a stub script (canned stdout and exit code). No network.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-verify.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
let dir: string;
let ssh: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-verify-test-"));
  ssh = join(dir, "ssh-stub");
  writeFileSync(ssh, '#!/bin/bash\nprintf "%s" "$STUB_OUT"\nexit "${STUB_RC:-0}"\n');
  chmodSync(ssh, 0o755);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[], out = "", rc = 0) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, AD_OPS_SSH: ssh, STUB_OUT: out, STUB_RC: String(rc) } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const status = (tag: string, present = "yes") => `app_tag=${tag}\nimage=ghcr.io/vince307/ai-digest\nimage_present=${present}\n`;

describe("prod-verify.sh", () => {
  it("exits 0 when app_tag matches and the image is present", () => {
    expect(run([SHA], status(SHA)).code).toBe(0);
  });
  it("exits 1 on a tag mismatch and reports both values on stderr", () => {
    const r = run([SHA], status(OTHER));
    expect(r.code).toBe(1);
    expect(r.err).toContain(`prod-verify: app_tag=${OTHER} image_present=yes`);
  });
  it("exits 1 when the image is absent", () => {
    const r = run([SHA], status(SHA, "no"));
    expect(r.code).toBe(1);
    expect(r.err).toContain("image_present=no");
  });
  it("exits 1 on a remote failure (rc 1)", () => {
    expect(run([SHA], status(SHA), 1).code).toBe(1);
  });
  it("exits 4 when ssh itself fails (255)", () => {
    expect(run([SHA], "", 255).code).toBe(4);
  });
  it("exits 2 without an argument", () => {
    expect(run([]).code).toBe(2);
  });
  it.each([SHA.slice(0, 39), SHA.toUpperCase(), "main"])("exits 2 for the argument %s", (arg) => {
    expect(run([arg], status(SHA)).code).toBe(2);
  });
  it("exits 2 for an extra argument", () => {
    expect(run([SHA, SHA], status(SHA)).code).toBe(2);
  });
});
