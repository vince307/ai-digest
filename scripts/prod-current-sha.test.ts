// prod-current-sha.sh with AD_OPS_SSH pointed at a stub script (canned stdout and exit code). No network.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-current-sha.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
let dir: string;
let ssh: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-sha-test-"));
  ssh = join(dir, "ssh-stub");
  writeFileSync(ssh, '#!/bin/bash\nprintf "%s" "$STUB_OUT"\nexit "${STUB_RC:-0}"\n');
  chmodSync(ssh, 0o755);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(out: string, rc: number) {
  const r = spawnSync("/bin/bash", [SCRIPT], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, AD_OPS_SSH: ssh, STUB_OUT: out, STUB_RC: String(rc) } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout };
}

const status = (tag: string) => `app_tag=${tag}\nimage=ghcr.io/vince307/ai-digest\nimage_present=yes\n`;

describe("prod-current-sha.sh", () => {
  it("prints only the sha and exits 0", () => {
    expect(run(status(SHA), 0)).toEqual({ code: 0, out: `${SHA}\n` });
  });
  it("exits 4 when ssh itself fails (255)", () => {
    expect(run("", 255).code).toBe(4);
  });
  it("exits 1 on a remote failure (rc 1)", () => {
    expect(run(status(SHA), 1)).toMatchObject({ code: 1, out: "" });
  });
  it.each(["none", "invalid", "zzzz", SHA.slice(0, 39)])("exits 1 for app_tag=%s", (tag) => {
    expect(run(status(tag), 0)).toMatchObject({ code: 1, out: "" });
  });
  it("exits 1 when the tag line is missing", () => {
    expect(run("image=x\n", 0).code).toBe(1);
  });
});
