// Forced command `ad-deploy` and root script `ad-deploy-root`, spawned through /bin/bash (Bash 3.2 on macOS) with stubs.
// No network, Docker, flock or sudo: stubs record argv (and the stdin a `docker login` received); root-script tests
// run in dry-run mode. Mirrors deploy/ops/ad-ops.test.ts.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const SHIM = resolve("deploy/ops/ad-deploy");
const ROOT = resolve("deploy/ops/ad-deploy-root");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OLD = "a".repeat(40);
const IMG = "ghcr.io/vince307/ai-digest";
const TOKEN = "ghs_SecretTokenValue0123456789abcd";
// Stateless installation token (GitHub, rolled out 2026-10-02): ghs_<app id>_<JWT>, ~520 chars, dots and dashes.
const JWT_TOKEN = `ghs_123456_eyJ${"a".repeat(80)}-_x.eyJ${"b".repeat(300)}-Q.${"c".repeat(120)}_-`;
const HARDENED =
  "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges";

let dir: string;
let appDir: string;
let stubBin: string;
let log: string;
let stdinLog: string;
let pulled: string;

function stub(name: string, body: string) {
  writeFileSync(join(stubBin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(stubBin, name), 0o755);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ad-deploy-test-"));
  appDir = join(dir, "app");
  stubBin = join(dir, "bin");
  log = join(dir, "stub.log");
  stdinLog = join(dir, "stdin.log");
  pulled = join(dir, "pulled");
  mkdirSync(appDir);
  mkdirSync(stubBin);
  stub("sudo", 'echo "SUDO $*" >>"$STUB_LOG"\ncat >>"$STUB_STDIN_LOG"\nexit "${STUB_EXIT:-0}"');
  stub("logger", 'echo "LOGGER $*" >>"$STUB_LOG"');
  stub("flock", 'echo "FLOCK $*" >>"$STUB_LOG"\nexit "${STUB_FLOCK_EXIT:-0}"');
  // systemctl stub: is-active prints STUB_PORTAL_ACTIVE (default inactive); try-restart records the deploy.env it saw
  // and exits STUB_RESTART_EXIT.
  stub(
    "systemctl",
    `echo "SYSTEMCTL $*" >>"$STUB_LOG"
case "$1" in
  is-active) echo "\${STUB_PORTAL_ACTIVE:-inactive}"; [[ "\${STUB_PORTAL_ACTIVE:-inactive}" == active ]]; exit $? ;;
  try-restart) echo "ENV_AT_RESTART $(tr '\n' ' ' <"$STUB_APP_ENV")" >>"$STUB_LOG"; exit "\${STUB_RESTART_EXIT:-0}" ;;
esac
exit 0`,
  );
  stub(
    "docker",
    `echo "DOCKER $*" >>"$STUB_LOG"
CFG=""
if [[ "$1" == --config ]]; then CFG="$2"; shift 2; fi
case "$1" in
  login) [[ -d "$CFG" ]] || exit 9; echo "CFGDIR $CFG" >>"$STUB_LOG"; IN="$(cat)"; echo "$IN" >>"$STUB_STDIN_LOG"
    if [[ -n "\${STUB_LOGIN_ERR:-}" ]]; then printf '%s\\n' "\${STUB_LOGIN_ERR//@TOKEN@/$IN}" >&2; fi
    exit "\${STUB_LOGIN_EXIT:-0}" ;;
  logout) exit 0 ;;
  pull) if [[ -n "\${STUB_PULL_ERR:-}" ]]; then printf '%s\\n' "$STUB_PULL_ERR" >&2; fi; touch "$STUB_PULLED"; exit "\${STUB_PULL_EXIT:-0}" ;;
  image)
    case "$2" in
      inspect)
        case "$*" in *Labels*) echo "\${STUB_LABEL:-}"; exit 0 ;; esac
        if [[ "\${STUB_PRESENT:-0}" == 1 || -f "$STUB_PULLED" ]]; then exit 0; else exit 1; fi ;;
      ls) printf '%s' "\${STUB_LS:-}"; exit 0 ;;
      rm) if [[ "\${STUB_RM_EXIT:-0}" != 0 ]]; then echo "Error response: conflict: image is in use" >&2; fi; exit "\${STUB_RM_EXIT:-0}" ;;
    esac ;;
  inspect)
    # health of the portal container: STUB_HEALTH_SEQ is a comma list, one value per call, the last one repeats
    N=0; [[ -f "$STUB_APP_ENV.n" ]] && N="$(cat "$STUB_APP_ENV.n")"
    echo $((N + 1)) >"$STUB_APP_ENV.n"
    IFS=, read -r -a SEQ <<<"\${STUB_HEALTH_SEQ:-healthy}"
    I=$N; ((I >= \${#SEQ[@]})) && I=$((\${#SEQ[@]} - 1))
    echo "DOCKERINSPECT $*" >>"$STUB_LOG"
    printf '%s' "\${SEQ[$I]}"; exit 0 ;;
  run)
    case "$*" in
      *--entrypoint*) if [[ -n "\${STUB_SMOKE1_ERR:-}" ]]; then printf '%s\\n' "$STUB_SMOKE1_ERR" >&2; fi; exit "\${STUB_SMOKE1_EXIT:-0}" ;;
      *) echo "Usage: ai-digest <command>" >&2; exit "\${STUB_SMOKE2_EXIT:-2}" ;;
    esac ;;
esac
exit 0`,
  );
});
beforeEach(() => {
  writeFileSync(log, "");
  writeFileSync(stdinLog, "");
  rmSync(pulled, { force: true });
  rmSync(join(appDir, "deploy.env"), { force: true });
  rmSync(join(appDir, "deploy.env.n"), { force: true });
  rmSync(join(appDir, "deploy-history"), { force: true });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function shim(command: string, input = "", env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SHIM], {
    encoding: "utf8",
    input,
    env: {
      PATH: `${stubBin}:${process.env.PATH}`,
      SSH_ORIGINAL_COMMAND: command,
      STUB_LOG: log,
      STUB_STDIN_LOG: stdinLog,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
}

function root(args: string[], env: Record<string, string> = {}, input = "") {
  const r = spawnSync("/bin/bash", [ROOT, ...args], {
    encoding: "utf8",
    input,
    env: {
      PATH: process.env.PATH,
      AD_DEPLOY_DRY_RUN: "1",
      AD_DEPLOY_APP_DIR: appDir,
      AD_DEPLOY_TEST_PATH: stubBin,
      STUB_LOG: log,
      STUB_STDIN_LOG: stdinLog,
      STUB_PULLED: pulled,
      STUB_APP_ENV: join(appDir, "deploy.env"),
      AD_DEPLOY_PORTAL_SLEEP: "0",
      AD_DEPLOY_PORTAL_TRIES: "3",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
}

const unescape = (t: string) => t.replace(/\\/g, "");
const envPath = () => join(appDir, "deploy.env");
const writeEnv = (content: string) => writeFileSync(envPath(), content);
const readEnv = () => readFileSync(envPath(), "utf8");

describe("ad-deploy shim", () => {
  it("hands `deploy <sha>` to sudo -n on the root script with stdin intact", () => {
    const r = shim(`deploy ${SHA}`, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(r.log).toContain(`SUDO -n /usr/local/sbin/ad-deploy-root deploy ${SHA}`);
    expect(readFileSync(stdinLog, "utf8")).toBe(`${TOKEN}\n`);
  });

  it("hands status to sudo and passes the exit code through", () => {
    const r = shim("status", "", { STUB_EXIT: "7" });
    expect(r.code).toBe(7);
    expect(r.log).toContain("SUDO -n /usr/local/sbin/ad-deploy-root status");
  });

  it.each([
    ["semicolon", "status;id"],
    ["command substitution", "deploy $(id)"],
    ["backtick", "status `id`"],
    ["pipe", "status | cat"],
    ["quote", "status 'x'"],
    ["newline", "status\nid"],
    ["empty command", ""],
    ["three words", "deploy abc def"],
  ])("rejects %s with exit 2, no sudo, and logs it", (_n, cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.log).not.toContain("SUDO");
    expect(r.log).toContain("LOGGER -t ad-deploy");
    expect(r.err).toContain("ad-deploy: ");
  });
});

describe("ad-deploy-root deploy", () => {
  it("pulls an absent image with the token on login stdin only and writes deploy.env", () => {
    writeEnv(`FOO=bar\nAPP_TAG=${OLD}\nBAZ=1\n`);
    const r = root(["deploy", SHA], {}, `${TOKEN}\n`);
    const err = unescape(r.err);
    expect(r.code).toBe(0);
    expect(err).toMatch(/DRY: docker --config \S+ login ghcr\.io -u vince307 --password-stdin\n/);
    expect(readFileSync(stdinLog, "utf8")).toBe(`${TOKEN}\n`);
    expect(err).toMatch(new RegExp(`DRY: docker --config \\S+ pull ${IMG}:${SHA}\\n`));
    expect(err).toMatch(/DRY: docker --config \S+ logout ghcr\.io\n/);
    const cfg = /CFGDIR (\S+)/.exec(r.log)?.[1];
    expect(cfg).toBeTruthy();
    expect(existsSync(cfg as string)).toBe(false);
    // smoke argv pinned in full
    expect(err).toContain(
      `DRY: docker run --rm --pull never --network none ${HARDENED} --memory 512m --entrypoint node -w /app ${IMG}:${SHA} -e `,
    );
    expect(err).toContain(
      `DRY: docker run --rm --pull never --network none ${HARDENED} --memory 512m ${IMG}:${SHA}\n`,
    );
    expect(readEnv()).toBe(`FOO=bar\nBAZ=1\nAPP_TAG=${SHA}\nPREV_TAG=${OLD}\n`);
    expect(r.out).toContain(`app_tag=${SHA}\n`);
    expect(r.out).toContain(`prev_tag=${OLD}\n`);
    expect(r.out).toContain("result=deployed\n");
    expect(existsSync(join(appDir, "deploy.env.tmp"))).toBe(false);
  });

  it("accepts a ~520-char stateless token (dots, dashes) and hands it to login whole", () => {
    expect(JWT_TOKEN.length).toBeGreaterThan(500);
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], {}, `${JWT_TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(readFileSync(stdinLog, "utf8")).toBe(`${JWT_TOKEN}\n`);
    expect(readEnv()).toContain(`APP_TAG=${SHA}\n`);
    expect(r.out + r.err + r.log).not.toContain(JWT_TOKEN);
  });

  it("never prints the token in stdout, stderr (DRY or AUDIT lines) or the stub log", () => {
    const r = root(["deploy", SHA], {}, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(r.out).not.toContain(TOKEN);
    expect(r.err).not.toContain(TOKEN);
    expect(r.err).toContain("AUDIT: deploy " + SHA);
    expect(r.log).not.toContain(TOKEN);
  });

  it("with the image already present does no login or pull and accepts empty stdin", () => {
    const r = root(["deploy", SHA], { STUB_PRESENT: "1" });
    expect(r.code).toBe(0);
    expect(r.log).not.toContain(" login ");
    expect(r.log).not.toContain(" pull ");
    expect(readEnv()).toContain(`APP_TAG=${SHA}\n`);
  });

  it.each([
    ["empty", ""],
    ["malformed", "short token!\n"],
    ["too short", "ghs_short\n"],
    ["over 4096 chars", `${"a".repeat(4097)}\n`],
  ])("image absent and %s token exits 1 before docker login, deploy.env unchanged", (_n, input) => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], {}, input);
    expect(r.code).toBe(1);
    expect(r.log).not.toContain(" login ");
    expect(r.log).not.toContain(" pull ");
    expect(readEnv()).toBe(`APP_TAG=${OLD}\n`);
  });

  it("revision label mismatch exits 1 and leaves deploy.env unchanged", () => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], { STUB_LABEL: "f".repeat(40) }, `${TOKEN}\n`);
    expect(r.code).toBe(1);
    expect(readEnv()).toBe(`APP_TAG=${OLD}\n`);
  });

  it("matching label deploys; absent label prints a note and deploys", () => {
    expect(root(["deploy", SHA], { STUB_LABEL: SHA }, `${TOKEN}\n`).code).toBe(0);
    rmSync(pulled, { force: true });
    const r = root(["deploy", SHA], {}, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(r.out + r.err).toContain("note: revision label absent");
  });

  it.each([
    ["node smoke", { STUB_SMOKE1_EXIT: "1" }],
    ["usage smoke", { STUB_SMOKE2_EXIT: "0" }],
  ])("%s failure exits 1 and leaves deploy.env unchanged", (_n, env) => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], env, `${TOKEN}\n`);
    expect(r.code).toBe(1);
    expect(readEnv()).toBe(`APP_TAG=${OLD}\n`);
  });

  it("exits 1 when the deploy lock is busy, before any docker call", () => {
    const r = root(["deploy", SHA], { STUB_FLOCK_EXIT: "1" }, `${TOKEN}\n`);
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("DOCKER");
  });

  it("a redeploy of the same sha keeps the old PREV_TAG", () => {
    writeEnv(`APP_TAG=${SHA}\nPREV_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], { STUB_PRESENT: "1" });
    expect(r.code).toBe(0);
    expect(readEnv()).toBe(`APP_TAG=${SHA}\nPREV_TAG=${OLD}\n`);
  });

  it("retention removes only tags beyond 3 and never APP_TAG, PREV_TAG or non-sha tags", () => {
    const t = (c: string) => c.repeat(40);
    writeEnv(`APP_TAG=${OLD}\n`);
    const ls = [
      `2026-11-09 10:00:00 +0000 UTC ${SHA}`,
      `2026-11-08 10:00:00 +0000 UTC ${t("b")}`,
      `2026-11-07 10:00:00 +0000 UTC ${t("c")}`,
      `2026-11-06 10:00:00 +0000 UTC ${t("d")}`,
      `2026-11-05 10:00:00 +0000 UTC latest`,
      `2026-01-01 10:00:00 +0000 UTC ${OLD}`,
    ].join("\n");
    const r = root(["deploy", SHA], { STUB_LS: ls + "\n" }, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    const rm = r.log.split("\n").filter((l) => l.startsWith("DOCKER image rm"));
    expect(rm).toEqual([`DOCKER image rm ${IMG}:${t("c")}`, `DOCKER image rm ${IMG}:${t("d")}`]);
    expect(r.log).not.toContain(" -f ");
  });

  it.each([
    ["bad sha", ["deploy", "xyz"]],
    ["uppercase sha", ["deploy", SHA.toUpperCase()]],
    ["missing sha", ["deploy"]],
    ["extra args", ["deploy", SHA, "x"]],
    ["unknown command", ["rm"]],
    ["no command", []],
    ["status with args", ["status", "x"]],
  ])("%s exits 2", (_n, args) => {
    expect(root(args).code).toBe(2);
  });

  it("without dry-run as non-root exits 1", () => {
    const r = root(["help"], { AD_DEPLOY_DRY_RUN: "0" });
    if (process.getuid?.() !== 0) {
      expect(r.code).toBe(1);
      expect(r.err).toContain("must run as root");
    }
  });
});

describe("ad-deploy-root deploy: history of deployed shas", () => {
  const historyPath = () => join(appDir, "deploy-history");
  const history = () =>
    existsSync(historyPath())
      ? readFileSync(historyPath(), "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => l.split(" ")[1])
      : [];

  it("a first deploy appends `<epoch> <sha>` and leaves no tmp file", () => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], {}, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(readFileSync(historyPath(), "utf8")).toMatch(new RegExp(`^[0-9]{1,12} ${SHA}\\n$`));
    expect(existsSync(join(appDir, "deploy-history.tmp"))).toBe(false);
  });

  it("a redeploy of a listed sha appends nothing", () => {
    writeFileSync(historyPath(), `100 ${SHA}\n`);
    writeEnv(`APP_TAG=${SHA}\n`);
    expect(root(["deploy", SHA], { STUB_PRESENT: "1" }).code).toBe(0);
    expect(readFileSync(historyPath(), "utf8")).toBe(`100 ${SHA}\n`);
  });

  it("a rollback to PREV_TAG never becomes the newest sha, also from the installer seed", () => {
    // installer seed: PREV_TAG then APP_TAG, production runs SHA, rollback target OLD
    writeFileSync(historyPath(), `100 ${OLD}\n200 ${SHA}\n`);
    writeEnv(`APP_TAG=${SHA}\nPREV_TAG=${OLD}\n`);
    expect(root(["deploy", OLD], { STUB_PRESENT: "1" }).code).toBe(0);
    expect(history()).toEqual([OLD, SHA]);
    expect(history().at(-1)).toBe(SHA);
  });

  it("a history that cannot be written never aborts the deploy and keeps the old file", () => {
    writeFileSync(historyPath(), `100 ${OLD}\n`);
    writeEnv(`APP_TAG=${OLD}\n`);
    mkdirSync(join(appDir, "deploy-history.tmp"));
    try {
      const r = root(["deploy", SHA], { STUB_PRESENT: "1" });
      expect(r.code).toBe(0);
      expect(r.out).toContain("result=deployed");
      expect(r.err).toContain("warning: deploy-history not updated");
      expect(r.err).toContain("AUDIT: history_failed");
      expect(readFileSync(historyPath(), "utf8")).toBe(`100 ${OLD}\n`);
      expect(readFileSync(join(appDir, "deploy.env"), "utf8")).toContain(`APP_TAG=${SHA}`);
    } finally {
      rmSync(join(appDir, "deploy-history.tmp"), { recursive: true, force: true });
    }
  });

  it("a new forward deploy after a rollback is appended as the newest", () => {
    const NEXT = "b".repeat(40);
    writeFileSync(historyPath(), `100 ${OLD}\n200 ${SHA}\n`);
    writeEnv(`APP_TAG=${OLD}\nPREV_TAG=${SHA}\n`);
    expect(root(["deploy", NEXT], { STUB_PRESENT: "1" }).code).toBe(0);
    expect(history()).toEqual([OLD, SHA, NEXT]);
  });
});

describe("ad-deploy-root deploy: portal", () => {
  const active = { STUB_PORTAL_ACTIVE: "active", STUB_PRESENT: "1" };
  const idx = (log: string, needle: string) => log.split("\n").findIndex((l) => l.includes(needle));

  it("restarts an active portal after write_env and before prune, then reports healthy", () => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], active);
    expect(r.code).toBe(0);
    expect(r.log).toContain("SYSTEMCTL try-restart ai-digest-portal.service");
    expect(r.log).toContain(`ENV_AT_RESTART APP_TAG=${SHA} PREV_TAG=${OLD}`);
    expect(idx(r.log, "SYSTEMCTL try-restart")).toBeLessThan(idx(r.log, "DOCKER image ls"));
    expect(r.out).toContain("portal=restarted health=healthy\n");
    expect(r.out).toContain("result=deployed\n");
  });

  it("polls until the health turns healthy (starting, starting, healthy)", () => {
    const r = root(["deploy", SHA], { ...active, STUB_HEALTH_SEQ: "starting,starting,healthy" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("portal=restarted health=healthy\n");
    expect(r.log.match(/DOCKERINSPECT/g)?.length).toBe(3);
  });

  it.each(["inactive", "failed"])("a portal that is %s is not restarted and not waited for", (st) => {
    const r = root(["deploy", SHA], { STUB_PORTAL_ACTIVE: st, STUB_PRESENT: "1" });
    expect(r.code).toBe(0);
    expect(r.log).not.toContain("try-restart");
    expect(r.log).not.toContain("DOCKERINSPECT");
    expect(r.out).toContain("portal=not-active\n");
  });

  it("a portal that never gets healthy still ends result=deployed (exit 0), with a warning and an audit line", () => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(["deploy", SHA], { ...active, STUB_HEALTH_SEQ: "unhealthy", STUB_LS: `x ${SHA}\nx ${"c".repeat(40)}\nx ${"d".repeat(40)}\nx ${"e".repeat(40)}\n` });
    expect(r.code).toBe(0);
    expect(r.out).toContain("portal=restarted health=unhealthy\n");
    expect(r.err).toContain("warning: portal not healthy after");
    expect(r.err).toMatch(/AUDIT: portal_unhealthy/);
    expect(r.out).toContain(`app_tag=${SHA}\n`);
    expect(r.out).toContain("result=deployed\n");
    expect(readEnv()).toContain(`APP_TAG=${SHA}\n`);
    expect(r.log).toContain("DOCKER image ls");
    expect(r.log).toContain("DOCKER image rm");
  });

  it("a failing try-restart is reported, not fatal", () => {
    const r = root(["deploy", SHA], { ...active, STUB_RESTART_EXIT: "1" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("result=deployed\n");
    expect(r.err).toContain("warning: portal restart failed");
  });

  it("an unreachable systemctl (old host, not installed) is the not-active path", () => {
    const r = root(["deploy", SHA], { STUB_PRESENT: "1" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("portal=not-active\n");
  });
});

describe("ad-deploy-root diagnostics", () => {
  it("a failed login says why, strips the token from the text, exits 1 with reason=login", () => {
    writeEnv(`APP_TAG=${OLD}\n`);
    const r = root(
      ["deploy", SHA],
      { STUB_LOGIN_EXIT: "1", STUB_LOGIN_ERR: "unauthorized: authentication required for @TOKEN@" },
      `${TOKEN}\n`,
    );
    expect(r.code).toBe(1);
    expect(r.err).toContain("registry login failed: unauthorized: authentication required");
    expect(r.out + r.err + r.log).not.toContain(TOKEN);
    expect(r.err).toContain("reason=login");
    expect(readEnv()).toBe(`APP_TAG=${OLD}\n`);
  });

  it("a failed pull names the image and the cause, reason=pull", () => {
    const r = root(["deploy", SHA], { STUB_PULL_EXIT: "1", STUB_PULL_ERR: "manifest unknown" }, `${TOKEN}\n`);
    expect(r.code).toBe(1);
    expect(r.err).toContain(`pull of ${IMG}:${SHA} failed: manifest unknown`);
    expect(r.err).toContain("reason=pull");
  });

  it("a docker-level smoke failure is not reported as better-sqlite3", () => {
    const r = root(
      ["deploy", SHA],
      { STUB_SMOKE1_EXIT: "125", STUB_SMOKE1_ERR: "docker: Error response from daemon: cannot start" },
      `${TOKEN}\n`,
    );
    expect(r.code).toBe(1);
    expect(r.err).toContain("smoke: docker run failed (exit 125)");
    expect(r.err).toContain("Error response from daemon");
    expect(r.err).not.toContain("better-sqlite3 does not load");
    expect(r.err).toContain("reason=smoke-docker");
  });

  it("node's own exit 1 in the smoke keeps the better-sqlite3 message, reason=smoke-node", () => {
    const r = root(["deploy", SHA], { STUB_SMOKE1_EXIT: "1" }, `${TOKEN}\n`);
    expect(r.code).toBe(1);
    expect(r.err).toContain("better-sqlite3 does not load");
    expect(r.err).toContain("reason=smoke-node");
  });

  it.each([
    ["lock", { STUB_FLOCK_EXIT: "1" }, `${TOKEN}\n`],
    ["token", {}, "short token!\n"],
    ["label", { STUB_LABEL: "f".repeat(40) }, `${TOKEN}\n`],
  ])("the closing audit line carries reason=%s", (reason, env, input) => {
    const r = root(["deploy", SHA], env, input);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(new RegExp(`AUDIT: result exit=1 reason=${reason} deploy ${SHA}`));
  });

  it("a successful deploy audits reason=none", () => {
    const r = root(["deploy", SHA], { STUB_PRESENT: "1" });
    expect(r.err).toMatch(/AUDIT: result exit=0 reason=none /);
  });

  it("a failed prune rm warns with the tag and audits prune_failed, exit stays 0", () => {
    const t = (c: string) => c.repeat(40);
    writeEnv(`APP_TAG=${OLD}\n`);
    const ls = [SHA, t("b"), t("c"), t("d")].map((x, i) => `2026-11-0${9 - i} 10:00:00 +0000 UTC ${x}`).join("\n");
    const r = root(["deploy", SHA], { STUB_LS: ls + "\n", STUB_RM_EXIT: "1" }, `${TOKEN}\n`);
    expect(r.code).toBe(0);
    expect(r.err).toContain(`warning: prune: rm ${IMG}:${t("d")} failed: Error response: conflict`);
    expect(r.err).toContain(`AUDIT: prune_failed tag=${t("d")}`);
  });
});

describe("ad-deploy-root status and help", () => {
  it("status prints app_tag, prev_tag and image_present", () => {
    writeEnv(`APP_TAG=${SHA}\nPREV_TAG=${OLD}\n`);
    const r = root(["status"], { STUB_PRESENT: "1" });
    expect(r.code).toBe(0);
    expect(r.out).toContain(`app_tag=${SHA}\n`);
    expect(r.out).toContain(`prev_tag=${OLD}\n`);
    expect(r.out).toContain("image_present=yes\n");
    expect(root(["status"], { STUB_DOCKER_EXIT: "1" }).out).toContain("image_present=no\n");
  });

  it("status without deploy.env reports none", () => {
    const r = root(["status"]);
    expect(r.out).toContain("app_tag=none\n");
    expect(r.out).toContain("image_present=unknown\n");
  });

  it("help lists the commands", () => {
    const r = root(["help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("deploy <sha>");
    expect(r.out).toContain("status");
  });
});
