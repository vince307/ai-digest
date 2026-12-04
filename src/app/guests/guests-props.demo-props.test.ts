import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeGuestsDbs, insertGuest, openGuestsWriter } from "@/core/db/guests";
import { guestsProps } from "./guests-props";

const SECRET = "secret-guest@firma.test";
let root: string;
let env: Record<string, string | undefined>;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "guests-demo-props-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ROOT: root };
  insertGuest(openGuestsWriter(env), SECRET, new Date("2026-11-20T10:00:00Z"));
});
afterEach(() => {
  closeGuestsDbs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("guestsProps for a demo visitor", () => {
  it("the owner variant carries the real address (so the demo test proves something)", () => {
    expect(JSON.stringify(guestsProps(env, new Date("2026-11-21T10:00:00Z"), "owner"))).toContain(SECRET);
  });

  it("the serialised demo props hold only the fixed example rows, marked as examples", () => {
    const props = guestsProps(env, new Date("2026-11-21T10:00:00Z"), "demo");
    const json = JSON.stringify(props);
    expect(json).not.toContain(SECRET);
    expect(json).not.toContain("firma.test");
    for (const a of json.match(/[\w.+-]+@[\w.-]+/g) ?? []) expect(a.endsWith("@przyklad.pl")).toBe(true);
    expect(props.state).toBe("ok");
    if (props.state === "ok") {
      expect(props.rows.map((r) => r.status).sort()).toEqual(["active", "invited"]);
      expect(props.rows.every((r) => r.example === true)).toBe(true);
    }
  });

  it("never opens the guest store for a demo visitor (works with no root at all)", () => {
    const props = guestsProps({ AI_DIGEST_ROOT: "/nonexistent-demo-root" }, new Date(), "demo");
    expect(props.state).toBe("ok");
  });
});
