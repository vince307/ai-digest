import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ID_EXAMPLE, logEndLine, logStartLine, STATE_FIXTURES } from "../../../deploy/manual-fixtures";
import { pickup, resetSpool, stateLine, writeRunActive, clearRunActive } from "../../../tests/e2e/support/manual-pickup";
import { readManualStatus } from "./status";

let base: string;
let dir: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T11:00:00.000Z");
const at = Math.floor(NOW.getTime() / 1000);
const HEX = "0123456789abcdef0123456789abcdef";

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "pickup-"));
  dir = join(base, "manual");
  mkdirSync(join(dir, "requests"), { recursive: true });
  mkdirSync(join(dir, "state"), { recursive: true });
  env = { AI_DIGEST_MANUAL_DIR: dir, AI_DIGEST_ENGINE_ROOT: join(base, "root") };
  mkdirSync(join(base, "root", "data"), { recursive: true });
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("test-side fake pickup equals the wrapper's grammar", () => {
  it.each(STATE_FIXTURES.map((f) => [f.name, f] as const))("stateLine builds the fixture line: %s", (_n, f) => {
    expect(stateLine(ID_EXAMPLE, f.state, f.input)).toBe(f.line);
  });

  it("writes running, then the final state and the bounded log, request gone", () => {
    const id = `${at}-${HEX}`;
    writeFileSync(join(dir, "requests", `fetch.${id}`), "");
    expect(pickup(dir, { outcome: "done", now: at, log: ["fetch: ok"] })).toBe(id);
    expect(readdirSync(join(dir, "requests"))).toEqual([]);
    expect(readFileSync(join(dir, "state", `${id}.state`), "utf8")).toBe(
      stateLine(id, "done", { kind: "fetch", requested: at, started: at, ended: at, exit: 0 }) + "\n",
    );
    expect(readFileSync(join(dir, "state", `${id}.log`), "utf8")).toBe(
      [logStartLine("fetch", id), "fetch: ok", logEndLine("fetch", id, 0)].join("\n") + "\n",
    );
  });

  it("picks the newest request and removes the others with no state", () => {
    const old = `${at - 5}-${HEX}`;
    const young = `${at}-${"f".repeat(32)}`;
    writeFileSync(join(dir, "requests", `build-digest.${young}`), "");
    writeFileSync(join(dir, "requests", `fetch.${old}`), "");
    expect(pickup(dir, { outcome: "partial", now: at })).toBe(young);
    expect(readdirSync(join(dir, "requests"))).toEqual([]);
    expect(readdirSync(join(dir, "state")).sort()).toEqual([`${young}.log`, `${young}.state`]);
  });

  it("a refusal writes a refused state and no log", () => {
    const id = `${at}-${HEX}`;
    writeFileSync(join(dir, "requests", `fetch.${id}`), "");
    pickup(dir, { outcome: "refused", reason: "cooldown", now: at });
    expect(readdirSync(join(dir, "state"))).toEqual([`${id}.state`]);
  });

  it("readManualStatus reads what the pickup wrote", () => {
    const id = `${at}-${HEX}`;
    writeFileSync(join(dir, "requests", `fetch.${id}`), "");
    pickup(dir, { outcome: "failed", now: at, log: ["boom"] });
    const s = readManualStatus(env, NOW);
    expect(s.installed).toBe(true);
    if (!s.installed) return;
    expect(s.latest).toMatchObject({ id, kind: "fetch", outcome: "failed" });
    expect(s.latest?.log).toContain("boom");
  });

  it("writeRunActive and clearRunActive use the wrapper's marker grammar; resetSpool empties both dirs", () => {
    const root = join(base, "root");
    writeRunActive(root, "daily", at);
    expect(readFileSync(join(root, "data", "run-active"), "utf8")).toBe(`mode=daily started=${at}\n`);
    clearRunActive(root);
    expect(() => readFileSync(join(root, "data", "run-active"))).toThrow();
    writeFileSync(join(dir, "requests", "junk"), "");
    writeFileSync(join(dir, "state", "junk"), "");
    resetSpool(dir);
    expect(readdirSync(join(dir, "requests"))).toEqual([]);
    expect(readdirSync(join(dir, "state"))).toEqual([]);
  });
});
