// portal-local.sh usage only: the serving itself is proven by `portal-local.sh smoke 3100` in the phase gate.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/portal-local.sh");
const run = (...args: string[]) => spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8" });

describe("portal-local.sh usage", () => {
  it.each([[[]], [["serve"]], [["bogus", "3100"]], [["serve", "80"]], [["smoke", "abc"]], [["serve", "70000"]]])(
    "exits 2 on bad arguments %j",
    (args) => {
      const r = run(...args);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("usage:");
    },
  );

  it.each(["3000", "4321"])("refuses protected port %s", (port) => {
    const r = run("smoke", port);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("protected");
  });
});
