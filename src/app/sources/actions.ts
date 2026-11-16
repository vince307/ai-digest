"use server";

import { revalidatePath } from "next/cache";
import { portalLog } from "../../core/portal/log";
import { engineRoot } from "../../core/status/engine-root";
import { addSource, removeSource, type AddResult, type RemoveResult } from "../../core/sources/operations";
import { requireSession } from "../session";
import type { SourceFormState } from "./types";

let events = 0;

/** One fixed-word line per result: never the input, a URL, a key or text from the network. Each result is an event, so no dedup. */
function logEvent(event: string, detail: string): void {
  portalLog(event, { detail, dedupKey: `${event}#${++events}` });
}

/** Longer than any channel or feed address: refused as invalid input before any parsing. */
const MAX_INPUT = 2048;

const inputOf = (data: FormData): string => {
  const value = data?.get?.("input");
  return typeof value === "string" && value.length <= MAX_INPUT ? value : "";
};

function addState(result: AddResult): { state: SourceFormState; word: string; kind: string } {
  switch (result.status) {
    case "added":
      return {
        state:
          result.warnings.length > 0
            ? { tone: "warning", code: "added", warnings: [...result.warnings] }
            : { tone: "ok", code: "added" },
        word: "added",
        kind: result.kind,
      };
    case "refused":
      return {
        state: { tone: "warning", code: result.reason },
        word: result.reason === "blocked_address" ? "blocked" : "refused",
        kind: result.kind,
      };
    case "unavailable":
      return { state: { tone: "error", code: "no_key" }, word: "unavailable", kind: result.kind };
    case "temporary":
      return { state: { tone: "error", code: "temporary" }, word: "temporary", kind: result.kind };
    case "busy":
      return { state: { tone: "error", code: "busy" }, word: "busy", kind: "unknown" };
    case "failed":
      return { state: { tone: "error", code: "failed" }, word: "failed", kind: "unknown" };
  }
}

function removeState(result: RemoveResult): { state: SourceFormState; word: string } {
  switch (result.status) {
    case "removed":
      return { state: { tone: "ok", code: "removed" }, word: "removed" };
    case "refused":
      return { state: { tone: "warning", code: result.reason }, word: "refused" };
    case "busy":
      return { state: { tone: "error", code: "busy" }, word: "busy" };
    case "failed":
      return { state: { tone: "error", code: "failed" }, word: "failed" };
  }
}

// Each action is the thin edge of the core: the session first (FR-015, Data access layer), then the same operation the CLI runs.
export async function addSourceAction(_prev: SourceFormState, data: FormData): Promise<SourceFormState> {
  await requireSession();
  const root = engineRoot(process.env);
  if (root === null) {
    logEvent("source_add", "result=unavailable kind=unknown");
    return { tone: "error", code: "unavailable" };
  }
  let mapped: ReturnType<typeof addState>;
  try {
    mapped = addState(await addSource({ root, env: process.env, fetch }, inputOf(data)));
  } catch {
    mapped = { state: { tone: "error", code: "failed" }, word: "failed", kind: "unknown" };
  }
  logEvent("source_add", `result=${mapped.word} kind=${mapped.kind}`);
  if (mapped.word === "added") revalidateSources();
  return mapped.state;
}

export async function removeSourceAction(_prev: SourceFormState, data: FormData): Promise<SourceFormState> {
  await requireSession();
  const root = engineRoot(process.env);
  if (root === null) {
    logEvent("source_remove", "result=failed");
    return { tone: "error", code: "unavailable" };
  }
  let mapped: ReturnType<typeof removeState>;
  try {
    mapped = removeState(await removeSource({ root, env: process.env, fetch }, inputOf(data)));
  } catch {
    mapped = { state: { tone: "error", code: "failed" }, word: "failed" };
  }
  logEvent("source_remove", `result=${mapped.word}`);
  if (mapped.word === "removed") revalidateSources();
  return mapped.state;
}

function revalidateSources(): void {
  revalidatePath("/sources");
  revalidatePath("/");
}
