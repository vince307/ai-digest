import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NOT_PICKED_UP_SECONDS, REQUEST_NAME } from "../../../deploy/manual-fixtures";
import { stateLine } from "../../../tests/e2e/support/manual-pickup";
import { resetPortalLog } from "../portal/log";
import { manualDir, NOT_PICKED_UP_MS, RUNNING_STALE_MS } from "./config";
import { requestManualRun } from "./request";
import { readManualStatus } from "./status";

let base: string;
let dir: string;
let engine: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const at = Math.floor(NOW.getTime() / 1000);
const hex = (c: string) => c.repeat(32);
const lines: string[] = [];
const log = { logError: (l: string) => lines.push(l) };
const request = (kind: string, epoch: number, h = hex("a")) => writeFileSync(join(dir, "requests", `${kind}.${epoch}-${h}`), "");
const state = (id: string, body: string) => writeFileSync(join(dir, "state", `${id}.state`), body + "\n");
const running = (epoch: number, kind: "fetch" | "build-digest" = "fetch", h = hex("a")) =>
  state(`${epoch}-${h}`, stateLine(`${epoch}-${h}`, "running", { kind, requested: epoch, started: epoch }));
const done = (epoch: number, h = hex("a")) =>
  state(`${epoch}-${h}`, stateLine(`${epoch}-${h}`, "done", { kind: "fetch", requested: epoch, started: epoch, ended: epoch + 1, exit: 0 }));

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "manual-"));
  dir = join(base, "manual");
  engine = join(base, "root");
  mkdirSync(join(dir, "requests"), { recursive: true });
  mkdirSync(join(dir, "state"), { recursive: true });
  mkdirSync(join(engine, "data"), { recursive: true });
  env = { AI_DIGEST_MANUAL_DIR: dir, AI_DIGEST_ENGINE_ROOT: engine };
  lines.length = 0;
  resetPortalLog();
});
afterEach(() => {
  try {
    chmodSync(join(dir, "requests"), 0o755);
  } catch {
    // a test removed requests/
  }
  rmSync(base, { recursive: true, force: true });
});

describe("manualDir", () => {
  it("takes AI_DIGEST_MANUAL_DIR trimmed", () => {
    expect(manualDir({ AI_DIGEST_MANUAL_DIR: "  /srv/manual " })).toBe("/srv/manual");
  });
  it("falls back to a sibling of the engine root, else null", () => {
    expect(manualDir({ AI_DIGEST_ENGINE_ROOT: "/srv/engine" })).toBe("/srv/manual");
    expect(manualDir({ AI_DIGEST_ROOT: "/opt/ai-digest/root" })).toBe("/opt/ai-digest/manual");
    expect(manualDir({})).toBeNull();
    expect(manualDir({ AI_DIGEST_MANUAL_DIR: "   " })).toBeNull();
  });
});

describe("requestManualRun", () => {
  it("creates exactly one empty request file named by the shared grammar", () => {
    const r = requestManualRun(env, "fetch", NOW, { log });
    expect(r.ok).toBe(true);
    const names = readdirSync(join(dir, "requests"));
    expect(names).toHaveLength(1);
    expect(names[0]).toMatch(new RegExp(REQUEST_NAME));
    expect(names[0]).toBe(`fetch.${r.ok ? r.id : ""}`);
    expect(r.ok && r.id.startsWith(`${at}-`)).toBe(true);
    expect(lines).toEqual(["portal: manual_request kind=fetch result=ok"]);
  });

  it("is not installed when requests/ is missing, and creates nothing", () => {
    rmSync(join(dir, "requests"), { recursive: true });
    expect(requestManualRun(env, "build-digest", NOW, { log })).toEqual({ ok: false, reason: "not_installed" });
    expect(() => readdirSync(join(dir, "requests"))).toThrow();
    expect(lines).toEqual(["portal: manual_request kind=build-digest result=not_installed"]);
    expect(requestManualRun({}, "fetch", NOW)).toEqual({ ok: false, reason: "not_installed" });
  });

  it("is busy while a request is pending", () => {
    request("fetch", at - 5);
    expect(requestManualRun(env, "build-digest", NOW, { log })).toEqual({ ok: false, reason: "busy" });
    expect(readdirSync(join(dir, "requests"))).toHaveLength(1);
  });

  it("an unpicked request older than 60 s does not block (61 s ok, a second file); 60 s and 59 s stay busy", () => {
    request("fetch", at - NOT_PICKED_UP_MS / 1000);
    expect(requestManualRun(env, "fetch", NOW)).toEqual({ ok: false, reason: "busy" });
    rmSync(join(dir, "requests"), { recursive: true });
    mkdirSync(join(dir, "requests"));
    request("fetch", at - NOT_PICKED_UP_MS / 1000 + 1);
    expect(requestManualRun(env, "fetch", NOW)).toEqual({ ok: false, reason: "busy" });
    rmSync(join(dir, "requests"), { recursive: true });
    mkdirSync(join(dir, "requests"));
    request("fetch", at - NOT_PICKED_UP_MS / 1000 - 1);
    expect(requestManualRun(env, "fetch", NOW).ok).toBe(true);
    expect(readdirSync(join(dir, "requests"))).toHaveLength(2);
  });

  it("is busy while a non-stale running state exists, free once it is stale", () => {
    running(at - 30);
    expect(requestManualRun(env, "fetch", NOW)).toEqual({ ok: false, reason: "busy" });
    rmSync(join(dir, "state"), { recursive: true });
    mkdirSync(join(dir, "state"));
    running(at - RUNNING_STALE_MS.fetch / 1000 - 5);
    expect(requestManualRun(env, "fetch", NOW).ok).toBe(true);
  });

  it("is not busy after a finished run", () => {
    done(at - 100);
    expect(requestManualRun(env, "fetch", NOW).ok).toBe(true);
  });

  it("is scheduled while a fresh run-active marker exists", () => {
    writeFileSync(join(engine, "data", "run-active"), `mode=daily started=${at - 60}\n`);
    expect(requestManualRun(env, "fetch", NOW, { log })).toEqual({ ok: false, reason: "scheduled" });
    expect(readdirSync(join(dir, "requests"))).toEqual([]);
    expect(lines).toContain("portal: manual_request kind=fetch result=scheduled");
  });

  it("retries an EEXIST once with a new hex", () => {
    const hexes = [hex("1"), hex("2")];
    const tried: string[] = [];
    const write = (path: string) => {
      tried.push(path.slice(path.lastIndexOf("/") + 1));
      if (tried.length === 1) throw Object.assign(new Error("exists"), { code: "EEXIST" });
      writeFileSync(path, "", { flag: "wx" });
    };
    const r = requestManualRun(env, "fetch", NOW, { randomHex: () => hexes.shift()!, write });
    expect(r).toEqual({ ok: true, id: `${at}-${hex("2")}` });
    expect(tried).toEqual([`fetch.${at}-${hex("1")}`, `fetch.${at}-${hex("2")}`]);
    const twice = (path: string) => {
      tried.push(path);
      throw Object.assign(new Error("exists"), { code: "EEXIST" });
    };
    tried.length = 0;
    rmSync(join(dir, "requests", `fetch.${at}-${hex("2")}`));
    expect(requestManualRun(env, "fetch", NOW, { write: twice })).toEqual({ ok: false, reason: "io" });
    expect(tried).toHaveLength(2);
  });

  // Root ignores directory permissions (the CI container runs as root), so the chmod cannot fail the write there.
  it.skipIf(process.getuid?.() === 0)("reports io on a write error", () => {
    chmodSync(join(dir, "requests"), 0o555);
    expect(requestManualRun(env, "fetch", NOW, { log })).toEqual({ ok: false, reason: "io" });
    expect(lines).toEqual(["portal: manual_request kind=fetch result=io"]);
  });

  it("throws on an invalid kind", () => {
    expect(() => requestManualRun(env, "send" as never, NOW)).toThrow();
  });

  it("the id is only epoch and 32 hex, never a path", () => {
    const r = requestManualRun(env, "fetch", NOW);
    expect(r.ok && /^[0-9]{10}-[0-9a-f]{32}$/.test(r.id)).toBe(true);
  });
});

describe("readManualStatus", () => {
  it("is not installed without requests/ and still reports the scheduled run", () => {
    rmSync(join(dir, "requests"), { recursive: true });
    writeFileSync(join(engine, "data", "run-active"), `mode=daily started=${at - 60}\n`);
    expect(readManualStatus(env, NOW)).toEqual({ installed: false, scheduled: { mode: "daily", started: new Date((at - 60) * 1000) } });
    expect(readManualStatus({}, NOW)).toEqual({ installed: false, scheduled: null });
  });

  it("an empty spool has no latest run and no scheduled one", () => {
    expect(readManualStatus(env, NOW)).toEqual({ installed: true, latest: null, scheduled: null });
  });

  it("a stale run-active marker is null", () => {
    writeFileSync(join(engine, "data", "run-active"), `mode=check started=${at - 3600}\n`);
    expect(readManualStatus(env, NOW)).toMatchObject({ scheduled: null });
  });

  it("a fresh pending request is pending, then not_picked_up after 60 s", () => {
    request("build-digest", at - 5);
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { kind: "build-digest", outcome: "pending", log: null } });
    rmSync(join(dir, "requests", `build-digest.${at - 5}-${hex("a")}`));
    request("build-digest", at - NOT_PICKED_UP_MS / 1000 - 1);
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "not_picked_up" } });
  });

  it("reads running, and a running state past the kind's bound is unknown", () => {
    running(at - 10, "fetch");
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "running", kind: "fetch" } });
    rmSync(join(dir, "state", `${at - 10}-${hex("a")}.state`));
    running(at - RUNNING_STALE_MS.fetch / 1000 - 1, "fetch");
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "unknown" } });
    rmSync(join(dir, "state", `${at - RUNNING_STALE_MS.fetch / 1000 - 1}-${hex("a")}.state`));
    running(at - RUNNING_STALE_MS["build-digest"] / 1000 - 1, "build-digest");
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "unknown", kind: "build-digest" } });
  });

  it("the build-digest bound is shorter than the fetch bound", () => {
    expect(RUNNING_STALE_MS["build-digest"]).toBeLessThan(RUNNING_STALE_MS.fetch);
    expect(RUNNING_STALE_MS).toEqual({ fetch: 1_200_000, "build-digest": 600_000 });
    expect(NOT_PICKED_UP_MS).toBe(60_000);
  });

  it("NOT_PICKED_UP_MS is the shared fixture's seconds bound", () => {
    expect(NOT_PICKED_UP_MS).toBe(NOT_PICKED_UP_SECONDS * 1000);
  });

  it("reads done, partial, failed and refused with reason, times and exit", () => {
    const id = `${at - 100}-${hex("b")}`;
    state(id, stateLine(id, "refused", { kind: "fetch", requested: at - 100, ended: at - 99, reason: "cooldown" }));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { id, outcome: "refused", reason: "cooldown", exit: null } });
    state(id, stateLine(id, "partial", { kind: "fetch", requested: at - 100, started: at - 99, ended: at - 90, exit: 1 }));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "partial", exit: 1, ended: new Date((at - 90) * 1000) } });
    state(id, stateLine(id, "failed", { kind: "fetch", requested: at - 100, started: at - 99, ended: at - 90, exit: 124, reason: "timeout" }));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "failed", reason: "timeout" } });
  });

  it("an unparsable state is unknown, never a throw", () => {
    const id = `${at - 100}-${hex("b")}`;
    state(id, "garbage");
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { id, outcome: "unknown" } });
  });

  it("the newest run by id wins over older states and requests", () => {
    done(at - 500, hex("1"));
    done(at - 300, hex("2"));
    request("fetch", at - 400, hex("3"));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { id: `${at - 300}-${hex("2")}` } });
  });

  it("a vanished request with its running state reports that run, not the previous one", () => {
    done(at - 500, hex("1"));
    running(at - 20, "fetch", hex("2"));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { id: `${at - 20}-${hex("2")}`, outcome: "running" } });
  });

  it("a request with a state of the same id uses the state", () => {
    request("fetch", at - 20, hex("2"));
    running(at - 20, "fetch", hex("2"));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { outcome: "running" } });
  });

  it("a state-less vanished request is simply absent", () => {
    done(at - 500, hex("1"));
    expect(readManualStatus(env, NOW)).toMatchObject({ latest: { id: `${at - 500}-${hex("1")}` } });
  });

  it("reads the log of that run only, printable bytes only", () => {
    const id = `${at - 100}-${hex("b")}`;
    const other = `${at - 200}-${hex("c")}`;
    done(at - 100, hex("b"));
    writeFileSync(join(dir, "state", `${id}.log`), "run: start\nok\tcol\u0007\u001b[31mred\u0000\n");
    writeFileSync(join(dir, "state", `${other}.log`), "other run\n");
    const s = readManualStatus(env, NOW);
    expect(s.installed && s.latest?.log).toBe("run: start\nok\tcol[31mred\n");
  });

  it("reads at most 64 KiB of a log", () => {
    done(at - 100, hex("b"));
    writeFileSync(join(dir, "state", `${at - 100}-${hex("b")}.log`), "x".repeat(200_000));
    const s = readManualStatus(env, NOW);
    expect(s.installed && s.latest?.log?.length).toBe(65536);
  });

  it("ignores entries that are not request names, state files or logs", () => {
    writeFileSync(join(dir, "requests", "evil"), "");
    writeFileSync(join(dir, "state", "x.state"), "id=x");
    writeFileSync(join(dir, "state", "notes.txt"), "x");
    expect(readManualStatus(env, NOW)).toEqual({ installed: true, latest: null, scheduled: null });
  });

  // Root reads a 0000 directory (the CI container runs as root), so the fault cannot be made there.
  it.skipIf(process.getuid?.() === 0)("never throws on an unreadable state directory: installed, no latest, one log line", () => {
    chmodSync(join(dir, "state"), 0o000);
    try {
      expect(readManualStatus(env, NOW, { log })).toEqual({ installed: true, latest: null, scheduled: null });
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^portal: manual_request /);
    } finally {
      chmodSync(join(dir, "state"), 0o755);
    }
  });
});
