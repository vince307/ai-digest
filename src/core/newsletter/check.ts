import { createEditionStore, withEditionsRead } from "../db/editions";
import { confirmedCountAtOrBefore, withNewsletterRead } from "../db/newsletter";
import { deliveryRowCount, withNewsletterSendsRead } from "../db/newsletter-sends";
import { LIST_STALE_MS } from "./deliver";

export interface CheckDeps {
  env: Record<string, string | undefined>;
  /** Directory holding `data/`. */
  root: string;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

type Skip = "no_edition" | "stale" | "no_store" | "no_subscribers";

/**
 * The 09:15 check's one read-only question: did the latest sent edition reach the list? Reads `editions.db`,
 * `newsletter.db` and `newsletter-sends.db` through read-only openers (nothing is created or migrated), needs no
 * transport and no `PORTAL_PUBLIC_URL`, and prints counts and fixed words only. Exit 0 ok or skipped, 1 missing, 2 store fault.
 * Only subscribers confirmed at or before the edition's `sent_at` count: a later confirmer was never on that list (plan-review F2).
 */
export function runCheck(deps: CheckDeps): number {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  const fault = (db: "editions" | "newsletter" | "sends", state: string, code?: string): number => {
    deps.err(`newsletter: check store=${state} db=${db}${code ? ` | ${code}` : ""}`);
    return 2;
  };
  const line = (edition: string, confirmed: number, rows: number, result: "ok" | "missing" | "skipped", reason?: Skip): void =>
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

  const subs = withNewsletterRead(env, (db) => confirmedCountAtOrBefore(db, sentAt));
  if (!subs.ok) {
    if (subs.state === "none") {
      line(edition.label, 0, 0, "skipped", "no_store");
      return 0;
    }
    return fault("newsletter", subs.state, subs.code);
  }
  const confirmed = subs.value;
  if (confirmed === 0) {
    line(edition.label, 0, 0, "skipped", "no_subscribers");
    return 0;
  }

  const sends = withNewsletterSendsRead(deps.root, (db) => deliveryRowCount(db, edition.label));
  let rows = 0;
  if (sends.ok) rows = sends.value;
  else if (sends.state !== "none") return fault("sends", sends.state, sends.code);
  if (rows === 0) {
    line(edition.label, confirmed, 0, "missing");
    return 1;
  }
  line(edition.label, confirmed, rows, "ok");
  return 0;
}
