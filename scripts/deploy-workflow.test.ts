// Static proof of .github/workflows/deploy.yml (plan: gated-server-deploy Phase 3). The workflow is never dispatched by
// the suite: the gate, the triggers, the permissions, the pins and the token handling are asserted on the parsed YAML.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parse } from "yaml";

type Step = { name?: string; id?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Job = { if?: string; needs?: string | string[]; permissions?: Record<string, string>; steps: Step[] };
type Workflow = {
  name: string;
  on: Record<string, { inputs?: Record<string, { required?: boolean; type?: string }> } | null>;
  permissions: Record<string, string>;
  concurrency: { group: string; "cancel-in-progress": boolean };
  jobs: Record<string, Job>;
};

const path = resolve(".github/workflows/deploy.yml");
const wf = parse(readFileSync(path, "utf8")) as Workflow;
const steps = (job: string) => wf.jobs[job]?.steps ?? [];
const allSteps = () => Object.values(wf.jobs).flatMap((j) => j.steps);
const runs = () => allSteps().flatMap((s) => (s.run ? [s.run] : []));

const GATE = "vars.DEPLOY_ENABLED == 'true' && ";
const BUILD_IF =
  "vars.DEPLOY_ENABLED == 'true' && (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state == 'success' && github.event.sha == github.sha))";
const DEPLOY_IF = "vars.DEPLOY_ENABLED == 'true' && needs.build.outputs.skip != 'true'";
const GROUP =
  "${{ (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state == 'success' && github.event.sha == github.sha)) && 'deploy' || format('deploy-noise-{0}', github.run_id) }}";

describe("deploy.yml triggers and top level", () => {
  it("is named Deploy and triggers on status and workflow_dispatch only", () => {
    expect(wf.name).toBe("Deploy");
    expect(Object.keys(wf.on).sort()).toEqual(["status", "workflow_dispatch"]);
  });

  it("dispatch takes one required string input sha", () => {
    expect(wf.on.workflow_dispatch?.inputs).toEqual({ sha: expect.objectContaining({ required: true, type: "string" }) });
  });

  it("top-level permissions are contents: read", () => {
    expect(wf.permissions).toEqual({ contents: "read" });
  });

  it("concurrency: candidates share one group, noise runs get their own, nothing is cancelled", () => {
    expect(wf.concurrency.group).toBe(GROUP);
    expect(wf.concurrency["cancel-in-progress"]).toBe(false);
  });
});

describe("deploy.yml gate", () => {
  it("has exactly the jobs build, decide, deploy and portal", () => {
    expect(Object.keys(wf.jobs).sort()).toEqual(["build", "decide", "deploy", "portal"]);
  });

  it("the portal job runs only after a successful deploy and fails on a restarted portal that is not healthy", () => {
    expect(wf.jobs.portal?.needs).toBe("deploy");
    expect(wf.jobs.portal?.if).toBe("${{ needs.deploy.result == 'success' }}");
    const run = steps("portal").map((s) => s.run ?? "").join("\n");
    expect(run).toMatch(/portal=restarted health=healthy/);
    expect(run).toMatch(/::error::portal restarted but not healthy/);
    expect(run).toMatch(/::warning::no portal= line/);
  });

  it("both job ifs start with the DEPLOY_ENABLED variable and equal the pinned strings", () => {
    for (const job of ["build", "deploy"]) expect(wf.jobs[job]?.if?.startsWith(GATE)).toBe(true);
    expect(wf.jobs.build?.if).toBe(BUILD_IF);
    expect(wf.jobs.deploy?.if).toBe(DEPLOY_IF);
  });

  it("job permissions are least privilege and deploy needs build", () => {
    expect(wf.jobs.build?.permissions).toEqual({ contents: "read", packages: "write", statuses: "read" });
    expect(wf.jobs.deploy?.permissions).toEqual({ contents: "read", packages: "read" });
    expect(wf.jobs.deploy?.needs).toBe("build");
  });

  it("dispatch resolves only main commits whose ci-local status is success", () => {
    const step = steps("build").find((s) => s.name === "Resolve commit SHA");
    expect(step?.run).toContain("refs/heads/main");
    expect(step?.run).toMatch(/compare\/\$SHA\.\.\.main/);
    expect(step?.run).toMatch(/context == "ci-local"/);
    expect(step?.run).toMatch(/commits\/main/);
  });
});

describe("deploy.yml supply chain and secrets", () => {
  it("every uses: is pinned to a 40-hex commit", () => {
    const uses = allSteps().flatMap((s) => (s.uses ? [s.uses] : []));
    expect(uses.length).toBeGreaterThan(0);
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}( |$)/);
  });

  it("the tailscale step uses the pinned action with tag:ci", () => {
    const ts = steps("deploy").find((s) => s.uses?.startsWith("tailscale/github-action@"));
    expect(ts?.uses).toContain("@064b10558093f38325e838ddea35486bdc6b1d5c");
    expect(ts?.with?.tags).toBe("tag:ci");
  });

  it("no run: string contains an expression", () => {
    for (const r of runs()) expect(r).not.toContain("${{");
  });

  it("exactly one run: pipes GITHUB_TOKEN into ssh deploy \"$SHA\" (no token in argv)", () => {
    const piped = runs().filter((r) => r.includes("| ssh") || /\|\s*\n?\s*ssh/.test(r));
    expect(piped).toHaveLength(1);
    expect(piped[0]).toMatch(/printf '%s\\n' "\$GITHUB_TOKEN"\s*\|\s*\\?\s*ssh [^\n]*deploy "\$SHA"/);
    for (const r of runs()) expect(r).not.toMatch(/ssh [^\n|]*\$GITHUB_TOKEN/);
  });

  it("the token step takes it from secrets.GITHUB_TOKEN under env", () => {
    const step = steps("deploy").find((s) => s.run?.includes("| ssh"));
    expect(step?.env?.GITHUB_TOKEN).toBe("${{ secrets.GITHUB_TOKEN }}");
  });
});

describe("deploy.yml build", () => {
  const build = () => steps("build");
  const idx = (pred: (s: Step) => boolean) => build().findIndex(pred);

  it("labels the image with its revision", () => {
    const push = build().find((s) => s.uses?.startsWith("docker/build-push-action@"));
    expect(JSON.stringify(push?.with)).toContain("org.opencontainers.image.revision=");
  });

  it("passes the commit sha as the AI_DIGEST_BUILD_SHA build arg", () => {
    const push = build().find((s) => s.uses?.startsWith("docker/build-push-action@"));
    expect(String(push?.with?.["build-args"])).toContain("AI_DIGEST_BUILD_SHA=${{ steps.sha.outputs.sha }}");
  });

  it("smokes the image before pushing it", () => {
    const smoke = idx((s) => s.run?.includes("scripts/image-smoke.sh") ?? false);
    const push = idx((s) => /docker push/.test(s.run ?? "") || (s.uses?.startsWith("docker/build-push-action@") ?? false) && s.with?.push === true);
    expect(smoke).toBeGreaterThan(-1);
    expect(push).toBeGreaterThan(smoke);
  });
});

const DECIDE_IF =
  "always() && (github.event_name == 'workflow_dispatch' || (github.event.context == 'ci-local' && github.event.state == 'success'))";

describe("deploy.yml decide job", () => {
  it("runs after build and deploy on dispatches and ci-local successes only", () => {
    expect(wf.jobs.decide?.needs).toEqual(["build", "deploy"]);
    expect(wf.jobs.decide?.if).toBe(`\${{ ${DECIDE_IF} }}`);
  });

  it("has minimal permissions and takes every value through env", () => {
    expect(wf.jobs.decide?.permissions).toEqual({ contents: "read" });
    const step = steps("decide")[0];
    expect(Object.keys(step?.env ?? {}).sort()).toEqual(
      ["BUILD_RESULT", "DEPLOY_ENABLED", "DEPLOY_RESULT", "EVENT_NAME", "EVENT_SHA", "HEAD_SHA", "SKIP"].sort(),
    );
  });
});

// Extract-and-run: a step body runs as `bash --noprofile --norc -e -c <run>` (Actions' default shell is `bash -e {0}`)
// with its env keys given literally, a temp GITHUB_OUTPUT / GITHUB_STEP_SUMMARY and gh / ssh stubs first on PATH.
let tmp: string;
beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "deploy-wf-test-"));
  // gh stub: STUB_GH_FAIL names the call (compare | status | tip) that exits 1 with an HTTP line on stderr.
  writeFileSync(
    join(tmp, "gh"),
    [
      "#!/bin/bash",
      'case "$2" in',
      '  */compare/*) call=compare; out="${STUB_REL:-ahead}" ;;',
      '  */status) call=status; out="${STUB_STATE:-success}" ;;',
      '  *) call=tip; out="${STUB_TIP}" ;;',
      "esac",
      '[[ "$STUB_GH_FAIL" == "$call" ]] && { echo "gh: HTTP 502 (stub)" >&2; echo "second line" >&2; exit 1; }',
      'printf "%s\n" "$out"',
      "",
    ].join("\n"),
  );
  writeFileSync(join(tmp, "ssh"), '#!/bin/bash\ncat >/dev/null\nexit "${STUB_SSH_RC:-0}"\n');
  chmodSync(join(tmp, "gh"), 0o755);
  chmodSync(join(tmp, "ssh"), 0o755);
});
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function runStep(job: string, name: string, env: Record<string, string>) {
  const step = steps(job).find((s) => s.name === name);
  if (!step?.run) throw new Error(`no run step ${name} in ${job}`);
  const summary = join(tmp, "summary");
  writeFileSync(summary, "");
  writeFileSync(join(tmp, "output"), "");
  const r = spawnSync("bash", ["--noprofile", "--norc", "-e", "-c", step.run], {
    encoding: "utf8",
    env: {
      PATH: `${tmp}:${process.env.PATH}`,
      TMPDIR: tmp,
      GITHUB_STEP_SUMMARY: summary,
      GITHUB_OUTPUT: join(tmp, "output"),
      GITHUB_REPOSITORY: "owner/repo",
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr, summary: readFileSync(summary, "utf8") };
}

const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
const decideEnv = {
  DEPLOY_ENABLED: "true",
  EVENT_NAME: "status",
  EVENT_SHA: SHA,
  HEAD_SHA: SHA,
  BUILD_RESULT: "success",
  DEPLOY_RESULT: "success",
  SKIP: "",
};
const decide = (over: Record<string, string>) => runStep("decide", steps("decide")[0]?.name ?? "", { ...decideEnv, ...over });

describe("deploy.yml decide step (extracted)", () => {
  it("warns and says disabled when DEPLOY_ENABLED is not true, exit 0", () => {
    const r = decide({ DEPLOY_ENABLED: "", BUILD_RESULT: "skipped", DEPLOY_RESULT: "skipped" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("::warning::");
    expect(r.out).toMatch(/DEPLOY_ENABLED/);
    expect(r.summary).toMatch(/deploy disabled/i);
  });

  it("notices that a status is not the head of main (no warning), exit 0", () => {
    const r = decide({ EVENT_SHA: OTHER, BUILD_RESULT: "skipped", DEPLOY_RESULT: "skipped" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("::notice::");
    expect(r.out).not.toContain("::warning::");
    expect(r.summary).toContain("not the head of main");
  });

  it("notices a successful deploy, exit 0", () => {
    const r = decide({});
    expect(r.code).toBe(0);
    expect(r.out).toContain("::notice::");
    expect(r.summary).toMatch(/deployed/i);
  });

  it("warns on a failed build or deploy, exit 0", () => {
    for (const over of [{ BUILD_RESULT: "failure", DEPLOY_RESULT: "skipped" }, { BUILD_RESULT: "success", DEPLOY_RESULT: "cancelled" }]) {
      const r = decide(over);
      expect(r.code).toBe(0);
      expect(r.out).toContain("::warning::");
    }
  });

  it("notices a tip that moved on (skip=true), exit 0", () => {
    const r = decide({ SKIP: "true", DEPLOY_RESULT: "skipped" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("::notice::");
    expect(r.summary).toMatch(/tip of main/);
  });
});

describe("deploy.yml Resolve commit SHA (extracted)", () => {
  const resolveEnv = { SHA, EVENT: "workflow_dispatch", REF: "refs/heads/main", GH_TOKEN: "x", STUB_TIP: SHA };
  const resolveStep = (over: Record<string, string>) => runStep("build", "Resolve commit SHA", { ...resolveEnv, ...over });

  it("passes with a healthy API (dispatch)", () => {
    const r = resolveStep({});
    expect(r.err).toBe("");
    expect(r.code).toBe(0);
  });

  it.each([
    ["compare", { EVENT: "workflow_dispatch" }],
    ["status", { EVENT: "workflow_dispatch" }],
    ["tip", { EVENT: "status" }],
  ])("a failing %s call is an API error with gh's first line, exit 1", (call, over) => {
    const r = resolveStep({ ...over, STUB_GH_FAIL: call });
    expect(r.code).toBe(1);
    expect(r.out).toContain(`::error::GitHub API ${call} failed: gh: HTTP 502 (stub)`);
    expect(r.out).not.toContain("compare status: unknown");
    expect(r.out).not.toContain("second line");
  });

  it("still refuses a sha that is not on main with the compare status", () => {
    const r = resolveStep({ STUB_REL: "diverged" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("is not a commit of main (compare status: diverged)");
  });
});

describe("deploy.yml Deploy step (extracted)", () => {
  const deployEnv = { GITHUB_TOKEN: "tok", SHA, DEPLOY_HOST: "host" };

  it("passes when ssh succeeds", () => {
    expect(runStep("deploy", "Deploy", deployEnv).code).toBe(0);
  });

  it("names the failing exit code and keeps it", () => {
    const r = runStep("deploy", "Deploy", { ...deployEnv, STUB_SSH_RC: "3" });
    expect(r.code).toBe(3);
    expect(r.out).toContain("::error::ad-deploy deploy exited 3");
  });
});

describe("image.yml build", () => {
  const image = parse(readFileSync(resolve(".github/workflows/image.yml"), "utf8")) as Workflow;
  it("passes the commit sha as the AI_DIGEST_BUILD_SHA build arg", () => {
    const push = Object.values(image.jobs)
      .flatMap((j) => j.steps)
      .find((s) => s.uses?.startsWith("docker/build-push-action@"));
    expect(String(push?.with?.["build-args"])).toContain("AI_DIGEST_BUILD_SHA=${{ steps.sha.outputs.sha }}");
  });
});
