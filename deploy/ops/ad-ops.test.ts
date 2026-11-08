// Forced command `ad-ops` and root script `ad-ops-root`, spawned through /bin/bash (Bash 3.2 on macOS) with stubs.
// No network, Docker or sudo: a stub `sudo`/`logger` records argv, root-script tests run in dry-run mode.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const SHIM = resolve("deploy/ops/ad-ops");
const ROOT = resolve("deploy/ops/ad-ops-root");
const SHA = "0123456789abcdef0123456789abcdef01234567";

let dir: string;
let appDir: string;
let stubBin: string;
let log: string;

function stub(name: string, body: string) {
  writeFileSync(join(stubBin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(stubBin, name), 0o755);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ad-ops-test-"));
  appDir = join(dir, "app");
  stubBin = join(dir, "bin");
  log = join(dir, "stub.log");
  mkdirSync(appDir);
  mkdirSync(stubBin);
  stub("sudo", 'echo "SUDO $*" >>"$STUB_LOG"\nexit "${STUB_EXIT:-0}"');
  stub("logger", 'echo "LOGGER $*" >>"$STUB_LOG"');
  // docker stub: exit code from STUB_DOCKER_EXIT.
  stub("docker", 'echo "DOCKER $*" >>"$STUB_LOG"\nexit "${STUB_DOCKER_EXIT:-0}"');
});
beforeEach(() => writeFileSync(log, ""));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function shim(command: string, env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SHIM], {
    encoding: "utf8",
    env: { PATH: `${stubBin}:${process.env.PATH}`, SSH_ORIGINAL_COMMAND: command, STUB_LOG: log, ...env } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
}

function root(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [ROOT, ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      AD_OPS_DRY_RUN: "1",
      AD_OPS_APP_DIR: appDir,
      AD_OPS_TEST_PATH: stubBin,
      STUB_LOG: log,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("ad-ops shim", () => {
  it.each(["help", "status"])("hands %s to sudo -n on the root script", (cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(0);
    expect(r.log).toContain(`SUDO -n /usr/local/sbin/ad-ops-root ${cmd}`);
  });

  it("passes the sudo exit code through", () => {
    expect(shim("status", { STUB_EXIT: "7" }).code).toBe(7);
  });

  it.each([
    ["semicolon", "status;id"],
    ["command substitution", "status $(id)"],
    ["backtick", "status `id`"],
    ["pipe", "status | cat"],
    ["redirect", "status > /tmp/x"],
    ["glob", "status *"],
    ["tilde", "status ~"],
    ["quote", "status 'x'"],
    ["tab", "status\tx"],
    ["newline", "status\nid"],
    ["empty command", ""],
    ["seven words", "a b c d e f g"],
  ])("rejects %s with exit 2, no sudo, and logs it", (_n, cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.log).not.toContain("SUDO");
    expect(r.log).toContain("LOGGER -t ad-ops");
    expect(r.err).toContain("ad-ops: ");
  });
});

describe("ad-ops-root", () => {
  const writeEnv = (content: string) => writeFileSync(join(appDir, "deploy.env"), content);

  it("help prints the command list, extra args exit 2", () => {
    const r = root(["help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("status");
    expect(r.out).toContain("probe-transcripts");
    expect(root(["help", "x"]).code).toBe(2);
  });

  it("status with a valid tag reports image_present yes, and no when docker fails", () => {
    writeEnv(`APP_TAG=${SHA}\n`);
    const yes = root(["status"]);
    expect(yes.code).toBe(0);
    expect(yes.out).toBe(`app_tag=${SHA}\nimage=ghcr.io/vince307/ai-digest\nimage_present=yes\n`);
    const no = root(["status"], { STUB_DOCKER_EXIT: "1" });
    expect(no.out).toContain("image_present=no");
  });

  it.each([
    ["no file", null, "none"],
    ["no key", "OTHER=1\n", "none"],
    ["bad tag", "APP_TAG=bad;tag\n", "invalid"],
    ["quoted valid tag", `APP_TAG="${SHA}"\n`, SHA],
    ["last line wins", `APP_TAG=${"a".repeat(40)}\nAPP_TAG=${SHA}\n`, SHA],
  ])("status: %s", (_n, content, expected) => {
    if (content === null) rmSync(join(appDir, "deploy.env"), { force: true });
    else writeEnv(content);
    const r = root(["status"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`app_tag=${expected}\n`);
    if (expected === "none" || expected === "invalid") expect(r.out).toContain("image_present=unknown\n");
  });

  it("probe-transcripts is unavailable (1) without args and rejects args (2)", () => {
    const r = root(["probe-transcripts"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("not available until F-01");
    expect(r.out).not.toContain("DRY:");
    expect(root(["probe-transcripts", "abc"]).code).toBe(2);
  });

  it("unknown command and extra args exit 2", () => {
    expect(root(["rm"]).code).toBe(2);
    expect(root(["status", "x"]).code).toBe(2);
    expect(root([]).code).toBe(2);
  });

  it("without dry-run as non-root exits 1", () => {
    const r = root(["help"], { AD_OPS_DRY_RUN: "0" });
    // The suite may itself run as root in some CI containers; then the guard cannot fire.
    if (process.getuid?.() !== 0) {
      expect(r.code).toBe(1);
      expect(r.err).toContain("must run as root");
    }
  });
});
