// The engine-line seam: the installed wrapper (deploy/systemd/ai-digest-run.sh) greps the engine's `summarise:` header
// and `send: recipients=` line. The EREs below are spelled exactly as the script spells them; the wrapper test asserts
// the script contains each verbatim, and the engine tests assert the produced lines match them. `OLD_IMAGE_LINES` is
// what the previous image prints (no fault tail), `NEW_IMAGE_LINES` what the current one prints (` | Name CODE` last).
// Not a test file (Vitest globs `*.test.ts`) and never imported by runtime code: the engine image ships no `deploy/`.
// Line patterns and the advisory set live in src/core/run-notify-failure.ts (runtime); re-exported here for tests only.
export { ADVISORY_REASONS, CHECK_REASONS_LINE_RE, DAILY_ALERT_LINE_RE, FRIDAY_REASONS_LINE_RE } from "../src/core/run-notify-failure";
// The previous wrapper's deny-list; the current one reads the word and alarms on anything but `ok|absent`.
export const SUMMARISE_SETTINGS_ERE_PREVIOUS = "^summarise: .* settings=(too_new|unreadable)( |$)";
export const SUMMARISE_SETTINGS_WORD_ERE = "^summarise: .* settings=([a-z_]{1,20})( |$)";
// An allow-list of any lower-case word: a new store word (`no_root`) is an alarm, not a silent pass.
export const RECIPIENTS_STORE_ERE = "^send: recipients=env .*store=[a-z_]{1,20}( |$)";
export const RECIPIENTS_STORE_ERE_PREVIOUS = "^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)";
// The `sent` line ends ` rejected=<n>` when the server refused an address; the previous spelling needed text between
// `sent` and ` rejected` (so `sent rejected=1` was missed).
export const SENT_REJECTED_ERE = "^send: week=[0-9]{4}-W[0-9]{2} sent( .*)? rejected=[1-9][0-9]*$";
export const SENT_REJECTED_ERE_PREVIOUS = "^send: week=[0-9]{4}-W[0-9]{2} sent .* rejected=[1-9][0-9]*$";

// Summarise-failure-visibility: the wrapper reads the verdict window and the exhausted count off the closing `summarise:`
// summary line (never the header, whose `exhausted=` counts the queue) and the skipped count off the `build-digest:` line.
// The closing line also ends ` plan=<rows|record_failed>` (plan-usage-meter): informational, parsed by no ERE here or in the wrapper.
// `recent_*=-` (unreadable window) and an old image's line (no `recent_*`) match no window ERE: no alarm.
export const SUMMARISE_VERDICT_WINDOW_ERE = "^summarise: ok=[0-9]+ .* recent_watch=([0-9]+) recent_skim=([0-9]+) recent_skip=([0-9]+)( |$)";
export const SUMMARISE_EXHAUSTED_ERE = "^summarise: ok=[0-9]+ failed=[0-9]+ exhausted=[1-9]";
// The build line also carries ` auto_pick=<0|1>` (before ` sources_failing=`): informational, never parsed here, so this ERE
// is unchanged and the previous and the current wrapper both keep matching.
export const BUILD_SKIPPED_ERE = "^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]";

const HEAD = "summarise: 3 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=0 model=m prompt=image/abcd1234 post_prompt=image/abcd1234";

export interface EngineLineFixture {
  name: string;
  line: string;
  /** The wrapper reason both an old and a new image's line must record. */
  reason: "settings-store" | "recipients-store" | "verdict-skew" | "summarise-exhausted" | "digest-skipped";
  kind: "summarise" | "send";
}

export const OLD_IMAGE_LINES: EngineLineFixture[] = [
  { name: "summarise too_new", kind: "summarise", reason: "settings-store", line: `${HEAD} settings=too_new` },
  { name: "summarise unreadable", kind: "summarise", reason: "settings-store", line: `${HEAD} settings=unreadable` },
  { name: "send too_new", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=too_new" },
  { name: "send unreadable", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=unreadable" },
  { name: "send invalid", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=invalid" },
];

export const NEW_IMAGE_LINES: EngineLineFixture[] = [
  { name: "summarise too_new", kind: "summarise", reason: "settings-store", line: `${HEAD} settings=too_new | Error DB_TOO_NEW` },
  { name: "summarise unreadable", kind: "summarise", reason: "settings-store", line: `${HEAD} settings=unreadable | SqliteError SQLITE_NOTADB` },
  { name: "send too_new", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=too_new | Error DB_TOO_NEW" },
  { name: "send unreadable", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=unreadable | SqliteError SQLITE_CORRUPT" },
  { name: "send invalid", kind: "send", reason: "recipients-store", line: "send: recipients=env count=1 store=invalid" },
];

/** The new image's `send` words on the `sent` line: `list_missed=` and `rejected_idx=` come before ` rejected=`. */
export const NEW_SENT_LINES = [
  'send: week=2026-W47 sent message_id=<x> response="250 ok" list_missed=yes',
  'send: week=2026-W47 sent message_id=<x> response="250 ok" rejected_idx=2 rejected=1',
  'send: week=2026-W47 sent message_id=<x> response="250 ok" list_missed=yes rejected_idx=1,2 rejected=2',
  // two-weekly-editions: the edition token sits right after `sent`, so every pattern above still matches.
  'send: week=2026-W47 sent edition=2026-W47-5 message_id=<x> response="250 ok"',
  'send: week=2026-W47 sent edition=2026-W47-2 message_id=<x> response="250 ok" list_missed=yes rejected_idx=1 rejected=1',
  'send: week=2026-W47 sent edition=2026-W47-5 message_id=<x> response="250 ok" rejected=2',
];

/** The build line of an edition (` edition=` right after `week=`), with one skipped item: `BUILD_SKIPPED_ERE` matches it. */
export const EDITION_BUILD_SKIPPED_LINE =
  "build-digest: week=2026-W47 edition=2026-W47-5 file=digest/2026-W47.md added=2 listed=3 watch=1 skim=1 skip=0 no_transcript=0 held=0 skipped=1 posts=0 post_watch=0 post_skim=0 post_skip=0 unreadable=0 auto_pick=0 sources_failing=0";

/** A pre-S-09 image: a `sent` line and no `send: recipients=` line at all. */
export const PRE_S09_SEND_LINES = ['send: week=2026-W47 sent message_id=<x> response="250 ok"'];

/** The configured-root fault the current image prints when the root is missing (production never has one). */
export const NO_ROOT_SEND_LINE = "send: recipients=env count=1 store=no_root";

/** Headers the current image prints: ` settings_retry=<n>` (only when > 0) sits right before ` settings=`. */
export const SETTINGS_HEADERS = {
  retry: `${HEAD} settings_retry=1 settings=unreadable | SqliteError SQLITE_BUSY`,
  unknownWord: `${HEAD} settings=weird`,
  absent: `${HEAD} settings=absent`,
  ok: `${HEAD} settings=ok`,
  /** A pre-S-07 image: no `settings=` word at all. */
  none: HEAD,
};

/**
 * The portal journal EREs of the daily counter (`portal_errors_line` in the wrapper), spelled as the script spells them.
 * `clientOwner` counts every owner client_error; the wrapper subtracts the `skew` matches (owner action_skew), so the
 * two are disjoint. Anon lines match none of them (the public endpoint is never counted). Old-image lines (no `tag=`,
 * no `build=`) match too: nothing here reads those fields.
 */
export const PORTAL_ERROR_EREs = {
  requestError: "^portal: request_error ",
  clientOwner: "^portal: client_error kind=[a-z_]+ .*caller=owner( |$)",
  skew: "^portal: client_error kind=action_skew .*caller=owner( |$)",
  thumb: "^portal: client_error kind=thumb .*caller=owner( |$)",
  capped: "^portal: client_error=capped caller=owner( |$)",
  requestAnon: "^portal: request_error .*caller=anon( |$)",
  fault:
    "^portal: (chat_turn=error|(chat|share|settings|usage|engine|plan|guests|editions|demo)_db=error|db=unavailable|(login_link|login_confirm|session_check|logout) db error|newsletter_db=(error|unavailable)|demo_db=unavailable|newsletter_signup=failed|tester_request=(failed|uncertain)|demo_request=failed|demo_sample=(failed|uncertain|refused reason=(config|file|compose))|demo_admin=remove result=failed|newsletter_(confirm|unsubscribe)=failed|share_send=failed|test_mail=failed|settings_save=failed|(share_generate|settings_preview)=failed reason=error|manual_request kind=[a-z_-]+ result=io|newsletter_admin=remove result=failed|guest_admin=[a-z]+ result=failed|source_(add|remove) result=failed|login_link send failed)( |$)",
  // a lost visitor request (a failed or busy unsubscribe, a failed or uncertain tester request): its own count and threshold, on top of `fault` (OB-345, OB-407)
  doorFailed: "^portal: (newsletter_unsubscribe=(failed|busy)|tester_request=(failed|uncertain)|demo_request=failed)( |$)",
  // a present Origin that is not the portal's own, on the two doors that require one (signup, tester; OB-408, OB-412, OB-418): the configuration case
  originMismatch: "^portal: (newsletter_signup|tester_request|demo_request)=refused reason=origin cause=mismatch( |$)",
  refusedOwner: "^portal: client_error=refused .*caller=owner( |$)",
  restart: "^portal: stopped exit=[0-9]+ ",
  oom: "^portal: stopped .*oom=true( |$)",
  start: "^portal: start tag=",
  droppedOwner: "^portal: client_error=dropped caller=owner dropped=[0-9]+",
} as const;

/**
 * The Friday/Tuesday reasons that name a send or build outcome (`friday_alerts` and `mode_friday`), spelled as the
 * script spells them. Every tag accepts ` edition=<label>` right after `week=<w>` and the previous image's tag without it.
 */
export const FRIDAY_OUTCOME_EREs = {
  sendNotBuilt: "^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? (not built|has no edition row)",
  sendError: "^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? (cannot start the send|error:)",
  editionUncertain: "^send: week=[0-9]{4}-W[0-9]{2}( edition=[0-9]{4}-W[0-9]{2}-[25])? uncertain:",
  orphaned: "^(build-digest|send): week=[0-9]{4}-W[0-9]{2}.* by=week orphaned=[1-9]",
};

/** The check's own orphan line (`run-check-sent.ts`), grepped by the wrapper's `check_alerts` (a wrapper copy, containment test). */
export const CHECK_ORPHANED_ERE = "^check: week=[0-9]{4}-W[0-9]{2} sent at [^ ]+ by=week orphaned=[1-9]";

/** One line per reason, from the current image (edition tag) and the previous one (no tag; absent for orphaned). */
export const FRIDAY_OUTCOME_LINES: Record<string, { current: string; previous?: string }> = {
  "send-not-built": {
    current: "send: week=2026-W47 edition=2026-W47-5 not built; run build-digest first",
    previous: "send: week=2026-W47 not built; run build-digest first",
  },
  "send-error": {
    current: "send: week=2026-W47 edition=2026-W47-5 error: SqliteError SQLITE_BUSY",
    previous: "send: week=2026-W47 cannot start the send: SqliteError SQLITE_BUSY",
  },
  "edition-uncertain": {
    current: "send: week=2026-W46 edition=2026-W46-5 uncertain: a send started at 2026-11-13T07:00:00Z was not confirmed; check the inbox, then run send --confirm 2026-W46-5 (delivered) or send 2026-W46-5 (not delivered)",
    previous: "send: week=2026-W46 uncertain: a send started at 2026-11-13T07:00:00Z was not confirmed; check the inbox, then run send --confirm 2026-W46 (delivered) or send 2026-W46 (not delivered)",
  },
  "edition-orphaned": {
    // the real lines of the send and the build (`run-send.ts` refuse, `run-build-digest.ts` closed state)
    current: "send: week=2026-W47 already sent at 2026-11-20T07:00:05Z; nothing sent by=week orphaned=1",
  },
};

/** The `newsletter` usage text of the image before `newsletter send` existed: the wrapper's list unit reads it as "image predates" (phase 4). */
export const NEWSLETTER_USAGE_PREDATES = "usage: newsletter counts | remove <address> | prune";

/**
 * The closing counts line of `newsletter send` as the wrapper's list unit reads it (`mode_newsletter`): the edition label, the
 * four counts that matter and the optional stop word; integers and fixed words only. A copy in the wrapper is kept equal by a test.
 */
export const NEWSLETTER_SEND_ERE =
  "^newsletter: send edition=([0-9]{4}-W[0-9]{2}-[25]) subscribers=[0-9]+ sent=([0-9]+) rejected=([0-9]+) uncertain=([0-9]+) held=[0-9]+ gone=[0-9]+ left=([0-9]+)( stopped=([a-z]{1,20}))?( smtp=[0-9]{3})?$";

/**
 * The `skipped|refused reason=<word>` line of `newsletter send` (`deliverEdition`) as the wrapper's list unit reads it, so its
 * own run line says why nothing was sent (OB-423). Fixed words only; a copy in the wrapper is kept equal by a test.
 */
export const NEWSLETTER_OUTCOME_ERE = "^newsletter: send (skipped|refused) reason=([a-z_]{1,20})( |$)";

/** `newsletter send held …` (a row of an earlier run still held): the wrapper copies only `started=` (audit-batch-2026-12 phase 3). */
export const NEWSLETTER_HELD_ERE = "^newsletter: send held edition=[0-9]{4}-W[0-9]{2}-[25] sent=[0-9]+ rejected=[0-9]+ started=([0-9]+)$";

/** `newsletter send dead=<n> editions=3`: subscribers rejected three editions in a row (a signal only, OB-424). */
export const NEWSLETTER_DEAD_ERE = "^newsletter: send dead=([0-9]+) editions=3$";

/** The store line of `newsletter send` (stderr, merged by the step): which state of which store (OB-427). */
export const NEWSLETTER_STORE_ERE = "^newsletter: send store=(busy|unavailable) db=(editions|newsletter|sends)( \\| .*)?$";

/** The one result line of `newsletter check` (the 09:15 check's question, plan audit-batch-2026-12 phase 1); a copy in the wrapper is kept equal by a test. */
export const NEWSLETTER_CHECK_ERE =
  "^newsletter: check edition=([0-9]{4}-W[0-9]{2}-[25]|none) confirmed=[0-9]+ rows=[0-9]+ result=(ok|missing|partial|skipped)( reason=[a-z_]{1,20})?$";

/** The usage text of an image that has `send` but not `check`: the check reads it as "image predates". */
export const NEWSLETTER_CHECK_PREDATES_ERE = "^usage: newsletter counts \\| remove <address> \\| prune( \\| send)?$";
