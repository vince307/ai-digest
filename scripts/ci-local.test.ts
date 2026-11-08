// scripts/ci-local.sh spawned through /bin/bash against a throwaway git repo, with `docker` and `gh` replaced by stubs.
// Offline and hermetic: nothing here talks to Docker, GitHub or the outer repository's .git.
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  run) echo stubid ;;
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
state="" ctx="" desc=""
while [ $# -gt 0 ]; do
  case "$1" in
    -f) case "$2" in state=*) state="\${2#state=}" ;; context=*) ctx="\${2#context=}" ;; description=*) desc="\${2#description=}" ;; esac; shift ;;
  esac
  shift
done
echo "$state|$ctx|$desc" >>"$STUB_DIR/statuses"
exit 0
`;

let root: string; // fixture repo (holds a copy of the script)
let stub: string;
let home: string;
let sha: string;

function git(...args: string[]) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: root, encoding: "utf8" });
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
  for (const [name, body] of [["docker", DOCKER_STUB], ["gh", GH_STUB]] as const) {
    writeFileSync(join(stub, name), body);
    chmodSync(join(stub, name), 0o755);
  }
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  sha = git("rev-parse", "HEAD");
});
afterEach(() => rmSync(join(root, ".."), { recursive: true, force: true }));

type Opts = { env?: Record<string, string>; input?: string };
function run(args: string[], opts: Opts = {}) {
  const r = spawnSync("/bin/bash", [join(root, "scripts/ci-local.sh"), ...args], {
    cwd: root,
    encoding: "utf8",
    input: opts.input,
    env: {
      PATH: `${stub}:${process.env.PATH}`,
      HOME: home,
      TMPDIR: join(stub, ".."),
      DOCKER: join(stub, "docker"),
      GH: join(stub, "gh"),
      CI_LOCAL_DIR: join(stub, "logs"),
      CI_LOCAL_LOCK: join(stub, "lock"),
      STUB_DIR: stub,
      STUB_FAIL_JOBS: "",
      ...opts.env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const read = (f: string) => (existsSync(join(stub, f)) ? readFileSync(join(stub, f), "utf8") : "");
const calls = () => read("docker-calls").split("\n").filter(Boolean);
const statuses = () => read("statuses").split("\n").filter(Boolean);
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
    writeFileSync(join(stub, "lock/pid"), String(process.pid));
    const r = run(["--no-status", sha]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("another ad-ci run");
    expect(calls().some((c) => c.startsWith("exec"))).toBe(false);
  });

  it("takes over the lock of a dead holder and releases it afterwards", () => {
    mkdirSync(join(stub, "lock"));
    writeFileSync(join(stub, "lock/pid"), String(spawnSync("true").pid));
    expect(run(["--no-status", sha]).code).toBe(0);
    expect(existsSync(join(stub, "lock"))).toBe(false);
  });

  it("defaults to $HOME/.cache/ad-ci-local.lock (not CoiledSpring's ci-local.lock)", () => {
    mkdirSync(join(home, ".cache/ad-ci-local.lock"), { recursive: true });
    writeFileSync(join(home, ".cache/ad-ci-local.lock/pid"), String(process.pid));
    const r = run(["--no-status", sha], { env: { CI_LOCAL_LOCK: "" } });
    expect(r.code).toBe(3);
    expect(r.err).toContain("another ad-ci run");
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
    run(["--no-status", sha]);
    expect(calls().filter((c) => c.startsWith("pull"))).toEqual([]);
    rmSync(join(stub, "docker-calls"));
    writeFileSync(join(stub, "absent-images"), `${image}\n`);
    run(["--no-status", sha]);
    expect(calls().filter((c) => c.startsWith("pull"))).toEqual([`pull ${image}`]);
  });

  it("copies the job body in, then runs it without stdin under timeout --kill-after=30 1350", () => {
    const r = run(["--no-status", sha], { input: "SENTINEL" });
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
    expect(statuses()).toEqual(["pending|ci-local|running: gate", "failure|ci-local|failed: gate"]);
  });
});

describe("commit status", () => {
  it("posts pending then success with the exact descriptions", () => {
    expect(run([sha]).code).toBe(0);
    const s = statuses();
    expect(s[0]).toBe("pending|ci-local|running: gate");
    expect(s[1]).toMatch(/^success\|ci-local\|gate passed \(\d+ min\)$/);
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
    const creates = all().filter((l) => l.startsWith("run "));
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
    expect(c).toContain("images -q --filter reference=ad-ci-app:*");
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
    writeFileSync(join(stub, "stale-images"), "img1\n");
    const c = all();
    expect(c.filter((l) => l.startsWith("rm "))).toContain("rm -f -v aaa bbb");
    expect(c).toContain("rmi -f img1");
  });

  it("never touches a CoiledSpring name and never goes privileged, published, compose, push or login", () => {
    const c = all();
    for (const l of c) {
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
