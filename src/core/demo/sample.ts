import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { demoDbPath, dropDemoHandle, openDemoWriter, reserveSample, sessionContact, settleSample } from "../db/demo";
import { createEditionStore, withEditionsRead } from "../db/editions";
import type { Db } from "../db/open";
import { isBusyCode } from "../db/read-only";
import { ComposeError } from "../mail/compose";
import { composeDemoSampleMail } from "../mail/demo-mail";
import {
  createTransport,
  isCertainlyUndelivered,
  readTransportConfig,
  smtpCode,
  smtpStage,
  type MailTransport,
} from "../mail/smtp";
import { portalLog } from "../portal/log";
import { engineRoot } from "../status/engine-root";

type Env = Record<string, string | undefined>;

// The demo sample (FR-032): the latest sent edition, subscriber version, to the address the session proved and nowhere
// else. The address is never an input: it is read from the store through the session token. Every journal word is
// fixed and carries no address.

export type SampleResult =
  | { result: "sent" }
  | { result: "refused"; reason: "session" | "config" | "file" | "compose" }
  | { result: "capped"; reason: "contact" | "global" }
  | { result: "failed" }
  | { result: "uncertain" }
  | { result: "busy" }
  | { result: "none" };

export interface SampleDeps {
  env: Env;
  /** The demo session token (the cookie value `requireDemo()` returned); the only thing taken from the request. */
  sessionToken: string;
  now?: () => Date;
  transport?: MailTransport;
  /** Test seam: replaces `openDemoWriter`. */
  openWriter?: (env: Env) => Db;
  readFile?: (path: string) => string;
}

function log(word: string, detail?: string, error?: unknown) {
  portalLog(`demo_sample=${word}`, {
    ...(detail ? { detail } : {}),
    ...(error === undefined ? {} : { error }),
    dedup: false,
  });
}

const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && isBusyCode(code);
};

export async function sendDemoSample(deps: SampleDeps): Promise<SampleResult> {
  const { env } = deps;
  const now = (deps.now ?? (() => new Date()))();
  const done = <T extends SampleResult>(r: T, detail?: string, error?: unknown): T => {
    log(r.result, detail, error);
    return r;
  };
  const root = engineRoot(env);
  if (root === null) return done({ result: "failed" } as const, "reason=store");

  // 1. The session's contact: an ended session or a removed contact sends nothing (plan-review F3).
  const path = demoDbPath(env);
  if (deps.openWriter === undefined && (path === null || !existsSync(path)))
    return done({ result: "refused", reason: "session" } as const, "reason=session");
  let db: Db;
  let contact: { contactId: number; address: string } | null;
  try {
    db = (deps.openWriter ?? openDemoWriter)(env);
    contact = sessionContact(db, deps.sessionToken, now);
  } catch (e) {
    if (isBusy(e)) return done({ result: "busy" } as const, undefined, undefined);
    if (deps.openWriter === undefined) dropDemoHandle(env);
    return done({ result: "failed" } as const, "reason=store", e);
  }
  if (contact === null) return done({ result: "refused", reason: "session" } as const, "reason=session");

  // 2. The latest sent edition, before any slot is spent.
  const ed = withEditionsRead(env, (d) => createEditionStore(d).latestSent());
  if (!ed.ok) {
    if (ed.state === "none") return done({ result: "none" } as const);
    if (ed.state === "busy") return done({ result: "busy" } as const);
    return done({ result: "failed" } as const, "reason=store");
  }
  const edition = ed.value;
  if (edition === undefined) return done({ result: "none" } as const);

  const transportConfig = readTransportConfig(env);
  if (!transportConfig.ok) return done({ result: "refused", reason: "config" } as const, "reason=config");
  let mail: ReturnType<typeof composeDemoSampleMail>;
  try {
    const markdown = (deps.readFile ?? ((p: string) => readFileSync(p, "utf8")))(join(root, edition.path));
    mail = composeDemoSampleMail({ week: edition.week, slot: edition.slot, markdown });
  } catch (e) {
    const compose = e instanceof ComposeError;
    return done(
      { result: "refused", reason: compose ? "compose" : "file" } as const,
      `reason=${compose ? "compose" : "file"}`,
    );
  }

  // 3. The slot is taken before the send (so parallel clicks cannot both pass) and freed by a certain failure.
  let rowid: number;
  try {
    const r = reserveSample(db, contact.contactId, edition.label, now);
    if (!r.ok) return done({ result: "capped", reason: r.capped } as const, `reason=${r.capped}`);
    rowid = r.rowid;
  } catch (e) {
    if (isBusy(e)) return done({ result: "busy" } as const);
    if (deps.openWriter === undefined) dropDemoHandle(env);
    return done({ result: "failed" } as const, "reason=store", e);
  }

  let owned: MailTransport | undefined;
  try {
    const t =
      deps.transport ??
      (owned = createTransport(transportConfig.config, {
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      }));
    await t.sendMail({ from: transportConfig.config.from, to: contact.address, ...mail });
    try {
      settleSample(db, rowid, "sent");
    } catch {
      // the row stays `uncertain`, which counts the same
    }
    return done({ result: "sent" } as const);
  } catch (e) {
    const code = smtpCode(e);
    const detail = [...(code === undefined ? [] : [`smtp=${code}`]), `stage=${smtpStage(e)}`].join(" ");
    if (isCertainlyUndelivered(e)) {
      try {
        settleSample(db, rowid, "failed");
      } catch {
        // the slot stays taken: a day's wait, never a second mail
      }
      return done({ result: "failed" } as const, detail, e);
    }
    return done({ result: "uncertain" } as const, detail, e);
  } finally {
    try {
      owned?.close?.();
    } catch {
      // nothing to do
    }
  }
}
