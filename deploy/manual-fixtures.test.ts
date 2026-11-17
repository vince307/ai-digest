import { describe, expect, it } from "vitest";
import { parseStateLine } from "../src/core/manual/status";
import { ID_EXAMPLE, KINDS, REASONS, REQUEST_NAME, STATE_FIXTURES } from "./manual-fixtures";

describe("manual-run grammar: the portal parser reads every wrapper fixture", () => {
  it.each(STATE_FIXTURES.map((f) => [f.name, f] as const))("%s", (_name, f) => {
    const got = parseStateLine(f.line);
    expect(got).not.toBeNull();
    expect(got).toMatchObject({ id: ID_EXAMPLE, kind: f.input.kind, state: f.state });
    expect(got?.reason ?? null).toBe(f.input.reason ?? null);
    expect(got?.exit ?? null).toBe(f.input.exit ?? null);
  });

  it("accepts one trailing newline only", () => {
    const line = STATE_FIXTURES[0]!.line;
    expect(parseStateLine(`${line}\n`)).not.toBeNull();
    expect(parseStateLine(`${line}\n${line}\n`)).toBeNull();
    expect(parseStateLine(`${line}\n\n`)).toBeNull();
  });

  const base = STATE_FIXTURES[1]!.line; // fetch done
  it.each([
    ["an extra key", `${base} extra=1`],
    ["a missing key", base.replace(" reason=-", "")],
    ["an unknown state", base.replace("state=done", "state=queued")],
    ["an unknown reason", base.replace("reason=-", "reason=because")],
    ["a non-numeric epoch", base.replace("requested=1700000000", "requested=soon")],
    ["an exit above 255", base.replace("exit=0", "exit=256")],
    ["an unknown kind", base.replace("kind=fetch", "kind=send")],
    ["a bad id", base.replace(ID_EXAMPLE, "x")],
    ["over 512 bytes", `${base} ${"a".repeat(600)}`],
    ["an empty string", ""],
  ])("refuses %s", (_n, line) => {
    expect(parseStateLine(line)).toBeNull();
  });

  it("covers every kind and reason of the shared file", () => {
    for (const reason of REASONS) {
      const line = base.replace("state=done", "state=refused").replace("reason=-", `reason=${reason}`);
      expect(parseStateLine(line)?.reason).toBe(reason);
    }
    for (const kind of KINDS) expect(new RegExp(REQUEST_NAME).test(`${kind}.${ID_EXAMPLE}`)).toBe(true);
  });
});
