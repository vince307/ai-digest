import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs } from "@/core/db/settings";
import { engineMigrationsDir, openDatabase } from "@/core/db/open";
import { clearReadOnlyHandles } from "@/core/db/read-only";
import { resetPortalLog } from "@/core/portal/log";
import { imagePrompt } from "@/core/settings/defaults";
import { restorePromptVersion, savePromptVersion, setModel } from "@/core/settings/operations";
import { seedItems, IDS } from "@/core/status/items.fixture";
import { settingsProps } from "./settings-props";

const YAML = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 240
  max_age_days: 14
`;
let root: string;
let env: Record<string, string | undefined>;
let lines: string[];
const log = { logError: (l: string) => void lines.push(l) };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-props-"));
  mkdirSync(join(root, "data"));
  writeFileSync(join(root, "sources.yaml"), YAML);
  env = { AI_DIGEST_ROOT: root };
  lines = [];
  resetPortalLog();
});
afterEach(() => {
  closeSettingsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("settingsProps", () => {
  it("with no settings store shows the filters, the default model and the image prompts", () => {
    const v = settingsProps(env, log);
    expect(v.filters).toMatchObject({ state: "ok", minDurationSec: 240, maxAgeDays: 14 });
    expect(v.filters.bounds).toEqual({ minDurationSec: [1, 3600], maxAgeDays: [1, 60] });
    expect(v.model).toMatchObject({ state: "ok", current: "claude-sonnet-5-5", source: "image" });
    expect(v.model.options.map((o) => o.id)).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(v.prompts.map((p) => p.kind)).toEqual(["summarise", "summarise-post"]);
    for (const p of v.prompts) {
      expect(p).toMatchObject({ state: "ok", activeId: "default", versions: [], maxChars: 32000 });
      expect(p.text).toBe(imagePrompt(p.kind).text);
    }
    expect(lines).toEqual([]);
  });

  it("shows the active version text, the list with the active mark and the chosen model", () => {
    savePromptVersion(env, "summarise", "Pierwszy", new Date("2026-11-17T10:00:00Z"));
    savePromptVersion(env, "summarise", "Drugi", new Date("2026-11-17T10:01:00Z"));
    const first = settingsProps(env, log).prompts[0]!.versions.at(-1)!;
    restorePromptVersion(env, "summarise", first.id, new Date("2026-11-17T10:02:00Z"));
    setModel(env, "claude-opus-5-5", new Date("2026-11-17T10:03:00Z"));
    const v = settingsProps(env, log);
    const p = v.prompts[0]!;
    expect(p.text).toBe("Pierwszy");
    expect(p.versions).toHaveLength(3);
    expect(p.versions.filter((x) => x.active)).toHaveLength(1);
    expect(p.versions[0]).toMatchObject({ origin: "restore", restoredFrom: first.id, active: true });
    expect(v.model).toMatchObject({ current: "claude-opus-5-5", source: "data" });
    expect(v.prompts[1]!.activeId).toBe("default");
  });

  it("a store newer than the code makes the model and prompts unavailable, keeps the filters, logs one word", () => {
    const raw = new Database(join(root, "data", "settings.db"));
    raw.pragma("user_version = 2");
    raw.close();
    const v = settingsProps(env, log);
    expect(v.model.state).toBe("unavailable");
    expect(v.prompts.map((p) => p.state)).toEqual(["unavailable", "unavailable"]);
    expect(v.filters.state).toBe("ok");
    expect(lines).toEqual(["portal: settings_db=too_new"]);
  });

  it("an unreadable sources file makes only the filters unavailable, with a fixed word", () => {
    writeFileSync(join(root, "sources.yaml"), "filters: [not, a, map");
    const v = settingsProps(env, log);
    expect(v.filters.state).toBe("unavailable");
    expect(v.model.state).toBe("ok");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^portal: settings_db=sources cause=[A-Za-z_]+$/);
  });

  it("lists the preview candidates from the engine database, by kind, and none without it", () => {
    expect(settingsProps(env, log).prompts.map((p) => p.candidates)).toEqual([[], []]);
    const db = openDatabase(join(root, "data", "ai-digest.db"), engineMigrationsDir);
    seedItems(db);
    db.close();
    const v = settingsProps(env, log);
    const [video, post] = v.prompts;
    expect(video!.candidates.length).toBeGreaterThan(0);
    expect(video!.candidates.length).toBeLessThanOrEqual(20);
    expect(video!.candidates[0]!.id).toBe(IDS.ready);
    expect(video!.candidates.map((c) => c.id)).not.toContain(IDS.postFull);
    expect(post!.candidates.map((c) => c.id)).toContain(IDS.postFull);
    for (const c of [...video!.candidates, ...post!.candidates]) expect(Object.keys(c).sort()).toEqual(["id", "title"]);
  });
});
