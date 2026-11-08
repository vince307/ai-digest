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
  // docker stub: `run` exits STUB_DOCKER_RUN_EXIT (default 0), every other subcommand STUB_DOCKER_EXIT.
  stub(
    "docker",
    'echo "DOCKER $*" >>"$STUB_LOG"\nif [[ "$1" == run ]]; then exit "${STUB_DOCKER_RUN_EXIT:-0}"; fi\nexit "${STUB_DOCKER_EXIT:-0}"',
  );
  // timeout stub: logs, exits STUB_TIMEOUT_EXIT when set, otherwise drops its two options and execs the rest.
  stub(
    "timeout",
    'echo "TIMEOUT $*" >>"$STUB_LOG"\nif [[ -n "${STUB_TIMEOUT_EXIT:-}" ]]; then exit "$STUB_TIMEOUT_EXIT"; fi\nshift 2\nexec "$@"',
  );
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
    expect(r.out).not.toContain("available from F-01");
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

  describe("probe-transcripts", () => {
    const unescape = (t: string) => t.replace(/\\/g, "");
    const HARDENED =
      "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges";

    it("runs the pinned hardened container for a valid tag with the image present", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"]);
      const err = unescape(r.err);
      expect(r.code).toBe(0);
      expect(r.out.startsWith(`app_tag=${SHA}\n`)).toBe(true);
      expect(err).toContain("DRY: docker image inspect");
      expect(err).toContain(
        `DRY: timeout --kill-after=10 900 docker run --rm --name ad-ops-probe --pull never ${HARDENED} --memory 1g --pids-limit 256 ghcr.io/vince307/ai-digest:${SHA} probe-transcripts\n`,
      );
      for (const bad of [" -v ", "--env-file", " -e ", "--privileged", "--network host"]) {
        expect(err).not.toContain(bad);
      }
    });

    it("passes the container exit code 1 through without a timeout message", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "1" });
      expect(r.code).toBe(1);
      expect(r.err).not.toContain("timed out");
    });

    it.each([
      ["no deploy.env", null],
      ["invalid tag", "APP_TAG=bad;tag\n"],
    ])("exits 1 before docker with %s", (_n, content) => {
      if (content === null) rmSync(join(appDir, "deploy.env"), { force: true });
      else writeEnv(content);
      const r = root(["probe-transcripts"]);
      expect(r.code).toBe(1);
      expect(r.err).toContain("APP_TAG");
      expect(r.err).toContain("deploy/README.md § 6");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER");
    });

    it("exits 1 when the image is not present, without docker run", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_EXIT: "1" });
      expect(r.code).toBe(1);
      expect(r.err).toContain("not present");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER run");
    });

    it("on timeout 124 removes its own container and exits 1", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_TIMEOUT_EXIT: "124" });
      expect(r.code).toBe(1);
      expect(r.err).toContain("timed out after 900 s");
      expect(unescape(r.err)).toContain("DRY: docker rm -f ad-ops-probe");
    });

    it("names an unexpected container exit code and exits 1", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "125" });
      expect(r.code).toBe(1);
      expect(r.err).toContain("125");
    });

    it("rejects arguments with exit 2", () => {
      const r = root(["probe-transcripts", "abc"]);
      expect(r.code).toBe(2);
      expect(r.err).toContain("takes no arguments");
      expect(r.err).not.toContain("defined in F-01");
    });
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
