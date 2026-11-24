// The one wrapper for a Server Action call on the client: a throw becomes a value and one client-error report.
// Client-safe: no src/core import. Next's own control flow (a `redirect()` or `notFound()` the action throws, which the
// client reports as a rejection) is rethrown first, through the public `unstable_rethrow`, so a login confirm still
// navigates; only then is the throw classified (plan review F1).
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { reportClientError } from "./client-error";

export type ActionFailure = "skew" | "failed";

function classify(e: unknown): ActionFailure {
  unstable_rethrow(e);
  const kind = unstable_isUnrecognizedActionError(e) ? "skew" : "failed";
  void reportClientError({ kind: kind === "skew" ? "action_skew" : "action_reject", error: e });
  return kind;
}

/**
 * For a catch that keeps its own copy: rethrows Next control flow, else reports one `action_skew` or `action_reject`
 * and returns which one it was (`skew` when the server no longer knows the action).
 */
export function reportActionFailure(e: unknown): ActionFailure {
  return classify(e);
}

/**
 * Wraps a `useActionState` action. `onFail` returns a value of the form's own state type, so the form keeps its
 * generic and its success/refusal rendering; `skew` means the server no longer knows the action (a deploy happened).
 */
export function guardAction<S, P = FormData>(
  action: (prev: S, payload: P) => Promise<S>,
  onFail: (kind: ActionFailure, prev: S) => S,
): (prev: S, payload: P) => Promise<S> {
  return async (prev, payload) => {
    try {
      return await action(prev, payload);
    } catch (e) {
      return onFail(classify(e), prev);
    }
  };
}

/** For a direct `await action(...)`: the value, or the classified failure; Next control flow is rethrown. */
export async function callGuarded<T>(
  fn: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; kind: ActionFailure }> {
  try {
    return { ok: true, value: await fn() };
  } catch (e) {
    return { ok: false, kind: classify(e) };
  }
}
