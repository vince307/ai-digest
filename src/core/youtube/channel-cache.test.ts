import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createChannelCache } from "./channel-cache";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cache-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("a missing file is an empty cache and a set survives a new instance", () => {
  const path = join(dir, "nested", "channels.json");
  const warnings: string[] = [];
  const a = createChannelCache(path, (m) => warnings.push(m));
  expect(a.get("@x")).toBeUndefined();
  a.set("@x", { channelId: "UC1", uploadsPlaylistId: "UU1" });
  expect(createChannelCache(path, () => {}).get("@x")).toEqual({ channelId: "UC1", uploadsPlaylistId: "UU1" });
  expect(warnings).toEqual([]);
  expect(readdirSync(join(dir, "nested"))).toEqual(["channels.json"]);
});
