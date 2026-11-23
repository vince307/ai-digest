import type { ActionFailure } from "@/lib/guard-action";
import type { SettingsFormState } from "./types";

/** The state a settings form takes when its action threw: `stale` is the refresh prompt, `failed` the form's own sentence. */
export function settingsFail(kind: ActionFailure): SettingsFormState {
  return { tone: "error", code: kind === "skew" ? "stale" : "failed" };
}
