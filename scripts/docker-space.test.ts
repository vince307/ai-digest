// scripts/docker-space.sh with `docker` replaced by a stub (DOCKER). No real Docker: the stub answers `df` from a
// queue of free sizes (one per measurement) and logs every call.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/docker-space.sh");
const GB = 1024 * 1024; // 1 GiB in df's 1K blocks
let dir: string;

// df-queue: one line per measurement, the free size in 1K blocks, or the literal output after "raw:". The last line
// repeats once the queue is used up. absent-images: references `image inspect` reports missing.
const DOCKER_STUB = `#!/bin/bash
echo "$*" >>"$STUB_DIR/calls"
case "$1" in
  image)
    if [ "$2" = inspect ]; then
      grep -qxF "$3" "$STUB_DIR/absent-images" 2>/dev/null && exit 1
      exit 0
    fi
    [ "$2" = prune ] && echo "Total reclaimed space: 0B"
    exit 0 ;;
  pull) exit "$(cat "$STUB_DIR/pull-rc" 2>/dev/null || echo 0)" ;;
  builder) echo "Total reclaimed space: 1GB"; exit 0 ;;
  run)
    [ -f "$STUB_DIR/run-rc" ] && exit "$(cat "$STUB_DIR/run-rc")"
    n="$(cat "$STUB_DIR/df-n" 2>/dev/null || echo 0)"; n=$((n + 1)); echo "$n" >"$STUB_DIR/df-n"
    line="$(sed -n "\${n}p" "$STUB_DIR/df-queue")"
    [ -n "$line" ] || line="$(tail -n 1 "$STUB_DIR/df-queue")"
    case "$line" in
      raw:*) printf '%s\\n' "\${line#raw:}" ;;
      *) echo "Filesystem     1024-blocks      Used Available Capacity Mounted on"
         echo "overlay          61202244  12345678 $line      40% /" ;;
    esac
    exit 0 ;;
esac
exit 0
`;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "docker-space-test-"));
  writeFileSync(join(dir, "docker"), DOCKER_STUB);
  chmodSync(join(dir, "docker"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(args: string[], free: (number | string)[], env: Record<string, string> = {}) {
  writeFileSync(join(dir, "df-queue"), free.map((f) => (typeof f === "number" ? String(Math.round(f * GB)) : f)).join("\n") + "\n");
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    timeout: 30_000,
    env: { PATH: process.env.PATH, HOME: dir, STUB_DIR: dir, DOCKER: join(dir, "docker"), ...env } as unknown as NodeJS.ProcessEnv,
  });
  const calls = existsSync(join(dir, "calls")) ? readFileSync(join(dir, "calls"), "utf8").split("\n").filter(Boolean) : [];
  return { code: r.status, out: r.stdout, err: r.stderr, calls };
}

const prunes = (calls: string[]) => calls.filter((c) => /\bprune\b/.test(c));

function neverDestructive(calls: string[]) {
  for (const c of calls) {
    expect(c).not.toMatch(/^volume\b/);
    expect(c).not.toMatch(/^system\b/);
    expect(c).not.toMatch(/^(rm|rmi|container|kill|stop)\b/);
    expect(c).not.toMatch(/\s(-a|--all|--volumes)(\s|$)/);
  }
}

describe("docker-space.sh", () => {
  it("enough space: one line, action=none, nothing pruned", () => {
    const r = run([], [50]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("docker-space: free_gb=50 min_gb=20 action=none freed_gb=0\n");
    expect(r.err).toBe("");
    expect(prunes(r.calls)).toEqual([]);
  });

  it("measures in a local image with df, natively, without a network and without pulling", () => {
    const r = run([], [50]);
    const df = r.calls.filter((c) => c.startsWith("run "));
    expect(df).toHaveLength(1);
    expect(df[0]).toMatch(/^run --rm .*--network none .*--entrypoint df ubuntu:24\.04 -Pk \/$/);
    expect(df[0]).not.toContain("--platform");
    expect(r.calls.some((c) => c.startsWith("pull"))).toBe(false);
  });

  it("falls back to a pinned busybox, pulled once, when no candidate image is local", () => {
    writeFileSync(join(dir, "absent-images"), "ubuntu:24.04\nbusybox:1.36.1\n");
    const r = run([], [50]);
    expect(r.code).toBe(0);
    expect(r.calls).toContain("pull busybox:1.36.1");
    expect(r.calls.find((c) => c.startsWith("run "))).toContain("--entrypoint df busybox:1.36.1");
  });

  it("low space: builder prune, measured again, enough: action=pruned with what was freed", () => {
    const r = run([], [5, 30]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("docker-space: free_gb=30 min_gb=20 action=pruned freed_gb=25\n");
    expect(prunes(r.calls)).toEqual(["builder prune -f"]);
    neverDestructive(r.calls);
  });

  it("still low after the builder prune: dangling images next, then enough", () => {
    const r = run([], [5, 10, 25]);
    expect(r.code).toBe(0);
    expect(r.out).toBe("docker-space: free_gb=25 min_gb=20 action=pruned freed_gb=20\n");
    expect(prunes(r.calls)).toEqual(["builder prune -f", "image prune -f"]);
  });

  it("still low after both steps: exit 1, the line on stdout and `still low` on stderr", () => {
    const r = run([], [5, 6, 7]);
    expect(r.code).toBe(1);
    expect(r.out).toBe("docker-space: free_gb=7 min_gb=20 action=pruned freed_gb=2\n");
    expect(r.err).toContain("docker-space: still low free_gb=7");
    expect(prunes(r.calls)).toEqual(["builder prune -f", "image prune -f"]);
  });

  it("never prunes volumes, never system prune, never removes images or containers", () => {
    for (const q of [[5, 6, 7], [5, 30], [50]]) {
      const r = run([], q);
      neverDestructive(r.calls);
      rmSync(join(dir, "calls"), { force: true });
      rmSync(join(dir, "df-n"), { force: true });
    }
  });

  it("--min-gb and AI_DIGEST_DOCKER_MIN_FREE_GB set the threshold (the flag wins)", () => {
    expect(run(["--min-gb", "4"], [5]).out).toBe("docker-space: free_gb=5 min_gb=4 action=none freed_gb=0\n");
    rmSync(join(dir, "df-n"));
    expect(run([], [5], { AI_DIGEST_DOCKER_MIN_FREE_GB: "3" }).out).toContain("min_gb=3 action=none");
    rmSync(join(dir, "df-n"));
    expect(run(["--min-gb", "6"], [5, 9], { AI_DIGEST_DOCKER_MIN_FREE_GB: "3" }).out).toContain("min_gb=6 action=pruned");
  });

  it.each([[["--min-gb"]], [["--min-gb", "x"]], [["--min-gb", "-1"]], [["extra"]], [["--min-gb", "1", "2"]]])(
    "usage %j exits 2 with no docker call",
    (args) => {
      const r = run(args as string[], [50]);
      expect(r.code).toBe(2);
      expect(r.calls).toEqual([]);
    },
  );

  it("an invalid AI_DIGEST_DOCKER_MIN_FREE_GB is usage (exit 2)", () => {
    const r = run([], [50], { AI_DIGEST_DOCKER_MIN_FREE_GB: "lots" });
    expect(r.code).toBe(2);
    expect(r.calls).toEqual([]);
  });

  it.each([["raw:garbage"], ["raw:"], ["raw:overlay 1 2 n/a 4% /"]])("an unparseable df (%s) is unknown: exit 3, nothing pruned", (out) => {
    const r = run([], [out]);
    expect(r.code).toBe(3);
    expect(r.out).toBe("");
    expect(r.err).toContain("docker-space: unknown");
    expect(prunes(r.calls)).toEqual([]);
  });

  it("Docker down (the df container fails) is unknown: exit 3", () => {
    writeFileSync(join(dir, "run-rc"), "125");
    const r = run([], [50]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("docker-space: unknown");
    expect(prunes(r.calls)).toEqual([]);
  });

  it("no image to measure with (pull refused) is unknown: exit 3", () => {
    writeFileSync(join(dir, "absent-images"), "ubuntu:24.04\nbusybox:1.36.1\n");
    writeFileSync(join(dir, "pull-rc"), "1");
    const r = run([], [50]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("docker-space: unknown");
  });

  it("a measurement lost after pruning is unknown: exit 3", () => {
    const r = run([], [5, "raw:garbage"]);
    expect(r.code).toBe(3);
    expect(r.err).toContain("docker-space: unknown");
  });
});
