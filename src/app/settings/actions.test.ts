import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireSession: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { requireSession } from "@/app/session";
import { closeSettingsDbs, readSettingsState } from "@/core/db/settings";
import { resetPortalLog } from "@/core/portal/log";
import { revalidatePath } from "next/cache";
import {
  resetPromptAction,
  restorePromptAction,
  saveFiltersAction,
  savePoolAction,
  savePromptAction,
  setModelAction,
} from "./actions";

const SOURCES = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let logs: string[];
let errorSpy: ReturnType<typeof vi.spyOn>;
const saved = { ...process.env };
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const state = () => {
  const s = readSettingsState({ AI_DIGEST_ROOT: root });
  if (s.state !== "ok") throw new Error(s.state);
  return s;
};

beforeEach(() => {
  vi.clearAllMocks();
  resetPortalLog();
  root = mkdtempSync(join(tmpdir(), "settings-actions-"));
  mkdirSync(join(root, "data"));
  writeFileSync(join(root, "sources.yaml"), SOURCES);
  process.env.AI_DIGEST_ROOT = root;
  delete process.env.AI_DIGEST_ENGINE_ROOT;
  vi.mocked(requireSession).mockResolvedValue({ name: "s", value: "t", secure: false });
  logs = [];
  errorSpy = vi.spyOn(console, "error").mockImplementation((l: string) => void logs.push(String(l)));
});
afterEach(() => {
  errorSpy.mockRestore();
  closeSettingsDbs();
  process.env = { ...saved };
  rmSync(root, { recursive: true, force: true });
});

describe("settings actions", () => {
  it("every action checks the session before it does anything", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("NEXT_REDIRECT"));
    const calls = [
      saveFiltersAction(null, form({ minDurationSec: "100", maxAgeDays: "5" })),
      setModelAction(null, form({ model: "claude-opus-5-5" })),
      savePromptAction(null, form({ kind: "summarise", text: "x" })),
      restorePromptAction(null, form({ kind: "summarise", versionId: "1" })),
      resetPromptAction(null, form({ kind: "summarise" })),
      savePoolAction(null, form({ thread: "50000", day: "400000" })),
    ];
    for (const c of calls) await expect(c).rejects.toThrow("NEXT_REDIRECT");
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(existsSync(join(root, "data", "sources.yaml"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it("savePromptAction stores the version, journals one fixed line, never the text, and revalidates", async () => {
    const secret = "TAJNY-PROMPT-123";
    const r = await savePromptAction(null, form({ kind: "summarise", text: secret }));
    expect(r).toEqual({ tone: "ok", code: "prompt_saved" });
    expect(state().versions.summarise[0]!.text).toBe(secret);
    expect(logs).toEqual(["portal: settings_save=ok kind=prompt"]);
    expect(logs.join("\n")).not.toContain(secret);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
  });

  it("savePromptAction stores the form's CRLF line breaks as LF, the editor's and the engine's line ending", async () => {
    expect(await savePromptAction(null, form({ kind: "summarise", text: "Linia 1\r\nLinia 2\rLinia 3\n" }))).toEqual({
      tone: "ok",
      code: "prompt_saved",
    });
    expect(state().versions.summarise[0]!.text).toBe("Linia 1\nLinia 2\nLinia 3\n");
  });

  it("a refused prompt answers a reason word, journals it and writes nothing", async () => {
    expect(await savePromptAction(null, form({ kind: "summarise", text: "   " }))).toEqual({
      tone: "warning",
      code: "empty",
    });
    expect(await savePromptAction(null, form({ kind: "nope", text: "x" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(logs).toEqual([
      "portal: settings_save=refused kind=prompt reason=empty",
      "portal: settings_save=refused kind=prompt reason=invalid_input",
    ]);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("restore copies the clicked version forward; reset returns to the default", async () => {
    await savePromptAction(null, form({ kind: "summarise", text: "A" }));
    await savePromptAction(null, form({ kind: "summarise", text: "B" }));
    const first = state().versions.summarise.at(-1)!;
    expect(first.text).toBe("A");
    expect(await restorePromptAction(null, form({ kind: "summarise", versionId: String(first.id) }))).toEqual({
      tone: "ok",
      code: "restored",
    });
    const s = state();
    expect(s.versions.summarise.find((v) => v.id === s.active.summarise)).toMatchObject({
      text: "A",
      origin: "restore",
      restoredFrom: first.id,
    });
    expect(await restorePromptAction(null, form({ kind: "summarise", versionId: "9999" }))).toEqual({
      tone: "warning",
      code: "not_found",
    });
    expect(await resetPromptAction(null, form({ kind: "summarise" }))).toEqual({ tone: "ok", code: "reset" });
    expect(state().active.summarise).toBe("default");
    expect(logs.at(-1)).toBe("portal: settings_save=ok kind=default");
  });

  it("setModelAction accepts a listed model and refuses any other", async () => {
    expect(await setModelAction(null, form({ model: "claude-opus-5-5" }))).toEqual({ tone: "ok", code: "model_saved" });
    expect(state().model).toBe("claude-opus-5-5");
    expect(await setModelAction(null, form({ model: "gpt-4" }))).toEqual({ tone: "warning", code: "unknown_model" });
    expect(logs).toEqual([
      "portal: settings_save=ok kind=model",
      "portal: settings_save=refused kind=model reason=unknown_model",
    ]);
  });

  it("saveFiltersAction writes the data store only; a value out of range is refused and writes nothing", async () => {
    expect(await saveFiltersAction(null, form({ minDurationSec: "9999", maxAgeDays: "5" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(await saveFiltersAction(null, form({ minDurationSec: "abc", maxAgeDays: "5" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(existsSync(join(root, "data", "sources.yaml"))).toBe(false);
    expect(await saveFiltersAction(null, form({ minDurationSec: "300", maxAgeDays: "7" }))).toEqual({
      tone: "ok",
      code: "filters_saved",
    });
    const written = readFileSync(join(root, "data", "sources.yaml"), "utf8");
    expect(written).toContain("min_duration_sec: 300");
    expect(written).toContain("max_age_days: 7");
    expect(readFileSync(join(root, "sources.yaml"), "utf8")).toBe(SOURCES);
    expect(logs).toEqual([
      "portal: settings_save=refused kind=filters reason=out_of_range",
      "portal: settings_save=refused kind=filters reason=invalid_input",
      "portal: settings_save=ok kind=filters",
    ]);
  });
});

describe("savePoolAction", () => {
  it("stores both sizes, journals one fixed line and revalidates", async () => {
    const r = await savePoolAction(null, form({ thread: "50000", day: "400000" }));
    expect(r).toEqual({ tone: "ok", code: "pool_saved" });
    expect(logs).toEqual(["portal: settings_save=ok kind=pool"]);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
    expect(readFileSync(join(root, "data", "settings.db")).length).toBeGreaterThan(0);
  });

  it("refuses a non-number and an out-of-range or inverted pair before any write", async () => {
    expect(await savePoolAction(null, form({ thread: "abc", day: "400000" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(await savePoolAction(null, form({ thread: "5", day: "400000" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(await savePoolAction(null, form({ thread: "500000", day: "400000" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(logs).toEqual([
      "portal: settings_save=refused kind=pool reason=invalid_input",
      "portal: settings_save=refused kind=pool reason=out_of_range",
      "portal: settings_save=refused kind=pool reason=out_of_range",
    ]);
  });
});
