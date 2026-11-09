// Static proof of .github/workflows/deploy.yml (plan: gated-server-deploy Phase 3). The workflow is never dispatched by
// the suite: the gate, the triggers, the permissions, the pins and the token handling are asserted on the parsed YAML.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

type Step = { name?: string; id?: string; uses?: string; run?: string; if?: string; env?: Record<string, string>; with?: Record<string, unknown> };
type Job = { if?: string; needs?: string; permissions?: Record<string, string>; steps: Step[] };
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
  it("has exactly the jobs build and deploy", () => {
    expect(Object.keys(wf.jobs).sort()).toEqual(["build", "deploy"]);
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

  it("smokes the image before pushing it", () => {
    const smoke = idx((s) => s.run?.includes("scripts/image-smoke.sh") ?? false);
    const push = idx((s) => /docker push/.test(s.run ?? "") || (s.uses?.startsWith("docker/build-push-action@") ?? false) && s.with?.push === true);
    expect(smoke).toBeGreaterThan(-1);
    expect(push).toBeGreaterThan(smoke);
  });
});
