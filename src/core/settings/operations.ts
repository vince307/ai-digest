import { createHash } from "node:crypto";
import { describeDbError } from "../portal/log";
import {
  insertVersion,
  pruneVersions,
  readSettingsState,
  setActive,
  setModelRow,
  setPoolRows,
  settingsDbPath,
} from "../db/settings";
import { imagePrompt } from "./defaults";
import { POOL_BOUNDS } from "./pool";
import { isSummaryModel, type PromptKind } from "./models";

type Env = Record<string, string | undefined>;

export type SettingsResult = { result: "ok" } | { result: "refused"; reason: string } | { result: "failed"; cause: string };

export const HISTORY_CAP = 20;
export const MAX_PROMPT_CHARS = 32_000;

const sha256 = (text: string): string => createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
const failed = (e: unknown): SettingsResult => ({ result: "failed", cause: describeDbError(e) });

/**
 * A store newer than the track is refused here, before any write: `openDatabase` would throw `DB_TOO_NEW` as well, but
 * a reader's verdict also covers a non-database file without touching it.
 */
function guardStore(env: Env): SettingsResult | null {
  if (settingsDbPath(env) === null) return failed(new Error("no engine root configured"));
  const state = readSettingsState(env);
  if (state.state === "too_new") return failed(Object.assign(new Error("settings.db is newer than the code"), { code: "DB_TOO_NEW" }));
  if (state.state === "unreadable") return failed(Object.assign(new Error("settings.db is unreadable"), { code: "SETTINGS_UNREADABLE" }));
  return null;
}

export function savePromptVersion(env: Env, kind: PromptKind, text: string, now: Date = new Date()): SettingsResult {
  if (text.trim() === "") return { result: "refused", reason: "empty" };
  if (text.length > MAX_PROMPT_CHARS) return { result: "refused", reason: "too_long" };
  if (text.includes("\0")) return { result: "refused", reason: "nul" };
  const refused = guardStore(env);
  if (refused) return refused;
  try {
    const state = readSettingsState(env);
    const activeId = state.state === "ok" ? state.active[kind] : "default";
    const activeText = activeId === "default" ? imagePrompt(kind).text : state.state === "ok" ? state.versions[kind].find((v) => v.id === activeId)?.text : undefined;
    if (activeText === text) return { result: "refused", reason: "unchanged" };
    const id = insertVersion(env, kind, text, sha256(text), "save", null, now);
    setActive(env, kind, id, now);
    pruneVersions(env, kind, HISTORY_CAP);
    return { result: "ok" };
  } catch (e) {
    return failed(e);
  }
}

export function restorePromptVersion(env: Env, kind: PromptKind, id: number, now: Date = new Date()): SettingsResult {
  const refused = guardStore(env);
  if (refused) return refused;
  try {
    const state = readSettingsState(env);
    const source = state.state === "ok" ? state.versions[kind].find((v) => v.id === id) : undefined;
    if (!source) return { result: "refused", reason: "not_found" };
    const newId = insertVersion(env, kind, source.text, source.sha256, "restore", source.id, now);
    setActive(env, kind, newId, now);
    pruneVersions(env, kind, HISTORY_CAP);
    return { result: "ok" };
  } catch (e) {
    return failed(e);
  }
}

export function resetPromptToDefault(env: Env, kind: PromptKind, now: Date = new Date()): SettingsResult {
  const refused = guardStore(env);
  if (refused) return refused;
  try {
    setActive(env, kind, "default", now);
    return { result: "ok" };
  } catch (e) {
    return failed(e);
  }
}

export function setModel(env: Env, id: string, now: Date = new Date()): SettingsResult {
  if (!isSummaryModel(id)) return { result: "refused", reason: "unknown_model" };
  const refused = guardStore(env);
  if (refused) return refused;
  try {
    setModelRow(env, id, now);
    return { result: "ok" };
  } catch (e) {
    return failed(e);
  }
}

/** Both pool sizes at once; refusals come before any write, so the store is created only on `ok`. */
export function setPool(env: Env, sizes: { thread: number; day: number }, now: Date = new Date()): SettingsResult {
  const { thread, day } = sizes;
  if (!Number.isInteger(thread) || !Number.isInteger(day)) return { result: "refused", reason: "invalid_input" };
  if (thread < POOL_BOUNDS.thread.min || thread > POOL_BOUNDS.thread.max || day < POOL_BOUNDS.day.min || day > POOL_BOUNDS.day.max || thread > day) {
    return { result: "refused", reason: "out_of_range" };
  }
  const refused = guardStore(env);
  if (refused) return refused;
  try {
    setPoolRows(env, thread, day, now);
    return { result: "ok" };
  } catch (e) {
    return failed(e);
  }
}
