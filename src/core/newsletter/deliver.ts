import { join } from "node:path";
import { createEditionStore, withEditionsRead, type EditionRow } from "../db/editions";
import { confirmedSubscribers, isConfirmed, withNewsletterRead } from "../db/newsletter";
import { createDeliveryStore, newsletterSendsDbPath, openNewsletterSendsWriter, subscriberKey, type DeliveryStore } from "../db/newsletter-sends";
import { composeListMail } from "../mail/list-mail";
import { isCertainlyUndelivered, readTransportConfig, smtpCode, smtpStage, smtpWord, type MailTransport, type TransportConfig } from "../mail/smtp";
import { readSessionConfig } from "../portal/config";
import { describeDbError } from "../portal/log";
import { ComposeError } from "../mail/compose";

/** Pause between two list mails of one run (owner input H-327). */
export const LIST_PAUSE_MS = 5000;
/** A run stops before the next mail once it has lasted this long. */
export const LIST_DEADLINE_MS = 15 * 60_000;
/** The newest sent edition is mailed to the list only within this age. */
/** A subscriber whose newest this-many delivery rows are all `rejected` is counted dead (a signal, OB-424). */
export const DEAD_EDITIONS = 3;
export const LIST_STALE_MS = 36 * 3_600_000;

export interface DeliverDeps {
  env: Record<string, string | undefined>;
  /** Directory holding `data/` and `digest/`. */
  root: string;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  readFile: (path: string) => string;
  createTransport: (config: TransportConfig) => MailTransport;
  out: (line: string) => void;
  err: (line: string) => void;
}

type StoreName = "editions" | "newsletter" | "sends";
type Stopped = "auth" | "conn" | "throttle" | "refused" | "deadline" | "store";

/**
 * Mails the newest sent edition to every confirmed subscriber, one mail each (FR-015: the CLI is the entry). Idempotent
 * through `newsletter-sends.db`. Prints fixed words and counts only: every transport and store throw is caught here and
 * mapped, because nodemailer puts the recipient address into both `message` and `response`.
 */
export async function deliverEdition(deps: DeliverDeps): Promise<number> {
  const env = { ...deps.env, AI_DIGEST_ROOT: deps.root, AI_DIGEST_ENGINE_ROOT: undefined };
  /** One store line: which store (`db=`), its state and, where known, the fault's name or code (OB-427). */
  const storeLine = (state: string, db: StoreName, e?: unknown, code?: string): void =>
    deps.err(`newsletter: send store=${state} db=${db}${e !== undefined ? ` | ${describeDbError(e)}` : code ? ` | ${code}` : ""}`);
  const storeFault = (state: string, db: StoreName, code?: string): number => {
    storeLine(state, db, undefined, code);
    return 2;
  };

  const ed = withEditionsRead(env, (db) => createEditionStore(db).latestSent());
  if (!ed.ok) {
    if (ed.state === "none") {
      deps.out("newsletter: send skipped reason=no_edition");
      return 0;
    }
    return storeFault(ed.state, "editions", ed.code);
  }
  const edition: EditionRow | undefined = ed.value;
  if (edition === undefined) {
    deps.out("newsletter: send skipped reason=no_edition");
    return 0;
  }
  if (deps.now().getTime() - Date.parse(edition.sentAt!) > LIST_STALE_MS) {
    deps.out(`newsletter: send skipped reason=stale edition=${edition.label}`);
    return 0;
  }

  const read = withNewsletterRead(env, (db) => confirmedSubscribers(db));
  if (!read.ok) {
    if (read.state === "none") {
      deps.out("newsletter: send skipped reason=no_store");
      return 0;
    }
    return storeFault(read.state, "newsletter", read.code);
  }
  const subscribers = read.value;
  if (subscribers.length === 0) {
    deps.out("newsletter: send skipped reason=no_subscribers");
    return 0;
  }

  const transportConfig = readTransportConfig(env);
  const session = readSessionConfig(env);
  const missing = [...(transportConfig.ok ? [] : transportConfig.problems), ...(session.ok ? [] : session.problems.filter((p) => p === "PORTAL_PUBLIC_URL"))];
  if (!transportConfig.ok || !session.ok || missing.length > 0) {
    deps.err(`newsletter: send refused reason=config missing=${missing.join(",")}`);
    return 2;
  }
  const publicUrl = session.config.publicUrl;

  let markdown: string;
  try {
    markdown = deps.readFile(join(deps.root, edition.path));
    composeListMail({ week: edition.week, slot: edition.slot, markdown, publicUrl, unsubscribeToken: "x" });
  } catch (e) {
    deps.err(`newsletter: send refused reason=${e instanceof ComposeError ? "compose" : "no_file"} edition=${edition.label}`);
    return 2;
  }

  const total = subscribers.length;
  let sent = 0;
  let rejected = 0;
  let uncertain = 0;
  let heldSent = 0;
  let heldRejected = 0;
  let heldStarted = 0;
  let gone = 0;
  let stopped: Stopped | undefined;
  let smtp = "";
  const held = () => heldSent + heldRejected + heldStarted;
  const left = () => total - (sent + rejected + uncertain + held() + gone);
  let deadCount = 0;
  const summary = (): void => {
    if (deadCount > 0) deps.out(`newsletter: send dead=${deadCount} editions=${DEAD_EDITIONS}`);
    if (held() > 0) deps.out(`newsletter: send held edition=${edition.label} sent=${heldSent} rejected=${heldRejected} started=${heldStarted}`);
    deps.out(
      `newsletter: send edition=${edition.label} subscribers=${total} sent=${sent} rejected=${rejected} uncertain=${uncertain} held=${held()} gone=${gone} left=${left()}` +
        (stopped ? ` stopped=${stopped}${smtp}` : ""),
    );
  };
  const code = (): number => (stopped === "store" ? 2 : stopped !== undefined || uncertain > 0 ? 1 : 0);

  const transport = deps.createTransport(transportConfig.config);
  try {
    try {
      await transport.verify();
    } catch (e) {
      stopped = smtpStage(e) === "auth" ? "auth" : "conn";
      summary();
      return code();
    }

    let store: DeliveryStore;
    try {
      store = createDeliveryStore(openNewsletterSendsWriter(deps.root));
      store.prune(deps.now());
    } catch (e) {
      stopped = "store";
      storeLine("unavailable", "sends", e);
      summary();
      return code();
    }

    const started = deps.now().getTime();
    let mailed = 0;
    for (const sub of subscribers) {
      if (deps.now().getTime() - started > LIST_DEADLINE_MS) {
        stopped = "deadline";
        break;
      }
      const key = subscriberKey(sub.unsubscribeToken);
      try {
        const still = withNewsletterRead(env, (db) => isConfirmed(db, sub.unsubscribeToken));
        if (!still.ok) {
          // a vanished file mid-run is unavailable too; busy is a state of the shared file, not a fault
          stopped = "store";
          storeLine(still.state === "busy" ? "busy" : "unavailable", "newsletter", undefined, still.code);
          break;
        }
        if (!still.value) {
          gone++;
          continue;
        }
        const begun = store.begin(edition.label, key, deps.now());
        if (begun !== "begun") {
          if (begun === "sent") heldSent++;
          else if (begun === "rejected") heldRejected++;
          else heldStarted++;
          continue;
        }
      } catch (e) {
        stopped = "store";
        storeLine("unavailable", "sends", e);
        break;
      }
      if (mailed > 0) await deps.sleep(LIST_PAUSE_MS);
      mailed++;
      const mail = composeListMail({ week: edition.week, slot: edition.slot, markdown, publicUrl, unsubscribeToken: sub.unsubscribeToken });
      try {
        await transport.sendMail({ from: transportConfig.config.from, to: sub.address, ...mail });
      } catch (e) {
        const c = smtpCode(e);
        if (smtpStage(e) === "rcpt" && c !== undefined && c >= 550 && c <= 554) {
          try {
            store.markRejected(edition.label, key, c, deps.now());
          } catch (f) {
            stopped = "store";
            storeLine("unavailable", "sends", f);
            break;
          }
          rejected++;
          continue;
        }
        smtp = smtpWord(e);
        if (isCertainlyUndelivered(e)) {
          try {
            store.forget(edition.label, key);
          } catch (f) {
            // the row stays started: a rerun holds it and never mails it again, so it is uncertain, not left (OB-421)
            uncertain++;
            storeLine("unavailable", "sends", f);
          }
          const stage = smtpStage(e);
          stopped = stage === "auth" ? "auth" : c !== undefined && c >= 400 && c < 500 ? "throttle" : c !== undefined ? "refused" : "conn";
        } else {
          uncertain++;
          stopped = "conn";
        }
        break;
      }
      try {
        store.markSent(edition.label, key, deps.now());
      } catch (f) {
        sent++;
        stopped = "store";
        storeLine("unavailable", "sends", f);
        break;
      }
      sent++;
    }
    try {
      deadCount = store.deadCount(subscribers.map((sub) => subscriberKey(sub.unsubscribeToken)), DEAD_EDITIONS);
    } catch {
      // a signal only: a failed read changes neither the line nor the exit
    }
    summary();
    return code();
  } finally {
    try {
      transport.close?.();
    } catch {
      // nothing to do
    }
  }
}

export { newsletterSendsDbPath };
