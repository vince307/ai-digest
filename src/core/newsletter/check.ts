import { createEditionStore, withEditionsRead } from "../db/editions";
import { confirmedTokensAtOrBefore, withNewsletterRead } from "../db/newsletter";
import { deliveryStates, subscriberKey, withNewsletterSendsRead } from "../db/newsletter-sends";
import { LIST_STALE_MS } from "./deliver";

export interface CheckDeps {
  env: Record<string, string | undefined>;
  /** Directory holding `data/`. */
  root: string;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

type Skip = "no_edition" | "stale" | "no_store" | "no_subscribers" | "left" | "started";

/**
 * The 09:15 check's one read-only question: did the latest sent edition reach the whole list? Reads `editions.db`,
 * `newsletter.db` and `newsletter-sends.db` through read-only openers (nothing is created or migrated), needs no
 * transport and no `PORTAL_PUBLIC_URL`, and prints counts and fixed words only. Exit 0 ok or skipped, 1 missing or partial, 2 store fault.
 * Only subscribers confirmed at or before the edition's `sent_at` count: a later confirmer was never on that list (plan-review F2).
 * `partial` (OB-434): rows exist, but an expected subscriber (compared by `subscriberKey`, never printed) has no row (`left`) or
 * only a `started` one (`started`, an uncertain delivery); `sent` and `rejected` are finished.
 */
export function runCheck(deps: CheckDeps): number {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const fault = (db: "editions" | "newsletter" | "sends", state: string, code?: string): number => {
    deps.err(`newsletter: check store=${state} db=${db}${code ? ` | ${code}` : ""}`);
    return 2;
  };
  const line = (edition: string, confirmed: number, rows: number, result: "ok" | "missing" | "partial" | "skipped", reason?: Skip): void =>
    deps.out(`newsletter: check edition=${edition} confirmed=${confirmed} rows=${rows} result=${result}${reason ? ` reason=${reason}` : ""}`);

  const ed = withEditionsRead(env, (db) => createEditionStore(db).latestSent());
  if (!ed.ok) {
    if (ed.state === "none") {
      line("none", 0, 0, "skipped", "no_edition");
      return 0;
    }
    return fault("editions", ed.state, ed.code);
  }
  const edition = ed.value;
  if (edition === undefined) {
    line("none", 0, 0, "skipped", "no_edition");
    return 0;
  }
  const sentAt = edition.sentAt!;
  if (deps.now().getTime() - Date.parse(sentAt) > LIST_STALE_MS) {
    line(edition.label, 0, 0, "skipped", "stale");
    return 0;
  }

  const subs = withNewsletterRead(env, (db) => confirmedTokensAtOrBefore(db, sentAt));
  if (!subs.ok) {
    if (subs.state === "none") {
      line(edition.label, 0, 0, "skipped", "no_store");
      return 0;
    }
    return fault("newsletter", subs.state, subs.code);
  }
  const expected = subs.value.map(subscriberKey);
  const confirmed = expected.length;
  if (confirmed === 0) {
    line(edition.label, 0, 0, "skipped", "no_subscribers");
    return 0;
  }

  const sends = withNewsletterSendsRead(deps.root, (db) => deliveryStates(db, edition.label));
  const states = sends.ok ? sends.value : new Map<string, "started" | "sent" | "rejected">();
  if (!sends.ok && sends.state !== "none") return fault("sends", sends.state, sends.code);
  const rows = states.size;
  if (rows === 0) {
    line(edition.label, confirmed, 0, "missing");
    return 1;
  }
  if (expected.some((k) => !states.has(k))) {
    line(edition.label, confirmed, rows, "partial", "left");
    return 1;
  }
  if (expected.some((k) => states.get(k) === "started")) {
    line(edition.label, confirmed, rows, "partial", "started");
    return 1;
  }
  line(edition.label, confirmed, rows, "ok");
  return 0;
}
