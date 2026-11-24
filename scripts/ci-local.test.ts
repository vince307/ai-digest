// scripts/ci-local.sh spawned through /bin/bash against a throwaway git repo, with `docker` and `gh` replaced by stubs.
// Offline and hermetic: nothing here talks to Docker, GitHub or the outer repository's .git.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SRC_SCRIPT = resolve("scripts/ci-local.sh");
const SRC_JOBS = resolve("scripts/ci-local");
const SRC_NVMRC = resolve(".nvmrc");
const MISSING_SHA = "f".repeat(40);

const DOCKER_STUB = `#!/bin/bash
echo "$*" >>"$STUB_DIR/docker-calls"
list() { [ -f "$STUB_DIR/$1" ] && cat "$STUB_DIR/$1"; return 0; }
case "$1" in
  info) exit "$(cat "$STUB_DIR/info-rc" 2>/dev/null || echo 0)" ;;
  image)
    if [ "$2" = inspect ] && grep -qxF "$3" "$STUB_DIR/absent-images" 2>/dev/null; then exit 1; fi
    exit 0 ;;
  ps) if [[ "$*" == *label=ad-ci-local* && "$*" != *label=ad-ci-local.run* ]]; then list stale-ids; else list run-ids; fi ;;
  images) list stale-images ;;
  run)
    [ -f "$STUB_DIR/lock-seen" ] || cp "$CI_LOCAL_LOCK/pid" "$STUB_DIR/lock-seen" 2>/dev/null
    if [ -f "$STUB_DIR/run-rc" ]; then exit "$(cat "$STUB_DIR/run-rc")"; fi
    if [[ " $STUB_FAIL_JOBS " == *" ops-check "* && "$*" == *"--name ad-ci-"*"-ops "* ]]; then exit 1; fi
    echo stubid ;;
  buildx) cat >/dev/null; [[ " $STUB_FAIL_JOBS " == *" image "* ]] && exit 1; exit 0 ;;
  exec)
    if [[ "$*" == *"cat > /tmp/ad-ci-job.sh"* ]]; then cat >"$STUB_DIR/job-copy.sh"; exit 0; fi
    if [[ "$*" == *"timeout --kill-after"* ]]; then
      cat >"$STUB_DIR/job-stdin"
      for j in $STUB_FAIL_JOBS; do
        if [[ "$*" == *"-$j timeout"* ]]; then exit 1; fi
      done
      exit 0
    fi
    cat >/dev/null ;;
  *) : ;;
esac
exit 0
`;
const GH_STUB = `#!/bin/bash
echo "$*" >>"$STUB_DIR/gh-calls"
state="" ctx="" desc="" jq="" post=0 endpoint=""
args=("$@")
while [ $# -gt 0 ]; do
  case "$1" in
    -X) [ "$2" = POST ] && post=1; shift ;;
    --jq) jq="$2"; shift ;;
    repos/*) endpoint="$1" ;;
    -f) case "$2" in state=*) state="\${2#state=}" ;; context=*) ctx="\${2#context=}" ;; description=*) desc="\${2#description=}" ;; esac; shift ;;
  esac
  shift
done
if [ "$post" = 1 ]; then
  n="$(cat "$STUB_DIR/refuse-$state" 2>/dev/null || echo 0)"
  if [ "$n" -gt 0 ]; then echo $((n - 1)) >"$STUB_DIR/refuse-$state"; echo "refused" >>"$STUB_DIR/refusals"; echo "gh: HTTP 502 refused $state" >&2; exit 1; fi
  if [ "$state" = pending ] && [ -f "$STUB_DIR/hold-pending" ]; then
    touch "$STUB_DIR/pending-in-flight"; sleep 2; touch "$STUB_DIR/pending-done"
  fi
  echo "\${endpoint##*/}|$state|$ctx|$desc" >>"$STUB_DIR/posts"
  echo "$state|$ctx|$desc" >>"$STUB_DIR/statuses"
  exit 0
fi
if [[ "$endpoint" == "repos/{owner}/{repo}/git/commits/"* ]]; then
  c="\${endpoint##*/}"
  if grep -qxF "$c" "$STUB_DIR/unknown-commits" 2>/dev/null; then echo "gh: Not Found (HTTP 404)" >&2; exit 1; fi
  if grep -qxF "$c" "$STUB_DIR/broken-commits" 2>/dev/null; then
    echo 'Get "https://api.github.com/repos/o/r/git/commits/x": tls: failed to verify certificate: x509: certificate signed by unknown authority' >&2; exit 1
  fi
  echo "$c"; exit 0
fi
prefix="repos/{owner}/{repo}/commits/"
c="\${endpoint#"$prefix"}"
case "$c" in
  */status)
    p="\${c%/status}"
    if [[ "$jq" == *.description* && -f "$STUB_DIR/newest-$p" ]]; then cat "$STUB_DIR/newest-$p"; exit 0; fi
    for kind in green:success red:failure; do
      f="$STUB_DIR/\${kind%%:*}-$p"
      if [ -f "$f" ] && [[ "$jq" == *"\\"$(cat "$f")\\""* ]]; then echo "\${kind##*:}"; fi
    done
    exit 0 ;;
  *)
    # The full commit endpoint carries the diff; GitHub answered invalid JSON for a large merge (2026-11-17).
    echo "invalid character '^' in string escape code" >&2; exit 1 ;;
esac
exit 0
`;

// The space check (scripts/docker-space.sh, tested on its own) is replaced through CI_LOCAL_SPACE: it marks its place
// in the docker call log, keeps the lock record it saw and exits with space-rc (0 by default).
const SPACE_STUB = `#!/bin/bash
echo "SPACE-CHECK $*" >>"$STUB_DIR/docker-calls"
cp "$CI_LOCAL_LOCK/pid" "$STUB_DIR/space-lock-seen" 2>/dev/null
echo "docker-space: free_gb=50 min_gb=10 action=none freed_gb=0"
exit "$(cat "$STUB_DIR/space-rc" 2>/dev/null || echo 0)"
`;

let root: string; // fixture repo (holds a copy of the script)
let stub: string;
let home: string;
let sha: string;

const holders: ChildProcess[] = [];
// A live process whose command line names ci-local.sh (what the lock check looks for); `sleep` is the process.
function liveHolder(name = "ci-local.sh") {
  const child = spawn("/bin/bash", ["-c", 'exec -a "$0" sleep 60', name], { stdio: "ignore" });
  holders.push(child);
  return child.pid!;
}

function git(...args: string[]) {
  // GIT_* from a calling hook (GIT_DIR, GIT_INDEX_FILE) would point the fixture's git at the outer repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_"))) as NodeJS.ProcessEnv;
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, encoding: "utf8", env });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
}

beforeEach(() => {
  const base = mkdtempSync(join(tmpdir(), "ci-local-test-"));
  root = join(base, "repo");
  stub = join(base, "stub");
  home = join(base, "home");
  for (const d of [root, stub, home, join(root, "scripts")]) mkdirSync(d, { recursive: true });
  cpSync(SRC_SCRIPT, join(root, "scripts/ci-local.sh"));
  cpSync(SRC_JOBS, join(root, "scripts/ci-local"), { recursive: true });
  cpSync(SRC_NVMRC, join(root, ".nvmrc"));
  writeFileSync(join(root, "README.md"), "x\n");
  writeFileSync(
    join(root, "scripts/image-smoke.sh"),
    '#!/bin/bash\ndocker run --rm --entrypoint yt-dlp "$1" --version || exit 1\necho "ALL PASSED"\n',
  );
  for (const [name, body] of [["docker", DOCKER_STUB], ["gh", GH_STUB], ["space", SPACE_STUB]] as const) {
    writeFileSync(join(stub, name), body);
    chmodSync(join(stub, name), 0o755);
  }
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  sha = git("rev-parse", "HEAD");
});
afterEach(() => {
  for (const h of holders.splice(0)) h.kill("SIGKILL");
  rmSync(join(root, ".."), { recursive: true, force: true });
});

type Opts = { env?: Record<string, string>; input?: string };
function runEnv(opts: Opts = {}) {
  return {
    PATH: `${stub}:${process.env.PATH}`,
    HOME: home,
    TMPDIR: join(stub, ".."),
    DOCKER: join(stub, "docker"),
    GH: join(stub, "gh"),
    CI_LOCAL_DIR: join(stub, "logs"),
    CI_LOCAL_LOCK: join(stub, "lock"),
    CI_LOCAL_SPACE: join(stub, "space"),
    STUB_DIR: stub,
    STUB_FAIL_JOBS: "",
    ...opts.env,
  } as unknown as NodeJS.ProcessEnv;
}
function run(args: string[], opts: Opts = {}) {
  const r = spawnSync("/bin/bash", [join(root, "scripts/ci-local.sh"), ...args], {
    cwd: root,
    encoding: "utf8",
    input: opts.input,
    env: runEnv(opts),
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const read = (f: string) => (existsSync(join(stub, f)) ? readFileSync(join(stub, f), "utf8") : "");
const calls = () => read("docker-calls").split("\n").filter(Boolean);
const statuses = () => read("statuses").split("\n").filter(Boolean);
const posts = () => read("posts").split("\n").filter(Boolean);
const PENDING_RE =
  /^pending\|ci-local\|running: gate ops-check image e2e \(run [0-9a-f]{12}-\d+, start \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\)$/;
const runId = () => /ad-ci-([0-9a-f]{12}-\d+)-gate/.exec(read("docker-calls"))?.[1] ?? "";

describe("usage and preconditions", () => {
  it.each([
    ["no arguments", []],
    ["an extra argument", ["--no-status", "a", "b"]],
    ["a sha that is not 40 hex", ["--no-status", "abc123"]],
    ["--jobs without --no-status", ["--jobs", "gate", "SHA"]],
    ["an unknown job", ["--no-status", "--jobs", "nope", "SHA"]],
    ["--log without a sha", ["--log"]],
  ])("exits 2 for %s", (_n, args) => {
    const r = run(args.map((a) => (a === "SHA" ? sha : a)));
    expect(r.code).toBe(2);
    expect(read("docker-calls")).toBe("");
  });

  it("exits 2 when the sha is not a commit of the repository", () => {
    expect(run(["--no-status", MISSING_SHA]).code).toBe(2);
  });

  it("exits 3 when Docker does not answer", () => {
    writeFileSync(join(stub, "info-rc"), "1");
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("Docker");
  });
});

describe("lock", () => {
  it("exits 3 when a live process holds the lock", () => {
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), String(liveHolder()));
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("another ad-ci run");
    expect(calls().some((c) => c.startsWith("exec"))).toBe(false);
  });

  it("takes over the lock of a live pid that is not an ad-ci run (a reused pid)", () => {
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), String(liveHolder("not-the-ci")));
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("takes over the lock of a dead holder and releases it afterwards", () => {
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), String(spawnSync("true").pid));
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("writes <pid> <sha> <start> <mode> into the lock, atomically, and the mode follows --no-status", () => {
    expect(run([sha]).code).toBe(0);
    expect(read("lock-seen").trim()).toMatch(new RegExp(`^\\d+ ${sha} \\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\dZ status$`));
    rmSync(join(stub, "lock-seen"));
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(read("lock-seen").trim()).toMatch(/ no-status$/);
  });

  it("refuses a fresh lock directory that has no record yet (its holder may be writing it)", () => {
    mkdirSync(join(stub, "lock"));
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("no record yet");
    expect(existsSync(join(stub, "lock"))).toBe(true);
  });

  it("takes over a lock directory without a record once it is older than a minute", () => {
    mkdirSync(join(stub, "lock"));
    const old = new Date(Date.now() - 10 * 60 * 1000);
    utimesSync(join(stub, "lock"), old, old);
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("never wipes a non-lock directory named as the lock (no pid file, other content)", () => {
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/keep"), "x");
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(3);
    expect(readFileSync(join(stub, "lock/keep"), "utf8")).toBe("x");
  });

  it("defaults to $HOME/.cache/ad-ci-local.lock (not CoiledSpring's ci-local.lock)", () => {
    mkdirSync(join(home, ".cache/ad-ci-local.lock"), { recursive: true });
    writeFileSync(join(home, ".cache/ad-ci-local.lock/pid"), String(liveHolder()));
    const r = run(["--no-status", sha], { env: { CI_LOCAL_LOCK: "" } });
    expect(r.code).toBe(3);
    expect(r.err).toContain("another ad-ci run");
  });
});

describe("dead-run recovery", () => {
  const deadSha = "d".repeat(40);
  const deadStart = "2026-01-01T00:00:00Z";
  let deadPid: number;
  let deadId: string;
  beforeEach(() => {
    deadPid = spawnSync("true").pid;
    deadId = `${deadSha.slice(0, 12)}-${deadPid}`;
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), `${deadPid} ${deadSha} ${deadStart} status\n`);
  });
  const newest = (text: string) => writeFileSync(join(stub, `newest-${deadSha}`), text);
  const pendingOf = (id: string) => `pending running: gate ops-check image (run ${id}, start ${deadStart})`;

  it("posts error: interrupted on the dead run's sha while its pending is still the newest status", () => {
    newest(pendingOf(deadId));
    expect(run([sha]).code).toBe(0);
    const p = posts();
    expect(p[0]).toBe(`${deadSha}|error|ci-local|error: interrupted (run ${deadId}, started ${deadStart})`);
    expect(p[1]).toMatch(new RegExp(`^${sha}\\|pending\\|`));
    expect(p[2]).toMatch(new RegExp(`^${sha}\\|success\\|`));
  });

  it.each([
    ["a success", () => "success gate ops-check image passed (2 min)"],
    ["a pending naming another run", () => pendingOf(`${deadSha.slice(0, 12)}-1`)],
    ["an old-format pending without a run id", () => "pending running: gate ops-check image"],
  ])("leaves the dead sha alone when its newest status is %s", (_n, text) => {
    newest(text());
    expect(run([sha]).code).toBe(0);
    expect(posts().some((l) => l.startsWith(`${deadSha}|`))).toBe(false);
  });

  it("with --no-status names the dead sha and never calls gh", () => {
    newest(pendingOf(deadId));
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(0);
    expect(r.err).toContain(deadSha);
    expect(existsSync(join(stub, "gh-calls"))).toBe(false);
  });

  it("never echoes a start field that is not a UTC timestamp into the status or the terminal", () => {
    const hostile = "2026-01-01T00:00:00Z;$(touch${IFS}pwned)\u001b[2J";
    writeFileSync(join(stub, "lock/pid"), `${deadPid} ${deadSha} ${hostile} status\n`);
    newest(pendingOf(deadId));
    expect(run([sha]).code).toBe(0);
    expect(posts()[0]).toBe(`${deadSha}|error|ci-local|error: interrupted (run ${deadId}, started unknown)`);
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), `${deadPid} ${deadSha} ${hostile} status\n`);
    const n = run(["--no-status", sha]);
    expect(n.err).toContain("started unknown");
    expect(n.err).not.toContain("\u001b");
    expect(existsSync(join(root, "pwned"))).toBe(false);
  });

  it.each([
    ["a negative pid", (s: string) => `-1 ${s} 2026-01-01T00:00:00Z status`],
    ["pid 0", (s: string) => `0 ${s} 2026-01-01T00:00:00Z status`],
    ["garbage", () => "not a record at all"],
  ])("takes over a lock whose record holds %s, without any recovery post", (_n, rec) => {
    writeFileSync(join(stub, "lock/pid"), `${rec(deadSha)}\n`);
    newest(pendingOf(deadId));
    expect(run([sha]).code).toBe(0);
    expect(posts().some((l) => l.startsWith(`${deadSha}|`))).toBe(false);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("retries the recovery post once when GitHub refuses it", () => {
    newest(pendingOf(deadId));
    writeFileSync(join(stub, "refuse-error"), "1");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(0);
    expect(posts()[0]).toBe(`${deadSha}|error|ci-local|error: interrupted (run ${deadId}, started ${deadStart})`);
  });

  it("a --no-status run leaves the dead run in $LOCK.orphan; the next status run recovers it and removes the record", () => {
    newest(pendingOf(deadId));
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(read("lock.orphan").trim()).toBe(`${deadPid} ${deadSha} ${deadStart} status`);
    expect(run([sha]).code).toBe(0);
    expect(posts()[0]).toBe(`${deadSha}|error|ci-local|error: interrupted (run ${deadId}, started ${deadStart})`);
    expect(existsSync(join(stub, "lock.orphan"))).toBe(false);
  });

  it.each([
    ["a negative pid", `-1 ${deadSha} 2026-01-01T00:00:00Z status`],
    ["garbage", "not a record at all"],
  ])("refuses an orphan record holding %s like a hostile lock record", (_n, rec) => {
    newest(pendingOf(deadId));
    writeFileSync(join(stub, "lock.orphan"), `${rec}\n`);
    rmSync(join(stub, "lock"), { recursive: true });
    expect(run([sha]).code).toBe(0);
    expect(posts().some((l) => l.startsWith(`${deadSha}|`))).toBe(false);
  });

  it("only warns (with gh's message) when the recovery post is refused twice, and the run goes on", () => {
    newest(pendingOf(deadId));
    writeFileSync(join(stub, "refuse-error"), "2");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(0);
    expect(r.err).toContain(deadSha);
    expect(r.err).toContain("HTTP 502");
    expect(posts().some((l) => l.startsWith(`${deadSha}|`))).toBe(false);
    expect(statuses()[0]).toMatch(PENDING_RE);
    expect(statuses().at(-1)).toMatch(/^success\|/);
  });
});

describe("--log", () => {
  it("prints the summary, one job's log, and exits 2 when there is none", () => {
    expect(run(["--log", sha]).code).toBe(2);
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(run(["--log", sha]).out).toMatch(/^gate success \d+$/m);
    expect(run(["--log", sha, "gate"]).out).toContain("ad-ci: gate: running");
    expect(run(["--log", sha, "nojob"]).code).toBe(2);
  });
});

describe("job gate", () => {
  it("pulls the runner image node:<.nvmrc>-bookworm only when absent, natively", () => {
    const nvm = readFileSync(join(root, ".nvmrc"), "utf8").trim();
    const image = `node:${nvm}-bookworm`;
    run(["--no-status", "--jobs", "gate", sha]);
    expect(calls().filter((c) => c.startsWith("pull"))).toEqual([]);
    rmSync(join(stub, "docker-calls"));
    writeFileSync(join(stub, "absent-images"), `${image}\n`);
    run(["--no-status", "--jobs", "gate", sha]);
    expect(calls().filter((c) => c.startsWith("pull"))).toEqual([`pull ${image}`]);
  });

  it("copies the job body in, then runs it without stdin under timeout --kill-after=30 1350", () => {
    const r = run(["--no-status", "--jobs", "gate", sha], { input: "SENTINEL" });
    expect(r.code).toBe(0);
    const c = calls();
    const copy = c.findIndex((l) => l.includes("cat > /tmp/ad-ci-job.sh"));
    const go = c.findIndex((l) => l.includes("timeout --kill-after=30 1350 bash /tmp/ad-ci-job.sh"));
    expect(copy).toBeGreaterThan(-1);
    expect(go).toBeGreaterThan(copy);
    expect(read("job-copy.sh")).toBe(readFileSync(join(root, "scripts/ci-local/gate.sh"), "utf8"));
    expect(read("job-stdin")).toBe("");
  });

  it("a failing job exits 1, is summarised as failure, and posts the failure status", () => {
    const r = run([sha], { env: { STUB_FAIL_JOBS: "gate" } });
    expect(r.code).toBe(1);
    expect(run(["--log", sha]).out).toMatch(/^gate failure \d+$/m);
    expect(statuses()).toHaveLength(2);
    expect(statuses()[0]).toMatch(PENDING_RE);
    expect(statuses()[1]).toBe("failure|ci-local|failed: gate (ok: ops-check image e2e)");
  });
});

function commitFile(path: string, body: string) {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), body);
  git("add", "-A");
  git("commit", "-q", "-m", `add ${path}`);
  return git("rev-parse", "HEAD");
}
const platformLines = () => calls().filter((l) => l.includes("--platform"));

describe("jobs ops-check and image", () => {
  it("runs gate, ops-check, image, e2e in that order and summarises all four", () => {
    expect(run(["--no-status", sha]).code).toBe(0);
    const names = run(["--log", sha]).out.split("\n").filter(Boolean).map((l) => l.split(" ")[0]);
    expect(names).toEqual(["gate", "ops-check", "image", "e2e"]);
  });

  it("a failing ops-check still runs image and e2e: exit 1, failed: ops-check (ok: gate image e2e)", () => {
    const r = run([sha], { env: { STUB_FAIL_JOBS: "ops-check" } });
    expect(r.code).toBe(1);
    expect(run(["--log", sha]).out).toMatch(/^image success \d+$/m);
    expect(statuses().at(-1)).toBe("failure|ci-local|failed: ops-check (ok: gate image e2e)");
  });

  it("shellcheck gets exactly the files derived from the commit", () => {
    const s2 = commitFile("scripts/x.sh", "#!/bin/bash\n");
    const s3 = commitFile("src/x.sh", "#!/bin/bash\n");
    run(["--no-status", s3]);
    expect(s2).not.toBe(s3);
    const line = calls().find((l) => l.includes("koalaman/shellcheck:v0.11.0 ")) ?? "";
    const files = line.split("koalaman/shellcheck:v0.11.0 ")[1]?.split(" ");
    expect(files).toEqual(["scripts/ci-local.sh", "scripts/ci-local/e2e.sh", "scripts/ci-local/gate.sh", "scripts/image-smoke.sh", "scripts/x.sh"]);
    expect(line).toMatch(/--rm --name ad-ci-[0-9a-f]{12}-\d+-shellcheck --label ad-ci-local --label ad-ci-local\.run=\S+ -v \S+\/tree:\/mnt:ro -w \/mnt /);
  });

  it("runs actionlint on the tree after shellcheck and before the installer test", () => {
    // The tree is a git archive without .git: actionlint gets the workflow files by name (found by the real run).
    const withWf = commitFile(".github/workflows/x.yml", "name: X\n");
    run(["--no-status", withWf]);
    const all = calls();
    const line = all.find((l) => l.startsWith("run ") && l.includes("rhysd/actionlint:1.7.7")) ?? "";
    expect(line).toMatch(/run --rm --name ad-ci-[0-9a-f]{12}-\d+-actionlint --label ad-ci-local --label ad-ci-local\.run=\S+ -v \S+\/tree:\/repo:ro -w \/repo rhysd\/actionlint:1\.7\.7 \.github\/workflows\/x\.yml$/);
    const at = (needle: string) => all.findIndex((l) => l.includes(needle));
    expect(at("-shellcheck ")).toBeLessThan(at("-actionlint "));
    expect(at("-actionlint ")).toBeLessThan(at("-ops "));
  });

  it("runs the installer test natively in ubuntu:24.04, read-only, under timeout 900", () => {
    run(["--no-status", sha]);
    const line = calls().find((l) => l.includes("-ops ")) ?? "";
    expect(line).toMatch(/-v \S+\/tree:\/src:ro ubuntu:24\.04 timeout --kill-after=30 900 bash \/src\/deploy\/ops\/install-ops\.test\.sh$/);
    expect(line).toContain("--label ad-ci-local ");
    expect(line).not.toContain("--platform");
  });

  it("uses --platform exactly once: on the buildx build of its own image, tree on stdin", () => {
    run(["--no-status", sha]);
    const id = runId();
    expect(platformLines()).toEqual([
      `buildx build --platform linux/amd64 --build-arg AI_DIGEST_BUILD_SHA=${sha} -t ad-ci-app:${id} --load -`,
    ]);
  });

  it("runs the commit's image smoke against its image, reaching docker through PATH", () => {
    run(["--no-status", sha]);
    const id = runId();
    expect(calls()).toContain(`run --rm --entrypoint yt-dlp ad-ci-app:${id} --version`);
    expect(run(["--log", sha, "image"]).out).toContain("ALL PASSED");
  });

  it("the smoke's docker wrapper does not call itself when DOCKER is the bare default `docker`", () => {
    // Real Docker is not needed: a `docker` on PATH (the stub) stands in for the default command.
    const r = run(["--no-status", sha], { env: { DOCKER: "docker" } });
    expect(r.code).toBe(0);
    expect(calls().filter((l) => l.startsWith("run --rm --entrypoint yt-dlp"))).toHaveLength(1);
  });

  it("a failing image build fails the image job only", () => {
    const r = run(["--no-status", sha], { env: { STUB_FAIL_JOBS: "image" } });
    expect(r.code).toBe(1);
    expect(run(["--log", sha]).out).toMatch(/^image failure \d+$/m);
  });

  it("the usage line lists the four jobs", () => {
    expect(run([]).err).toContain('--jobs "gate ops-check image e2e"');
  });

  it("--jobs e2e without --no-status is refused before any Docker call", () => {
    expect(run(["--jobs", "e2e", sha]).code).toBe(2);
    expect(read("docker-calls")).toBe("");
  });

  it("--jobs e2e runs only that job, in node:<.nvmrc>-bookworm, under timeout 900", () => {
    const nvm = readFileSync(join(root, ".nvmrc"), "utf8").trim();
    expect(run(["--no-status", "--jobs", "e2e", sha]).code).toBe(0);
    const c = calls();
    expect(c.some((l) => l.startsWith("run -d --name ad-ci-") && l.includes("-e2e ") && l.endsWith(` node:${nvm}-bookworm sleep infinity`))).toBe(true);
    expect(c.some((l) => l.includes("timeout --kill-after=30 900 bash /tmp/ad-ci-job.sh"))).toBe(true);
    expect(c.some((l) => l.startsWith("buildx") || l.includes("-gate "))).toBe(false);
    expect(read("job-copy.sh")).toBe(readFileSync(join(root, "scripts/ci-local/e2e.sh"), "utf8"));
    expect(run(["--log", sha]).out).toMatch(/^e2e success \d+$/m);
    expect(run(["--log", sha, "e2e"]).out).toContain("ad-ci: e2e: running");
  });

  it("a failing e2e job exits 1 and is summarised as failure", () => {
    const r = run(["--no-status", "--jobs", "e2e", sha], { env: { STUB_FAIL_JOBS: "e2e" } });
    expect(r.code).toBe(1);
    expect(run(["--log", sha]).out).toMatch(/^e2e failure \d+$/m);
  });

  it("--jobs ops-check runs only that job", () => {
    expect(run(["--no-status", "--jobs", "ops-check", sha]).code).toBe(0);
    expect(run(["--log", sha]).out.trim().split("\n")).toHaveLength(1);
    expect(calls().some((l) => l.startsWith("buildx") || l.includes("-gate "))).toBe(false);
  });
});

describe("docker space check", () => {
  it("runs once under the lock, after the stale sweep and before the first job", () => {
    expect(run(["--no-status", sha]).code).toBe(0);
    const c = calls();
    const space = c.findIndex((l) => l.startsWith("SPACE-CHECK"));
    expect(c.filter((l) => l.startsWith("SPACE-CHECK"))).toHaveLength(1);
    expect(space).toBeGreaterThan(c.indexOf("images --filter reference=ad-ci-app:* --format {{.Repository}}:{{.Tag}}"));
    expect(space).toBeLessThan(c.findIndex((l) => l.startsWith("exec") || l.startsWith("run ")));
    expect(read("space-lock-seen").trim()).toMatch(new RegExp(`^\\d+ ${sha} `));
  });

  it("still low after pruning: infrastructure (exit 3), no job runs, the message names the untouched volumes", () => {
    writeFileSync(join(stub, "space-rc"), "1");
    const r = run([sha]);
    expect(r.code).toBe(3);
    expect(r.err).toMatch(/still low.*volumes/);
    expect(calls().some((l) => l.startsWith("exec") || l.startsWith("buildx"))).toBe(false);
    expect(statuses().at(-1)).toMatch(/^error\|ci-local\|error: .*still low/);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("space unknown: a warning, and the run goes on", () => {
    writeFileSync(join(stub, "space-rc"), "3");
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(0);
    expect(r.err).toContain("warning: Docker's free space is unknown");
  });
});

describe("commit status", () => {
  it("posts pending then success with the exact descriptions", () => {
    expect(run([sha]).code).toBe(0);
    const s = statuses();
    expect(s[0]).toMatch(PENDING_RE);
    expect(s[1]).toMatch(/^success\|ci-local\|gate ops-check image e2e passed \(\d+ min\)$/);
    expect(s).toHaveLength(2);
    expect(read("gh-calls")).toContain(`repos/{owner}/{repo}/statuses/${sha}`);
  });

  it("--no-status never invokes gh", () => {
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(existsSync(join(stub, "gh-calls"))).toBe(false);
  });
});

describe("isolation from CoiledSpring's local CI", () => {
  const all = () => {
    run(["--no-status", sha]);
    return calls();
  };

  it("names and labels every container ad-ci-<run>-* with both labels", () => {
    // The image smoke's own bare `docker run --rm` calls are unnamed and found by ancestor at cleanup.
    const creates = all().filter((l) => l.startsWith("run ") && !l.includes(" ad-ci-app:"));
    expect(creates.length).toBeGreaterThan(0);
    for (const l of creates) {
      expect(l).toMatch(/--name ad-ci-[0-9a-f]{12}-\d+-/);
      expect(l).toContain("--label ad-ci-local ");
      expect(l).toMatch(/--label ad-ci-local\.run=[0-9a-f]{12}-\d+/);
    }
  });

  it("sweeps stale objects by label=ad-ci-local and reference=ad-ci-app:* only", () => {
    const c = all();
    expect(c).toContain("ps -aq --filter label=ad-ci-local");
    expect(c).toContain("images --filter reference=ad-ci-app:* --format {{.Repository}}:{{.Tag}}");
  });

  it("cleans up by the run's label, then by ancestor, then rmi of its own image", () => {
    const c = all();
    const id = runId();
    const a = c.indexOf(`ps -aq --filter label=ad-ci-local.run=${id}`);
    const b = c.indexOf(`ps -aq --filter ancestor=ad-ci-app:${id}`);
    const d = c.findIndex((l) => l.startsWith("rmi") && l.includes(`ad-ci-app:${id}`));
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    expect(d).toBeGreaterThan(b);
  });

  it("removes only the ids it listed", () => {
    writeFileSync(join(stub, "stale-ids"), "aaa\nbbb\n");
    writeFileSync(join(stub, "stale-images"), "ad-ci-app:old-1\n");
    const c = all();
    expect(c.filter((l) => l.startsWith("rm "))).toContain("rm -f -v aaa bbb");
    // By reference, never by id: an id shared with another tag (e.g. ai-digest:local) would drop that tag too.
    expect(c).toContain("rmi -f ad-ci-app:old-1");
  });

  it("never touches a CoiledSpring name and never goes privileged, published, compose, push or login", () => {
    const c = all();
    for (const raw of c) {
      const l = raw.replace(/-v \S+:/, "-v HOST:").replaceAll("scripts/ci-local", "scripts/X"); // temp dir is ci-local-test-*; shellcheck gets the script's own path
      expect(l).not.toMatch(/(?<![\w-])ci-local|--privileged|--publish/);
      expect(l).not.toMatch(/(^| )-p /);
      expect(l).not.toMatch(/^(compose|push|login)\b/);
    }
  });

  it("puts no --platform on a run or pull of a shared base image", () => {
    for (const l of all()) {
      if (/^(run|pull)\b/.test(l)) expect(l).not.toContain("--platform");
    }
  });
});

describe("job gate body", () => {
  it("fails when next typegen fails, and never runs tsc", () => {
    const work = join(stub, "work");
    const bin = join(stub, "gatebin");
    mkdirSync(join(work, "node_modules/.bin"), { recursive: true });
    mkdirSync(bin);
    const body = readFileSync(join(root, "scripts/ci-local/gate.sh"), "utf8").replace("cd /work", `cd ${work}`);
    expect(body).not.toContain("cd /work");
    writeFileSync(join(stub, "gate-copy.sh"), body);
    const fake = (path: string, script: string) => {
      writeFileSync(path, `#!/bin/bash\n${script}\n`);
      chmodSync(path, 0o755);
    };
    fake(join(bin, "corepack"), 'echo "corepack $*" >>"$STUB_DIR/tool-calls"');
    fake(join(bin, "pnpm"), 'echo "pnpm $*" >>"$STUB_DIR/tool-calls"\n[[ "$*" == *"next typegen"* ]] && exit 1\nexit 0');
    mkdirSync(join(work, "scripts"), { recursive: true });
    fake(join(work, "scripts/audit-prod.sh"), "exit 0");
    fake(join(work, "node_modules/.bin/vitest"), 'echo "vitest $*" >>"$STUB_DIR/tool-calls"');
    const r = spawnSync("/bin/bash", [join(stub, "gate-copy.sh")], {
      cwd: stub,
      encoding: "utf8",
      env: { ...runEnv(), PATH: `${bin}:${process.env.PATH}` } as NodeJS.ProcessEnv,
    });
    expect(r.status).not.toBe(0);
    const recorded = read("tool-calls");
    expect(recorded).toContain("next typegen");
    expect(recorded).not.toContain("tsc");
    expect(recorded).not.toContain("vitest");
  });

  // Runs the gate body with a fake pnpm and a fake scripts/audit-prod.sh; `failing` names the call that exits 1.
  const runGate = (failing: "none" | "format:check" | "audit") => {
    const work = join(stub, "work");
    const bin = join(stub, "gatebin");
    mkdirSync(join(work, "node_modules/.bin"), { recursive: true });
    mkdirSync(join(work, "scripts"), { recursive: true });
    mkdirSync(bin);
    const body = readFileSync(join(root, "scripts/ci-local/gate.sh"), "utf8").replace("cd /work", `cd ${work}`);
    writeFileSync(join(stub, "gate-copy.sh"), body);
    const fake = (path: string, script: string) => {
      writeFileSync(path, `#!/bin/bash\n${script}\n`);
      chmodSync(path, 0o755);
    };
    fake(join(bin, "corepack"), 'echo "corepack $*" >>"$STUB_DIR/tool-calls"');
    fake(join(bin, "pnpm"), `echo "pnpm $*" >>"$STUB_DIR/tool-calls"\n[[ "$*" == *"format:check"* && "${failing}" == format:check ]] && exit 1\nexit 0`);
    fake(join(work, "scripts/audit-prod.sh"), `echo "audit-prod" >>"$STUB_DIR/tool-calls"\n[[ "${failing}" == audit ]] && exit 1\nexit 0`);
    fake(join(work, "node_modules/.bin/vitest"), 'echo "vitest $*" >>"$STUB_DIR/tool-calls"');
    return spawnSync("/bin/bash", [join(stub, "gate-copy.sh")], {
      cwd: stub,
      encoding: "utf8",
      env: { ...runEnv(), PATH: `${bin}:${process.env.PATH}` } as NodeJS.ProcessEnv,
    });
  };

  it("runs the format check and the production audit between lint and typegen, in that order", () => {
    const r = runGate("none");
    expect(r.status).toBe(0);
    const markers = r.stdout.split("\n").filter((l) => l.startsWith("::: "));
    const at = (m: string) => markers.indexOf(m);
    expect(at("::: pnpm lint")).toBeGreaterThanOrEqual(0);
    expect(at("::: pnpm format:check")).toBe(at("::: pnpm lint") + 1);
    expect(at("::: audit")).toBe(at("::: pnpm format:check") + 1);
    expect(at("::: typegen")).toBe(at("::: audit") + 1);
    expect(read("tool-calls")).toContain("audit-prod");
  });

  it("fails the job on a failing format check and never reaches the audit or typegen", () => {
    const r = runGate("format:check");
    expect(r.status).not.toBe(0);
    const recorded = read("tool-calls");
    expect(recorded).not.toContain("audit-prod");
    expect(recorded).not.toContain("next typegen");
  });

  it("fails the job on a failing audit and never reaches typegen", () => {
    const r = runGate("audit");
    expect(r.status).not.toBe(0);
    expect(read("tool-calls")).not.toContain("next typegen");
  });
});

describe("status hardening", () => {
  const noDocker = () => read("docker-calls");

  it("exits 2 without any Docker call when GitHub does not know the commit", () => {
    writeFileSync(join(stub, "unknown-commits"), `${sha}\n`);
    const r = run([sha]);
    expect(r.code).toBe(2);
    expect(r.err).toContain("push it first");
    expect(noDocker()).toBe("");
    expect(statuses()).toEqual([]);
  });

  it("exits 3 with gh's own message when GitHub cannot be asked (not 'push it first')", () => {
    writeFileSync(join(stub, "broken-commits"), `${sha}\n`);
    const r = run([sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("x509: certificate signed by unknown authority");
    expect(r.err).not.toContain("push it first");
    expect(read("docker-calls")).toBe("");
    expect(statuses()).toEqual([]);
  });

  it("posts error: <reason> once when Docker does not answer in status mode, before any pending", () => {
    writeFileSync(join(stub, "info-rc"), "1");
    const r = run([sha]);
    expect(r.code).toBe(3);
    expect(posts()).toEqual([`${sha}|error|ci-local|error: local Docker does not answer (start Docker Desktop)`]);
  });

  it("never turns a green commit red: no error post when the sha's newest status is already success", () => {
    // A second commit: a root commit's parent list is itself, and the reuse path would answer first.
    writeFileSync(join(root, "README.md"), "y\n");
    git("commit", "-q", "-am", "second");
    sha = git("rev-parse", "HEAD");
    writeFileSync(join(stub, "info-rc"), "1");
    writeFileSync(join(stub, `green-${sha}`), "ci-local");
    const r = run([sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("local Docker does not answer");
    expect(posts()).toEqual([]);
  });

  it("a live ci-local.sh holder of another sha gets an error post; of the same sha none", () => {
    const pid = liveHolder();
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), `${pid} ${"e".repeat(40)} 2026-01-01T00:00:00Z status\n`);
    expect(run([sha]).code).toBe(3);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]).toMatch(new RegExp(`^${sha}\\|error\\|ci-local\\|error: another ad-ci run`));
    rmSync(join(stub, "posts"));
    writeFileSync(join(stub, "lock/pid"), `${pid} ${sha} 2026-01-01T00:00:00Z status\n`);
    expect(run([sha]).code).toBe(3);
    expect(posts()).toEqual([]);
  });

  it("does not ask GitHub about the commit with --no-status", () => {
    writeFileSync(join(stub, "unknown-commits"), `${sha}\n`);
    expect(run(["--no-status", sha]).code).toBe(0);
  });

  it("posts error: <reason> (at most 140 chars) when the run dies after pending", () => {
    writeFileSync(join(stub, "run-rc"), "1");
    const r = run([sha]);
    expect(r.code).toBe(3);
    const s = statuses();
    expect(s[0]).toMatch(PENDING_RE);
    expect(s).toHaveLength(2);
    expect(s[1]).toMatch(/^error\|ci-local\|error: cannot start the runner container$/);
    expect(s[1]!.split("|")[2]!.length).toBeLessThanOrEqual(140);
  });

  it("cuts a long error description to 140 chars", () => {
    writeFileSync(join(stub, "refuse-success"), "2");
    const longDir = join(stub, "l".repeat(120));
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0", CI_LOCAL_DIR: longDir } });
    expect(r.code).toBe(3);
    const last = statuses().at(-1)!;
    expect(last).toMatch(/^error\|ci-local\|error: the final status/);
    expect(last.split("|")[2]).toHaveLength(140);
  });

  it("retries a refused final status once", () => {
    writeFileSync(join(stub, "refuse-success"), "1");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(0);
    expect(read("refusals").split("\n").filter(Boolean)).toHaveLength(1);
    expect(statuses().at(-1)).toMatch(/^success\|/);
  });

  it("exits 3 and posts error when the final status is refused twice", () => {
    writeFileSync(join(stub, "refuse-success"), "2");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(3);
    expect(statuses().at(-1)).toMatch(/^error\|ci-local\|error: /);
  });

  it("keeps the pending description within 140 chars and names the run", () => {
    expect(run([sha]).code).toBe(0);
    const first = statuses()[0]!;
    expect(first).toMatch(PENDING_RE);
    expect(first.split("|")[2]!.length).toBeLessThanOrEqual(140);
  });

  it("a refused pending exits 3 without posting any status, error included", () => {
    writeFileSync(join(stub, "refuse-pending"), "1");
    const r = run([sha]);
    expect(r.code).toBe(3);
    expect(statuses()).toEqual([]);
    expect(read("refusals").split("\n").filter(Boolean)).toHaveLength(1);
  });

  it("a TERM during the pending POST still ends in error, not in a forgotten pending", async () => {
    writeFileSync(join(stub, "hold-pending"), "");
    const child = spawn("/bin/bash", [join(root, "scripts/ci-local.sh"), sha], { cwd: root, env: runEnv(), stdio: "ignore" });
    const exited = new Promise<number | null>((done) => child.on("close", (c) => done(c)));
    for (let i = 0; i < 250 && !existsSync(join(stub, "pending-in-flight")); i++) await new Promise((r) => setTimeout(r, 20));
    expect(existsSync(join(stub, "pending-in-flight")), "pending POST never started").toBe(true);
    child.kill("SIGTERM");
    expect(existsSync(join(stub, "pending-done")), "timing: the TERM did not land during the pending POST").toBe(false);
    expect(await exited).toBe(130);
    const s = statuses();
    expect(s[0]).toMatch(PENDING_RE);
    expect(s[1]).toBe("error|ci-local|error: the run ended before the final status");
    expect(s).toHaveLength(2);
  }, 15000);

  it("says LEFT PENDING on the terminal and in the summary when the fallback error is refused twice", () => {
    writeFileSync(join(stub, "refuse-success"), "2");
    writeFileSync(join(stub, "refuse-error"), "2");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(3);
    expect(r.err).toContain("LEFT PENDING");
    expect(r.err).toContain("HTTP 502 refused error");
    expect(run(["--log", sha]).out).toMatch(/^left-pending ci-local /m);
    expect(read("refusals").split("\n").filter(Boolean)).toHaveLength(4);
    expect(statuses().at(-1)).toMatch(/^pending\|/);
  });

  it("retries the fallback error once and does not claim LEFT PENDING when the retry lands", () => {
    writeFileSync(join(stub, "refuse-success"), "2");
    writeFileSync(join(stub, "refuse-error"), "1");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(3);
    expect(statuses().at(-1)).toMatch(/^error\|ci-local\|error: the final status/);
    expect(read("refusals").split("\n").filter(Boolean)).toHaveLength(3);
    expect(r.err).not.toContain("LEFT PENDING");
  });

  it("reports LEFT PENDING on the terminal also when the run died inside a job", () => {
    writeFileSync(join(stub, "run-rc"), "1");
    writeFileSync(join(stub, "refuse-error"), "2");
    const r = run([sha], { env: { CI_LOCAL_RETRY_SLEEP: "0" } });
    expect(r.code).toBe(3);
    expect(r.err).toContain("LEFT PENDING");
  });

  it("exits 2 without calling gh when CI_LOCAL_CONTEXT is not a plain name", () => {
    expect(run([sha], { env: { CI_LOCAL_CONTEXT: 'a" or true' } }).code).toBe(2);
    expect(read("gh-calls")).toBe("");
  });

  it("uses CI_LOCAL_CONTEXT for every POST", () => {
    run([sha], { env: { CI_LOCAL_CONTEXT: "my-ctx" } });
    for (const l of statuses()) expect(l).toContain("|my-ctx|");
  });
});

describe("reuse of a green parent", () => {
  let parent: string;
  beforeEach(() => {
    parent = sha;
    writeFileSync(join(stub, `green-${parent}`), "ci-local");
  });
  const dockerCalls = () => read("docker-calls");

  it("reuses it when only a .md under context/ changed, without any Docker call", () => {
    const child = commitFile("context/notes.md", "n\n");
    const r = run([child]);
    expect(r.code).toBe(0);
    expect(dockerCalls()).toBe("");
    expect(statuses()).toEqual([`success|ci-local|green on ${parent.slice(0, 12)}, reused (only context/ changed)`]);
    expect(run(["--log", child]).out).toContain(`reused ${parent} only context/ changed`);
  });

  it("reuses it when only a .env under context/ changed, without any Docker call", () => {
    const child = commitFile("context/foundation/x.env", "A=1\n");
    const r = run([child]);
    expect(r.code).toBe(0);
    expect(dockerCalls()).toBe("");
    expect(statuses()).toEqual([`success|ci-local|green on ${parent.slice(0, 12)}, reused (only context/ changed)`]);
  });

  it("reuses it for an empty commit (same tree)", () => {
    git("commit", "-q", "--allow-empty", "-m", "empty");
    const child = git("rev-parse", "HEAD");
    expect(run([child]).code).toBe(0);
    expect(dockerCalls()).toBe("");
    expect(statuses()[0]).toContain("reused (same tree)");
  });

  it("reuses the green PR head for a merge commit with its tree", () => {
    git("checkout", "-q", "-b", "pr");
    const head = commitFile("src/a.ts", "export {}\n");
    git("checkout", "-q", "main");
    git("merge", "-q", "--no-ff", "-m", "merge", "pr");
    const merge = git("rev-parse", "HEAD");
    writeFileSync(join(stub, `green-${head}`), "ci-local");
    expect(run([merge]).code).toBe(0);
    expect(dockerCalls()).toBe("");
    expect(statuses()[0]).toContain(`green on ${head.slice(0, 12)}, reused (same tree)`);
  });

  it.each([
    ["a src/ file changed", () => commitFile("src/a.md", "x\n")],
    ["a .ts under context/ changed", () => commitFile("context/x.ts", "export {}\n")],
    ["a .mts under context/ changed", () => commitFile("context/x/check.mts", "export {}\n")],
    ["a .cts under context/ changed", () => commitFile("context/a.cts", "export {}\n")],
    ["an unknown extension under context/ changed", () => commitFile("context/data.json", "{}\n")],
    ["a file without an extension under context/ changed", () => commitFile("context/README", "x\n")],
    ["a .md-looking .mts under context/ changed", () => commitFile("context/notes.md.mts", "export {}\n")],
  ])("runs the job when %s", (_n, make) => {
    const child = make();
    expect(run([child]).code).toBe(0);
    expect(dockerCalls()).toContain("run -d");
    expect(statuses()[0]).toMatch(PENDING_RE);
  });

  it("runs the job for a rename from src/ into context/", () => {
    const withSrc = commitFile("src/a.md", "x\n");
    writeFileSync(join(stub, `green-${withSrc}`), "ci-local");
    mkdirSync(join(root, "context"), { recursive: true });
    git("mv", "src/a.md", "context/a.md");
    git("commit", "-q", "-m", "mv");
    expect(run([git("rev-parse", "HEAD")]).code).toBe(0);
    expect(dockerCalls()).toContain("run -d");
  });

  it("runs the job when the parent's status is red", () => {
    rmSync(join(stub, `green-${parent}`));
    writeFileSync(join(stub, `red-${parent}`), "ci-local");
    const child = commitFile("context/notes.md", "n\n");
    expect(run([child]).code).toBe(0);
    expect(dockerCalls()).toContain("run -d");
  });

  it("reads the parent's status in CI_LOCAL_CONTEXT", () => {
    const child = commitFile("context/notes.md", "n\n");
    run([child], { env: { CI_LOCAL_CONTEXT: "other" } });
    expect(dockerCalls()).toContain("run -d");
    rmSync(join(stub, "docker-calls"));
    writeFileSync(join(stub, `green-${parent}`), "other");
    expect(run([child], { env: { CI_LOCAL_CONTEXT: "other" } }).code).toBe(0);
    expect(dockerCalls()).toBe("");
  });

  it("--full runs the job", () => {
    const child = commitFile("context/notes.md", "n\n");
    expect(run(["--full", child]).code).toBe(0);
    expect(dockerCalls()).toContain("run -d");
  });

  it("--no-status never reuses and never calls gh", () => {
    const child = commitFile("context/notes.md", "n\n");
    expect(run(["--no-status", child]).code).toBe(0);
    expect(dockerCalls()).toContain("run -d");
    expect(existsSync(join(stub, "gh-calls"))).toBe(false);
  });
});
