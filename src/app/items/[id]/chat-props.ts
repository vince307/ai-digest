import { chatAvailability, type Availability } from "../../../core/chat/guards";
import { completeAnswers } from "../../../core/chat/complete-answers";
import { fakeAccepted } from "../../../core/chat/query-source";
import { listThreads, readThread } from "../../../core/db/chat";
import { portalLog, type LogDeps } from "../../../core/portal/log";
import { formatWarsawTime } from "../../../core/status/format";
import type { ItemDetail } from "../../../core/status/items";
import type { AvailabilityView, ChatPaneProps } from "./chat/types";

type Env = Record<string, string | undefined>;

/** The serialisable form of a guard answer (the time as Warsaw text). */
export function availabilityView(avail: Availability): AvailabilityView {
  if (avail.state === "window" || avail.state === "paused") {
    return { state: avail.state, until: avail.until ? formatWarsawTime(avail.until) : null };
  }
  if (avail.state === "disabled") return { state: "disabled", reason: avail.reason };
  return { state: avail.state };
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
    const availability = availabilityView(avail);
    const threads = listThreads(env, itemId);
    // The first thread in store order (pinned, then newest) is the default; another item's or an unknown id selects none.
    const wanted = thread ?? threads[0]?.id ?? null;
    const view = wanted !== null && threads.some((t) => t.id === wanted) ? readThread(env, wanted, now) : null;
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
    };
  } catch (e) {
    // A chat.db that cannot be read (newer than the code, corrupt, busy) takes down the pane, never the item page (F6).
    portalLog("chat_db=error", { error: e }, log);
    return { itemId, threads: [], selected: null, availability: { state: "unavailable" }, shareable: false };
  }
}
