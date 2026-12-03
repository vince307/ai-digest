import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runActiveMarker as viaGuards } from "../chat/guards";
import { resetPortalLog } from "../portal/log";
import { runActiveMarker } from "./run-active";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const epoch = (d: Date) => Math.floor(d.getTime() / 1000);
const marker = (body: string) => writeFileSync(join(root, "data", "run-active"), body);
const lines: string[] = [];
const log = { logError: (l: string) => lines.push(l) };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "run-active-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root };
  lines.length = 0;
  resetPortalLog();
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("runActiveMarker (status module)", () => {
  it("returns the mode and the started instant from the line", () => {
    const started = epoch(NOW) - 600;
    marker(`mode=daily started=${started}\n`);
    expect(runActiveMarker(env, NOW)).toEqual({ mode: "daily", started: new Date(started * 1000) });
  });

  it("takes the file's mtime when the line has no started", () => {
    marker("mode=daily\n");
    const at = new Date(NOW.getTime() - 5 * 60_000);
    utimesSync(join(root, "data", "run-active"), at, at);
    const got = runActiveMarker(env, NOW);
    expect(got?.mode).toBe("unknown");
    expect(got?.started.getTime()).toBe(Math.floor(at.getTime() / 1000) * 1000);
  });

  it("is null when the file is absent or there is no engine root", () => {
    expect(runActiveMarker(env, NOW)).toBeNull();
    expect(runActiveMarker({}, NOW)).toBeNull();
  });

  it("ignores a marker older than its mode's bound and logs the stale line", () => {
    marker(`mode=check started=${epoch(NOW) - 16 * 60}\n`);
    expect(runActiveMarker(env, NOW, log)).toBeNull();
    expect(lines).toEqual(["portal: run_active=stale mode=check"]);
    marker(`mode=check started=${epoch(NOW) - 14 * 60}\n`);
    expect(runActiveMarker(env, NOW, log)?.mode).toBe("check");
    marker(`mode=daily started=${epoch(NOW) - (3 * 3600 + 29 * 60)}\n`);
    expect(runActiveMarker(env, NOW, log)?.mode).toBe("daily");
    marker(`mode=daily started=${epoch(NOW) - (3 * 3600 + 31 * 60)}\n`);
    expect(runActiveMarker(env, NOW, log)).toBeNull();
  });

  it("a tuesday marker keeps Friday's bound (3 h 20 min), not the unknown-mode 4 h", () => {
    marker(`mode=tuesday started=${epoch(NOW) - (3 * 3600 + 19 * 60)}\n`);
    expect(runActiveMarker(env, NOW, log)?.mode).toBe("tuesday");
    marker(`mode=tuesday started=${epoch(NOW) - (3 * 3600 + 21 * 60)}\n`);
    expect(runActiveMarker(env, NOW, log)).toBeNull();
    expect(lines).toEqual(["portal: run_active=stale mode=tuesday"]);
  });

  it("a newsletter marker is bounded at 45 min, not the unknown-mode 4 h", () => {
    marker(`mode=newsletter started=${epoch(NOW) - 44 * 60}\n`);
    expect(runActiveMarker(env, NOW, log)?.mode).toBe("newsletter");
    marker(`mode=newsletter started=${epoch(NOW) - 46 * 60}\n`);
    expect(runActiveMarker(env, NOW, log)).toBeNull();
  });

  it("uses the 4 h bound for an unknown mode", () => {
    marker(`mode=other started=${epoch(NOW) - 3 * 3600}\n`);
    expect(runActiveMarker(env, NOW)?.mode).toBe("other");
    marker(`mode=other started=${epoch(NOW) - 4 * 3600 - 60}\n`);
    expect(runActiveMarker(env, NOW)).toBeNull();
  });

  it("is the very function chat/guards re-exports", () => {
    expect(viaGuards).toBe(runActiveMarker);
  });
});
