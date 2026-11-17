import { chatAvailability, faultWord } from "../../../core/chat/guards";
import { readPoolSizes } from "../../../core/settings/pool";
import { fakeAccepted } from "../../../core/chat/query-source";
import { completeAnswers } from "../../../core/chat/complete-answers";
import { listThreads, readThread } from "../../../core/db/chat";
import { latestShare, recentRecipients, settleStaleShares, type Share } from "../../../core/db/share";
import { readTransportConfig } from "../../../core/mail/smtp";
import { portalLog, type LogDeps } from "../../../core/portal/log";
import { formatWarsawTime } from "../../../core/status/format";
import type { ItemDetail } from "../../../core/status/items";
import { availabilityView } from "./chat-props";
import type { SharePageView, ShareView } from "./share/types";

type Env = Record<string, string | undefined>;

function shareView(s: Share): ShareView {
  return {
    id: s.id,
    status: s.status,
    reason: s.reason,
    subject: s.subject,
    markdown: s.markdown,
    edited: s.edited,
    language: s.language,
    recipientsText: (s.recipients ?? []).join(", "),
    sentAt: s.sentAt ? formatWarsawTime(new Date(s.sentAt)) : null,
  };
}

/**
 * The share page's view of one item and thread (a request-time pass; `thread` is the `?thread=` id or null for the
 * newest). A chat store or a share store that cannot be read degrades to `unavailable` with one journal line, never a
 * crash of the page.
 */
export function shareProps(
  env: Env,
  itemId: string,
  thread: number | null,
  item: ItemDetail,
  now: Date,
  log?: LogDeps,
): SharePageView {
  let threadId: number;
  let answers: number;
  let availability;
  try {
    const fake = fakeAccepted(env);
    const threads = listThreads(env, itemId);
    const wanted = thread ?? threads[0]?.id ?? null;
    const view = wanted !== null && threads.some((t) => t.id === wanted) ? readThread(env, wanted, now) : null;
    if (view === null) return { kind: "no_answer" };
    threadId = view.thread.id;
    answers = completeAnswers(view.turns).length;
    const avail = chatAvailability(env, item, now, { fake, claudeExecutable: fake ? null : undefined });
    availability = availabilityView(avail, avail.state === "pool_day" ? readPoolSizes(env) : undefined);
  } catch (e) {
    portalLog(faultWord(e, "chat_db=error"), { error: e }, log);
    return { kind: "unavailable" };
  }
  try {
    settleStaleShares(env, now);
    const share = latestShare(env, itemId, threadId);
    if (share === null && answers === 0) return { kind: "no_answer" };
    const canGenerate = availability.state === "ok" && answers > 0;
    if (share === null && !canGenerate) return { kind: "refused", availability };
    const smtp = readTransportConfig(env);
    return {
      kind: "composer",
      itemId,
      threadId,
      source: { title: item.title, url: item.url },
      share: share && shareView(share),
      canGenerate,
      availability,
      recent: recentRecipients(env),
      smtpMissing: smtp.ok ? [] : smtp.problems,
    };
  } catch (e) {
    portalLog("share_db=error", { error: e }, log);
    return { kind: "unavailable" };
  }
}
