// prod-reinstall-local.sh against a throwaway git repo, with ssh and prod-verify replaced by stubs. No network, no real
// server: the ssh stub answers each fixed remote command from env and logs every call.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-reinstall-local.sh");
const OTHER = "0123456789abcdef0123456789abcdef01234567";
// Tuesday 12:00 Warsaw: outside every window.
const QUIET = "21200";
let dir: string;
let repo: string;
let sha: string;
let tree: string;

// The fake systemctl answers `is-enabled <unit>...` from TIMER_WORDS, in the order of the script's TIMERS (daily, check,
// friday, backup, manual path, tuesday). A word is a plain answer, `MISSING` (a missing unit: nothing on stdout, exit 1, as
// systemd 255 does for one unit) or `not-found` (the word printed, exit 1). Asked for several units at once it prints one
// line per unit it can name and skips MISSING ones, so a single call for all timers returns fewer lines than timers.
const SYSTEMCTL_STUB = `#!/bin/bash
[[ "$1" == is-enabled ]] || exit 99
shift
read -r -a words <<<"$TIMER_WORDS"
rc=0
for u in "$@"; do
  case "$u" in
    ai-digest-daily.timer) i=0 ;; ai-digest-check.timer) i=1 ;; ai-digest-friday.timer) i=2 ;; ai-digest-backup.timer) i=3 ;;
    ai-digest-manual.path) i=4 ;; ai-digest-tuesday.timer) i=5 ;; *) echo "unexpected unit $u" >&2; exit 99 ;;
  esac
  w="\${words[$i]:-}"
  if [[ "$w" == MISSING ]]; then echo "Failed to get unit file state for $u: No such file or directory" >&2; rc=1
  elif [[ "$w" == not-found ]]; then echo not-found; rc=1
  else echo "$w"; fi
done
exit $rc
`;

// Each remote command is recognised by a fixed fragment. The extract call stores the streamed tar; the timer call
// answers STUB_TIMERS the first time and STUB_TIMERS_AFTER (default the same) the second time.
const SSH_STUB = `#!/bin/bash
cmd="\${*: -1}"
echo "SSH $cmd" >>"$STUB_DIR/log"
case "$cmd" in
  *"systemctl is-active"*) printf '%s\\n' \${STUB_UNITS-inactive inactive inactive inactive inactive inactive inactive} ;;
  *"ad-deploy-root status"*) printf 'app_tag=%s\\nprev_tag=x\\n' "\${STUB_TAG}" ;;
  *"cat /root/ai-digest-deploy/.tree"*) [[ -n "\${STUB_TREE:-}" ]] && printf '%s\\n' "$STUB_TREE"; exit 0 ;;
  *"systemctl is-enabled"*)
    # The remote command is the server's own loop: run it here against the fake systemctl of this dir.
    if [[ -e "$STUB_DIR/timers-seen" ]]; then words="\${STUB_TIMERS_AFTER-\${STUB_TIMERS-enabled enabled enabled enabled enabled disabled}}"
    else words="\${STUB_TIMERS-enabled enabled enabled enabled enabled disabled}"; touch "$STUB_DIR/timers-seen"; fi
    PATH="$STUB_DIR/bin:$PATH" TIMER_WORDS="$words" bash -c "$cmd" ;;
  *"ai-digest-deploy.new"*) cat >"$STUB_DIR/tar"; exit "\${STUB_EXTRACT_RC:-0}" ;;
  *"install-ops.sh"*) printf '%b\\n' "\${STUB_INSTALL_OUT-install-ops: changed: /usr/local/sbin/ai-digest-run\\ninstall-ops: done: 1 change(s)}"; exit "\${STUB_INSTALL_RC:-0}" ;;
  *"> /root/ai-digest-deploy/.tree"*) echo "STAMP $cmd" >>"$STUB_DIR/log" ;;
  *) echo "unexpected" >&2; exit 99 ;;
esac
`;

function git(...args: string[]) {
  const r = spawnSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" },
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stdout.trim();
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-reinstall-local-test-"));
  repo = join(dir, "repo");
  mkdirSync(join(repo, "deploy/ops"), { recursive: true });
  writeFileSync(join(repo, "deploy/ops/install-ops.sh"), "echo installer\n");
  writeFileSync(join(repo, "README.md"), "not deploy\n");
  git("init", "-q", "-b", "main");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  sha = git("rev-parse", "HEAD");
  tree = git("rev-parse", "HEAD:deploy");
  writeFileSync(join(dir, "ssh"), SSH_STUB);
  writeFileSync(join(dir, "verify"), '#!/bin/bash\necho "VERIFY $*" >>"$STUB_DIR/log"\nexit "${VERIFY_RC:-0}"\n');
  writeFileSync(join(dir, "key"), "not a key");
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "systemctl"), SYSTEMCTL_STUB);
  chmodSync(join(dir, "bin", "systemctl"), 0o755);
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
      STUB_TAG: sha,
      PROD_ROOT_SSH: "root@server.example",
      PROD_ROOT_SSH_KEY: join(dir, "key"),
      PROD_REINSTALL_LOCAL_SSH: join(dir, "ssh"),
      PROD_REINSTALL_LOCAL_VERIFY: join(dir, "verify"),
      PROD_REINSTALL_LOCAL_REPO: repo,
      PROD_REINSTALL_LOCAL_MAIN: "main",
      PROD_REINSTALL_LOCAL_NOW: QUIET,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  const log = existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8") : "";
  return { code: r.status, out: r.stdout, err: r.stderr, log };
}

describe("prod-reinstall-local.sh", () => {
  it.each([[[]], [["abc"]], [[OTHER, "x"]], [[OTHER.toUpperCase()]]])("usage %j exits 2 with no ssh call", (args) => {
    const r = run(args as string[]);
    expect(r.code).toBe(2);
    expect(r.log).toBe("");
  });

  it("refuses without a root target or key, naming no value", () => {
    expect(run([sha], { PROD_ROOT_SSH: "" }).code).toBe(2);
    const r = run([sha], { PROD_ROOT_SSH_KEY: join(dir, "missing") });
    expect(r.code).toBe(2);
    expect(r.err).not.toContain(dir);
    expect(r.log).toBe("");
  });

  it("a sha unknown locally is exit 2", () => {
    const r = run([OTHER]);
    expect(r.code).toBe(2);
    expect(r.log).toBe("");
  });

  it("refuses a sha that is not the head of main", () => {
    const old = sha;
    writeFileSync(join(repo, "README.md"), "newer\n");
    git("commit", "-q", "-am", "newer");
    const r = run([old], { STUB_TAG: old });
    expect(r.code).toBe(1);
    expect(r.err).toContain("not the head of");
    expect(r.log).toBe("");
  });

  it.each([
    ["Friday 05:00", "50500"],
    ["Friday 09:14", "50914"],
    ["15 min before backup", "30315"],
    ["just before backup", "30329"],
    ["15 min before daily", "30445"],
    ["15 min before check", "20900"],
    ["Tuesday 05:00", "20500"],
    ["Tuesday 08:59 (inside the Tuesday window)", "20859"],
    ["Tuesday 09:14", "20914"],
    ["just before check", "20914"],
  ])("refuses inside a window (%s)", (_name, now) => {
    const r = run([sha], { PROD_REINSTALL_LOCAL_NOW: now });
    expect(r.code).toBe(1);
    expect(r.err).toContain("window");
    expect(r.log).toBe("");
  });

  it("names the slot of the digest window it refuses in (impl-review)", () => {
    expect(run([sha], { PROD_REINSTALL_LOCAL_NOW: "20600" }).err).toContain("Tuesday 05:00-09:15 window");
    expect(run([sha], { PROD_REINSTALL_LOCAL_NOW: "50600" }).err).toContain("Friday 05:00-09:15 window");
  });

  it.each([
    ["Friday 09:15", "50915"],
    ["Wednesday 08:59", "30859"],
    ["Tuesday 09:15", "20915"],
    ["daily start minute", "30500"],
    ["Thursday 05:30", "40530"],
  ])("goes on outside the windows (%s)", (_name, now) => {
    const r = run([sha], { PROD_REINSTALL_LOCAL_NOW: now });
    expect(r.code).toBe(0);
  });

  it.each(["active", "activating", "deactivating", "reloading"])("refuses as busy when a unit is %s", (word) => {
    const r = run([sha], { STUB_UNITS: `inactive inactive inactive inactive failed inactive ${word}` });
    expect(r.code).toBe(1);
    expect(r.err).toContain("is running");
    expect(r.log).not.toContain("install-ops");
  });

  it.each([[""], ["inactive inactive inactive inactive inactive inactive"], ["inactive inactive inactive inactive inactive inactive inactive inactive"], ["inactive inactive inactive inactive inactive inactive bogus"]])(
    "refuses without a proper unit answer (%j)",
    (units) => {
      const r = run([sha], { STUB_UNITS: units });
      expect(r.code).toBe(1);
      expect(r.err).toContain("did not answer");
      expect(r.log).not.toContain("install-ops");
    },
  );

  it("checks all seven services, the manual run and the Tuesday run included", () => {
    const r = run([sha]);
    expect(r.log).toMatch(
      /is-active ai-digest-daily\.service ai-digest-friday\.service ai-digest-check\.service ai-digest-backup\.service ai-digest-manual\.service ai-digest-tuesday\.service ai-digest-newsletter\.service/,
    );
  });

  it("refuses while production runs another sha: deploy first", () => {
    const r = run([sha], { STUB_TAG: OTHER });
    expect(r.code).toBe(1);
    expect(r.err).toContain("deploy first");
    expect(r.log).not.toContain("install-ops");
  });

  it("an unchanged deploy/ tree installs nothing and verifies", () => {
    const r = run([sha], { STUB_TREE: tree });
    expect(r.code).toBe(0);
    expect(r.out).toContain(`already at ${tree.slice(0, 12)}`);
    expect(r.log).not.toContain("install-ops");
    expect(r.log).not.toContain("ai-digest-deploy.new");
    expect(r.log).toContain(`VERIFY ${sha}`);
  });

  it("installs the sha's deploy/ tree, stamps it, then verifies", () => {
    const r = run([sha], { STUB_TREE: OTHER });
    expect(r.code).toBe(0);
    // The streamed archive holds deploy/ only.
    expect(statSync(join(dir, "tar")).size).toBeGreaterThan(0);
    const list = spawnSync("tar", ["-tf", join(dir, "tar")], { encoding: "utf8" }).stdout;
    expect(list).toContain("deploy/ops/install-ops.sh");
    expect(list).not.toContain("README.md");
    expect(r.log).toMatch(/ai-digest-deploy\.new[\s\S]*install-ops\.sh[\s\S]*STAMP[\s\S]*VERIFY/);
    expect(r.log).toContain(tree);
    expect(r.out).toContain("install-ops: changed: /usr/local/sbin/ai-digest-run");
    expect(r.out).toContain("install-ops: done: 1 change(s)");
    expect(r.out + r.err).not.toContain("server.example");
    expect(r.out + r.err).not.toContain(join(dir, "key"));
  });

  it("a failed extract stops before the installer", () => {
    const r = run([sha], { STUB_EXTRACT_RC: "1" });
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("install-ops");
    expect(r.log).not.toContain("STAMP");
  });

  it.each([
    ["a non-zero installer", { STUB_INSTALL_RC: "1", STUB_INSTALL_OUT: "install-ops: error: x" }],
    ["no done line", { STUB_INSTALL_OUT: "install-ops: changed: x" }],
  ])("%s is exit 1, no stamp, no verify", (_name, env) => {
    const r = run([sha], env);
    expect(r.code).toBe(1);
    expect(r.err).toContain("install-ops");
    expect(r.log).not.toContain("STAMP");
    expect(r.log).not.toContain("VERIFY");
  });

  it("a timer whose enablement changed is exit 1, naming it", () => {
    const r = run([sha], { STUB_TIMERS_AFTER: "enabled disabled enabled enabled enabled disabled" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("ai-digest-check.timer");
    expect(r.log).not.toContain("VERIFY");
  });

  describe("the Tuesday timer word (the only change a reinstall accepts)", () => {
    const FIVE = "enabled enabled enabled enabled enabled";
    it.each([["MISSING"], ["not-found"]])("a server without the Tuesday timer (%s form) goes to disabled: exit 0 with a notice", (form) => {
      const r = run([sha], { STUB_TIMERS: `${FIVE} ${form}`, STUB_TIMERS_AFTER: `${FIVE} disabled` });
      expect(r.code).toBe(0);
      expect(r.out).toContain("ai-digest-tuesday.timer installed (disabled)");
      expect(r.log).toContain("VERIFY");
    });
    it.each([
      ["not-found to enabled", "not-found", "enabled"],
      ["MISSING to enabled", "MISSING", "enabled"],
      ["disabled to enabled", "disabled", "enabled"],
      ["enabled to disabled", "enabled", "disabled"],
      ["disabled to not-found", "disabled", "not-found"],
    ])("%s is refused, naming the Tuesday timer", (_n, before, after) => {
      const r = run([sha], { STUB_TIMERS: `${FIVE} ${before}`, STUB_TIMERS_AFTER: `${FIVE} ${after}` });
      expect(r.code).toBe(1);
      expect(r.err).toContain("ai-digest-tuesday.timer was");
      expect(r.log).not.toContain("VERIFY");
    });
    it("the allowance is for the Tuesday timer only: not-found to disabled on another timer is refused", () => {
      const r = run([sha], { STUB_TIMERS: "enabled enabled enabled MISSING enabled disabled", STUB_TIMERS_AFTER: "enabled enabled enabled disabled enabled disabled" });
      expect(r.code).toBe(1);
      expect(r.err).toContain("ai-digest-backup.timer was not-found, now disabled");
    });
    it("asks each timer on its own (no single is-enabled call for all six)", () => {
      const r = run([sha]);
      expect(r.log).toMatch(/for t in ai-digest-daily\.timer ai-digest-check\.timer ai-digest-friday\.timer ai-digest-backup\.timer ai-digest-manual\.path ai-digest-tuesday\.timer; do/);
      expect(r.log).not.toMatch(/systemctl is-enabled ai-digest-daily\.timer ai-digest-check\.timer/);
    });
  });

  it("a changed portal unit prints the restart notice", () => {
    const r = run([sha], { STUB_INSTALL_OUT: "install-ops: changed: /etc/systemd/system/ai-digest-portal.service\\ninstall-ops: done: 1 change(s)" });
    expect(r.code).toBe(0);
    expect(r.out + r.err).toContain("portal unit changed");
  });

  it("passes the verify exit through", () => {
    expect(run([sha], { VERIFY_RC: "3" }).code).toBe(3);
    rmSync(join(dir, "timers-seen"), { force: true });
    expect(run([sha], { VERIFY_RC: "1" }).code).toBe(1);
  });
});
