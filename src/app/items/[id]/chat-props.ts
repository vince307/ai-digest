import { chatAvailability, faultWord, threadPoolRefusal, type Availability } from "../../../core/chat/guards";
import { completeAnswers } from "../../../core/chat/complete-answers";
import { fakeAccepted } from "../../../core/chat/query-source";
import { listThreads, readThread } from "../../../core/db/chat";
import { sumThreadTokens, sumTokensSince, type Totals } from "../../../core/db/usage";
import { warsawMidnight } from "../../../core/usage/warsaw-day";
import { readPoolSizes, type PoolSizes } from "../../../core/settings/pool";
import { portalLog, type LogDeps } from "../../../core/portal/log";
import { formatWarsawTime } from "../../../core/status/format";
import type { ItemDetail } from "../../../core/status/items";
import type { AvailabilityView, ChatPaneProps, UsageView } from "./chat/types";

type Env = Record<string, string | undefined>;

/** The serialisable form of a guard answer (the time as Warsaw text). */
export function availabilityView(avail: Availability, sizes?: PoolSizes): AvailabilityView {
  if (avail.state === "pool_thread") return { state: "pool_thread", size: sizes?.thread ?? null };
  if (avail.state === "pool_day") {
    return { state: "pool_day", size: sizes?.day ?? null, until: avail.until ? formatWarsawTime(avail.until) : null };
  }
  if (avail.state === "window" || avail.state === "paused") {
    return { state: avail.state, until: avail.until ? formatWarsawTime(avail.until) : null };
  }
  if (avail.state === "disabled") return { state: "disabled", reason: avail.reason };
  return { state: avail.state };
}

const known = (t: Totals): number | null => (t.calls > 0 && t.unmeasured === t.calls ? null : t.tokens);

/**
 * The meter: the open thread's tokens against the thread pool, today's chat, share and preview tokens against the day
 * pool, and the day's USD estimate. A `usage.db` or pool fault degrades the meter alone (the guards already refuse the
 * turn when it matters); an unknown count is null, never 0.
 */
export function usageView(env: Env, threadId: number | null, now: Date, log?: LogDeps): UsageView {
  try {
    const sizes = readPoolSizes(env);
    const day = sumTokensSince(env, warsawMidnight(now), ["chat", "share", "preview"]);
    const thread = threadId === null ? null : sumThreadTokens(env, threadId);
    return {
      thread: thread && { tokens: known(thread), pool: sizes.thread },
      day: { tokens: known(day), pool: sizes.day },
      costUsd: known(day) === null ? null : day.costUsd,
    };
  } catch (e) {
    portalLog(faultWord(e, "usage_db=error"), { error: e }, log);
    return "unavailable";
  }
}

/** The chat pane's props for one item (a request-time, read-only pass); `thread` is the `?thread=` id or null. */
export function chatProps(
  env: Env,
  itemId: string,
  thread: number | null,
  item: ItemDetail,
  now: Date,
  log?: LogDeps,
): ChatPaneProps {
  try {
    const fake = fakeAccepted(env);
    const avail = chatAvailability(env, item, now, { fake, claudeExecutable: fake ? null : undefined });
    const threads = listThreads(env, itemId);
    // The first thread in store order (pinned, then newest) is the default; another item's or an unknown id selects none.
    const wanted = thread ?? threads[0]?.id ?? null;
    const view = wanted !== null && threads.some((t) => t.id === wanted) ? readThread(env, wanted, now) : null;
    // The thread pool only over an ok availability, for the selected thread; a new thread counts 0.
    let effective: Availability | { state: "pool_thread" } = avail;
    if (avail.state === "ok" && view && threadPoolRefusal(env, view.thread.id).state === "pool_thread")
      effective = { state: "pool_thread" };
    const availability = availabilityView(
      effective,
      effective.state === "pool_thread" || effective.state === "pool_day" ? readPoolSizes(env) : undefined,
    );
    return {
      itemId,
      threads: threads.map((t) => ({ id: t.id, title: t.title, pinned: t.pinned })),
      selected: view && {
        id: view.thread.id,
        title: view.thread.title,
        pinned: view.thread.pinned,
        turns: view.turns.map((t) => ({
          id: t.user.id,
          question: t.user.content,
          answers: t.versions.map((v) => ({ id: v.id, content: v.content, status: v.status, reason: v.reason })),
        })),
      },
      availability,
      shareable: view !== null && completeAnswers(view.turns).length > 0,
      usage: usageView(env, view ? view.thread.id : null, now, log),
    };
  } catch (e) {
    // A chat.db that cannot be read (newer than the code, corrupt, busy) takes down the pane, never the item page (F6).
    portalLog(faultWord(e, "chat_db=error"), { error: e }, log);
    return {
      itemId,
      threads: [],
      selected: null,
      availability: { state: "unavailable" },
      shareable: false,
      usage: "unavailable",
    };
  }
}
