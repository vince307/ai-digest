import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { channelLabels, labelFor } from "./channel-label";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("channelLabels", () => {
  it("maps channel ids to handles and falls back to the id", () => {
    const p = join(dir, "channels.json");
    writeFileSync(p, JSON.stringify({ "@foo": { channelId: "UC1", uploadsPlaylistId: "UU1" } }));
    const m = channelLabels(p);
    expect(labelFor(m, "UC1")).toBe("@foo");
    expect(labelFor(m, "UC9")).toBe("UC9");
  });

  it("returns an empty map for a missing or corrupt file", () => {
    expect(channelLabels(join(dir, "nope.json")).size).toBe(0);
    const p = join(dir, "bad.json");
    writeFileSync(p, "{not json");
    expect(channelLabels(p).size).toBe(0);
  });
});
