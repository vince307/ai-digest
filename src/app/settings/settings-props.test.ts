import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs } from "@/core/db/settings";
import { engineMigrationsDir, openDatabase } from "@/core/db/open";
import { clearReadOnlyHandles } from "@/core/db/read-only";
import { closeNewsletterDbs, newsletterDbPath, openNewsletterWriter } from "@/core/db/newsletter";
import { recordSignup } from "@/core/db/newsletter";
import { closeUsageDbs, recordCall } from "@/core/db/usage";
import { resetPortalLog } from "@/core/portal/log";
import { imagePrompt } from "@/core/settings/defaults";
import { restorePromptVersion, savePromptVersion, setModel, setPool, setRecipients } from "@/core/settings/operations";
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
  closeUsageDbs();
  closeNewsletterDbs();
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

  it("a stored active pointer with no version logs dangling_active once per kind and still shows the default", () => {
    savePromptVersion(env, "summarise", "Pierwszy", new Date("2026-11-17T10:00:00Z"));
    closeSettingsDbs();
    const raw = new Database(join(root, "data", "settings.db"));
    raw.prepare("DELETE FROM prompt_versions").run();
    raw.close();
    const v = settingsProps(env, log);
    settingsProps(env, log);
    expect(lines.filter((l) => l.startsWith("portal: settings_db=dangling_active"))).toEqual([
      "portal: settings_db=dangling_active kind=summarise",
    ]);
    expect(v.prompts[0]).toMatchObject({ state: "ok", activeId: "default" });
    expect(v.prompts[0]!.text).toBe(imagePrompt("summarise").text);
  });

  it("a valid pointer and the default pointer log nothing", () => {
    savePromptVersion(env, "summarise", "Pierwszy", new Date("2026-11-17T10:00:00Z"));
    settingsProps(env, log);
    expect(lines).toEqual([]);
  });

  it("a store newer than the code makes the model and prompts unavailable, keeps the filters, logs one word", () => {
    const raw = new Database(join(root, "data", "settings.db"));
    raw.pragma("user_version = 2");
    raw.close();
    const v = settingsProps(env, log);
    expect(v.model.state).toBe("unavailable");
    expect(v.prompts.map((p) => p.state)).toEqual(["unavailable", "unavailable"]);
    expect(v.filters.state).toBe("ok");
    // The state line, then the pool's and the recipients' own reads, each with the store's Name CODE.
    expect(lines).toEqual([
      "portal: settings_db=too_new | Error DB_TOO_NEW",
      "portal: settings_db=error | Error DB_TOO_NEW",
      "portal: settings_db=recipients | Error DB_TOO_NEW",
    ]);
  });

  it("a non-database file logs the store's identity in the tail", () => {
    writeFileSync(join(root, "data", "settings.db"), "not a database at all, just text".repeat(20));
    settingsProps(env, log);
    expect(lines).toContain("portal: settings_db=unreadable | SqliteError SQLITE_NOTADB");
  });

  it("an unreadable sources file makes only the filters unavailable, with a fixed word", () => {
    writeFileSync(join(root, "sources.yaml"), "filters: [not, a, map");
    const v = settingsProps(env, log);
    expect(v.filters.state).toBe("unavailable");
    expect(v.model.state).toBe("ok");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^portal: sources=[A-Za-z_]+$/);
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

describe("settingsProps pool", () => {
  const NOW = new Date("2026-11-17T11:00:00.000Z");
  const call = () =>
    recordCall(
      env,
      {
        source: "chat",
        outcome: "ok",
        measured: "full",
        model: "m",
        input: 700,
        output: 300,
        cacheRead: 0,
        cacheCreation: 0,
        costUsd: 0.2,
        numTurns: 1,
        durationMs: 1,
        isError: false,
        subtype: "success",
      },
      NOW,
    );

  it("the defaults and an empty day with no stores", () => {
    const v = settingsProps(env, log, NOW);
    expect(v.pool).toMatchObject({
      state: "ok",
      thread: 200_000,
      day: 1_000_000,
      source: "default",
      today: { tokens: 0, calls: 0 },
    });
    expect(v.pool.bounds).toEqual({ thread: [10_000, 5_000_000], day: [50_000, 50_000_000] });
  });

  it("stored sizes and today's use from usage.db", () => {
    setPool(env, { thread: 60_000, day: 300_000 });
    call();
    const v = settingsProps(env, log, NOW);
    expect(v.pool).toMatchObject({
      state: "ok",
      thread: 60_000,
      day: 300_000,
      source: "data",
      today: { tokens: 1000, calls: 1 },
    });
  });

  it("a settings.db newer than the code makes only the pool unavailable; a bad usage.db only drops today's use", () => {
    const raw = new Database(join(root, "data", "usage.db"));
    raw.pragma("user_version = 9");
    raw.close();
    expect(settingsProps(env, log, NOW).pool).toMatchObject({ state: "ok", today: null });
    // The unreadable usage store is journaled (it was silent: the card just lost today's figure).
    expect(lines.filter((l) => l.startsWith("portal: usage_db=error"))).toHaveLength(1);
    const s = new Database(join(root, "data", "settings.db"));
    s.pragma("user_version = 9");
    s.close();
    expect(settingsProps(env, log, NOW).pool.state).toBe("unavailable");
    expect(lines.filter((l) => /^portal: settings_db=error \| \w+ [A-Z_]+$/.test(l))).toHaveLength(1);
  });
});

describe("settingsProps recipients", () => {
  it("is the server state with no stored list, and never reads MAIL_TO", () => {
    const v = settingsProps({ ...env, MAIL_TO: "zzserver@reader.invalid" }, log).recipients;
    expect(v).toEqual({ state: "ok", source: "server", text: "", count: 0, max: 10, testCap: 5 });
    expect(JSON.stringify(v)).not.toContain("zzserver");
  });

  it("shows the stored list and its count", () => {
    setRecipients(env, "zza@reader.invalid; zzb@reader.invalid");
    expect(settingsProps(env, log).recipients).toMatchObject({
      state: "ok",
      source: "data",
      text: "zza@reader.invalid,zzb@reader.invalid",
      count: 2,
    });
  });

  it("is unavailable on a broken store (journaled once by the store word) and on a stored value the parser refuses", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database at all, just text".repeat(20));
    expect(settingsProps(env, log).recipients.state).toBe("unavailable");
    expect(lines.filter((l) => l.startsWith("portal: settings_db=unreadable"))).toHaveLength(1);
    // The recipients read fault carries the store's own Name CODE, once.
    expect(lines.filter((l) => /^portal: settings_db=recipients \| \w+ SQLITE_\w+$/.test(l))).toHaveLength(1);
  });
});

describe("settingsProps subscribers", () => {
  it("an absent store is zeros with the cap, creates nothing and logs nothing", () => {
    const v = settingsProps(env, log);
    expect(v.subscribers).toEqual({ state: "ok", confirmed: 0, pending: 0, limit: 50 });
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(lines).toEqual([]);
  });

  it("counts a pending row, exposes no address, and a broken store is „niedostępne” with one fixed line", () => {
    const db = openNewsletterWriter(env);
    recordSignup(db, "zzsub-1@reader.invalid", new Date());
    closeNewsletterDbs();
    clearReadOnlyHandles();
    const v = settingsProps(env, log);
    expect(v.subscribers).toMatchObject({ state: "ok", confirmed: 0, pending: 1 });
    expect(JSON.stringify(v.subscribers)).not.toContain("@");
    closeNewsletterDbs();
    clearReadOnlyHandles();
    writeFileSync(newsletterDbPath(env)!, "not a database at all, just text".repeat(20));
    const bad = settingsProps(env, log);
    expect(bad.subscribers.state).toBe("unavailable");
    expect(lines.filter((l) => l.includes("newsletter_db="))).toEqual([
      expect.stringMatching(/^portal: newsletter_db=(unavailable|busy)$/),
    ]);
    expect(lines.join("\n")).not.toContain("zzsub");
  });
});
