// Client-safe: no src/core import. The two wrappers that hand a form action's result to the page's message rule
// (FR-018) after the await, so the first argument of `useActionState` stays a literal `guardAction(`.
import type { ActionFailure } from "./guard-action";
import type { MessageTone } from "./action-message";

type Result = { tone: MessageTone; code: string } | null;
type Settle = (result: { tone: MessageTone; text: string; code: string } | null) => void;

/** The action of a form: the result is settled on the action path (not from an effect: a keyed leaf may unmount). */
export function settledBy<S extends Result, P>(
  msg: { settle: Settle },
  action: (prev: S, payload: P) => Promise<S>,
  text: (s: NonNullable<S>) => string,
): (prev: S, payload: P) => Promise<S> {
  return async (prev, payload) => {
    const next = await action(prev, payload);
    if (next) msg.settle({ tone: next.tone, text: text(next), code: next.code });
    return next;
  };
}

/** The `onFail` of such a form: a stale or failed action is the last result too. */
export function settledFailBy<S extends Result>(
  msg: { settle: Settle },
  fail: (kind: ActionFailure, prev: S) => S,
  text: (s: NonNullable<S>) => string,
): (kind: ActionFailure, prev: S) => S {
  return (kind, prev) => {
    const next = fail(kind, prev);
    if (next) msg.settle({ tone: next.tone, text: text(next), code: next.code });
    return next;
  };
}
