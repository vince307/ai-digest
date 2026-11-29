import type { ActionFailure } from "@/lib/guard-action";
import type { ActionMessageHandle } from "@/components/reading-desk/action-message";
import { settledBy, settledFailBy } from "@/lib/settle-action";
import { formText } from "./copy";

type Result = { tone: "ok" | "warning" | "error"; code: string } | null;

/**
 * The action of a settings form, passing its result to the page's message rule (FR-018) after the await. The first
 * argument of `useActionState` stays a literal `guardAction(`, so the form writes `guardAction(settled(msg, action), …)`.
 * `text` replaces the default sentence of the code (the recipients and test-mail cards).
 */
export function settled<S extends Result, P>(
  msg: Pick<ActionMessageHandle, "settle">,
  action: (prev: S, payload: P) => Promise<S>,
  text: (s: NonNullable<S>) => string = (s) => formText(s.code),
): (prev: S, payload: P) => Promise<S> {
  return settledBy(msg, action, text);
}

/** The `onFail` of such a form: the failure state is settled the same way, so a stale or failed action is the last result. */
export function settledFail<S extends Result>(
  msg: Pick<ActionMessageHandle, "settle">,
  fail: (kind: ActionFailure, prev: S) => S,
  text: (s: NonNullable<S>) => string = (s) => formText(s.code),
): (kind: ActionFailure, prev: S) => S {
  return settledFailBy(msg, fail, text);
}
