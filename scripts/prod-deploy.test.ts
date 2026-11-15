// prod-deploy.sh with PROD_DEPLOY_GH and PROD_DEPLOY_VERIFY pointed at stubs. No network, no GitHub.
// The gh stub answers `run list` from numbered files (one per call, the last repeats), `run view` from a per-run
// jobs file (default success), and logs `workflow run`.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each case spawns bash and a stub per poll; under a loaded full-suite run the default 5 s is too tight.
vi.setConfig({ testTimeout: 60_000 });

const SCRIPT = resolve("scripts/prod-deploy.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
let dir: string;
// Cases that must succeed get a generous script deadline (it counts whole `SECONDS`, so a short one can expire
// before the stub reaches its later answer files on a busy machine); only timeout cases ask for 2 s.
const TIMEOUT_2S = { PROD_DEPLOY_TIMEOUT: "2" };

const GH_STUB = `#!/bin/bash
[[ -n "\${STUB_GH_FAIL:-}" ]] && exit 1
echo "GH $*" >>"$STUB_DIR/log"
case "$1 $2" in
  "run list")
    case "$*" in *"--event status"*) kind=status ;; *) kind=dispatch ;; esac
    n=$(( $(cat "$STUB_DIR/$kind.count" 2>/dev/null || echo 0) + 1 )); echo "$n" >"$STUB_DIR/$kind.count"
    f="$STUB_DIR/$kind.$n"
    while [[ ! -f "$f" && $n -gt 1 ]]; do n=$((n - 1)); f="$STUB_DIR/$kind.$n"; done
    [[ -f "$f" ]] && cat "$f"
    exit 0 ;;
  "run view") [[ -n "\${STUB_VIEW_FAIL:-}" ]] && exit 1; if [[ -f "$STUB_DIR/jobs.$3" ]]; then cat "$STUB_DIR/jobs.$3"; else echo success; fi ;;
  "workflow run") exit "\${STUB_DISPATCH_RC:-0}" ;;
esac
`;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-deploy-test-"));
  writeFileSync(join(dir, "gh"), GH_STUB);
  writeFileSync(join(dir, "verify"), '#!/bin/bash\necho "VERIFY $*" >>"$STUB_DIR/log"\nexit "${VERIFY_RC:-0}"\n');
  chmodSync(join(dir, "gh"), 0o755);
  chmodSync(join(dir, "verify"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const row = (id: number, status: string, conclusion: string, sha = SHA) => `${id}\t${status}\t${conclusion}\t${sha}`;
// Successive answers of `gh run list` for one event (status | dispatch).
function answers(kind: "status" | "dispatch", ...calls: string[][]) {
  calls.forEach((rows, i) => writeFileSync(join(dir, `${kind}.${i + 1}`), rows.map((r) => r + "\n").join("")));
}

function run(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    timeout: 55_000,
    env: {
      PATH: process.env.PATH,
      STUB_DIR: dir,
      PROD_DEPLOY_GH: join(dir, "gh"),
      PROD_DEPLOY_VERIFY: join(dir, "verify"),
      PROD_DEPLOY_POLL: "0",
      PROD_DEPLOY_TIMEOUT: "60",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  const logFile = join(dir, "log");
  return { code: r.status, out: r.stdout, err: r.stderr, log: existsSync(logFile) ? readFileSync(logFile, "utf8") : "" };
}

describe("prod-deploy.sh usage", () => {
  it.each([[[]], [["wait"]], [["deploy", SHA]], [["wait", SHA.slice(0, 39)]], [["wait", SHA, SHA]]])(
    "exits 2 for %j",
    (args) => {
      const r = run(args);
      expect(r.code).toBe(2);
      expect(r.log).toBe("");
    },
  );
});

describe("prod-deploy.sh wait", () => {
  it("waits for the status run of the sha, then verifies it", () => {
    answers("status", [row(9, "completed", "skipped")], [row(9, "completed", "skipped"), row(10, "in_progress", "")], [
      row(10, "completed", "success"),
      row(9, "completed", "skipped"),
    ]);
    const r = run(["wait", SHA]);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`run 10 deployed ${SHA}`);
    expect(r.log).toContain(`VERIFY ${SHA}`);
    expect(r.log).not.toContain("workflow run");
  });

  it("ignores runs of other shas", () => {
    answers("status", [row(11, "completed", "success", OTHER)]);
    const r = run(["wait", SHA], TIMEOUT_2S);
    expect(r.code).toBe(1);
    expect(r.err).toContain("within 2s");
    expect(r.log).not.toContain("VERIFY");
  });

  it("does not count a success whose deploy job was skipped (DEPLOY_ENABLED off)", () => {
    answers("status", [row(12, "completed", "success")]);
    writeFileSync(join(dir, "jobs.12"), "skipped\n");
    const r = run(["wait", SHA], TIMEOUT_2S);
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("VERIFY");
  });

  it("exits 1 when the run failed and nothing is pending", () => {
    answers("status", [row(13, "completed", "failure"), row(12, "completed", "skipped")]);
    writeFileSync(join(dir, "jobs.13"), "failure\n");
    const r = run(["wait", SHA]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("run 13 (failure)");
    expect(r.log).not.toContain("VERIFY");
  });

  it("verifies a failed run whose deploy job succeeded (a later job failed) and passes the verify exit through", () => {
    answers("status", [row(16, "completed", "failure")]);
    const ok = run(["wait", SHA]);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain(`prod-deploy: run 16 deployed ${SHA}; a later job failed`);
    expect(ok.log).toContain(`VERIFY ${SHA}`);
    expect(run(["wait", SHA], { VERIFY_RC: "1" }).code).toBe(1);
    expect(run(["wait", SHA], { VERIFY_RC: "3" }).code).toBe(3);
  });

  it("does not verify a failed run whose deploy job was skipped or cancelled", () => {
    answers("status", [row(17, "completed", "failure")]);
    writeFileSync(join(dir, "jobs.17"), "skipped\n");
    const r = run(["wait", SHA]);
    expect(r.code).toBe(1);
    expect(r.log).not.toContain("VERIFY");
  });

  it("passes the verify exit code through (1 = deployment defect)", () => {
    answers("status", [row(14, "completed", "success")]);
    expect(run(["wait", SHA], { VERIFY_RC: "1" }).code).toBe(1);
    expect(run(["wait", SHA], { VERIFY_RC: "4" }).code).toBe(4);
  });

  it("passes verify exit 3 (external, no rollback) through", () => {
    answers("status", [row(14, "completed", "success")]);
    expect(run(["wait", SHA], { VERIFY_RC: "3" }).code).toBe(3);
  });

  it("passes verify exit 5 (cannot classify, no rollback) through", () => {
    answers("status", [row(14, "completed", "success")]);
    expect(run(["wait", SHA], { VERIFY_RC: "5" }).code).toBe(5);
  });

  it("exits 4 when gh fails", () => {
    expect(run(["wait", SHA], { STUB_GH_FAIL: "1" }).code).toBe(4);
  });

  it("exits 4 when gh fails reading the jobs of a successful run", () => {
    answers("status", [row(15, "completed", "success")]);
    expect(run(["wait", SHA], { STUB_VIEW_FAIL: "1" }).code).toBe(4);
  });
});

describe("prod-deploy.sh rollback", () => {
  it("dispatches Deploy with the sha, follows only the new run, then verifies", () => {
    answers(
      "dispatch",
      [row(20, "completed", "success", OTHER)],
      [row(20, "completed", "success", OTHER)],
      [row(21, "in_progress", "", OTHER), row(20, "completed", "success", OTHER)],
      [row(21, "completed", "success", OTHER), row(20, "completed", "success", OTHER)],
    );
    const r = run(["rollback", SHA]);
    expect(r.code).toBe(0);
    expect(r.log).toContain(`GH workflow run Deploy --ref main -f sha=${SHA}`);
    expect(r.out).toContain(`run 21 deployed ${SHA}`);
    expect(r.log).toContain(`VERIFY ${SHA}`);
  });

  it("passes verify exit 3 through", () => {
    answers("dispatch", [row(20, "completed", "success", OTHER)], [row(21, "completed", "success", OTHER)]);
    expect(run(["rollback", SHA], { VERIFY_RC: "3" }).code).toBe(3);
  });

  it("works when there was no dispatch run before", () => {
    answers("dispatch", [], [row(30, "completed", "success", OTHER)]);
    expect(run(["rollback", SHA]).code).toBe(0);
  });

  it("exits 1 when the new run fails", () => {
    answers("dispatch", [row(20, "completed", "success", OTHER)], [row(21, "completed", "failure", OTHER)]);
    writeFileSync(join(dir, "jobs.21"), "failure\n");
    const r = run(["rollback", SHA]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("run 21 (failure)");
    expect(r.log).not.toContain("VERIFY");
  });

  it("verifies a failed dispatch run whose deploy job succeeded (a later job failed)", () => {
    answers("dispatch", [row(20, "completed", "success", OTHER)], [row(21, "completed", "failure", OTHER)]);
    const r = run(["rollback", SHA], { VERIFY_RC: "3" });
    expect(r.code).toBe(3);
    expect(r.out).toContain(`prod-deploy: run 21 deployed ${SHA}; a later job failed`);
    expect(r.log).toContain(`VERIFY ${SHA}`);
  });

  it("exits 1 when no new run appears in time", () => {
    answers("dispatch", [row(20, "completed", "success", OTHER)]);
    const r = run(["rollback", SHA], TIMEOUT_2S);
    expect(r.code).toBe(1);
    expect(r.err).toContain("within 2s");
  });

  it("exits 4 when the dispatch itself fails", () => {
    answers("dispatch", [row(20, "completed", "success", OTHER)]);
    const r = run(["rollback", SHA], { STUB_DISPATCH_RC: "1" });
    expect(r.code).toBe(4);
    expect(r.log).not.toContain("VERIFY");
  });
});
