/** Failed attempts per item and per stage (transcript, summary) before the item stops being retried. */
export const ATTEMPT_LIMIT = 3;

/**
 * A failure of an item that has been waiting this long is counted at once in a batch, even when rule R
 * (`pending-failures.ts`) would hold it: a long outage can no longer keep an item retried forever.
 * Single-id runs are unchanged.
 */
export const STUCK_AFTER_MS = 7 * 24 * 3600_000;
