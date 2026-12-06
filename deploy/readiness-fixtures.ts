// The readiness vocabulary seam: one set of fetch outputs and the `ready` / `problems` both shell parsers must derive
// from them (deploy/ops/ad-ops-root `portal_ready`, deploy/systemd/ai-digest-run.sh `portal_ready`). Both parser
// tests loop over this list, so a change to one parser that the other does not follow fails a test. Not a test file
// (Vitest globs `*.test.ts`); `smtp=` rows stay wrapper-only in ai-digest-run.test.ts.
export interface ReadinessFixture {
  name: string;
  /** The Friday check's own alarm reasons for this body (the wrapper only; both parsers share `ready`/`problems`). */
  checkReasons?: string[];
  /** What the fetch script prints: `http=<status>` first (when the fetch got an answer), then the body lines. */
  lines: string[];
  ready: "yes" | "no" | "unknown" | "unsupported";
  problems: string;
  /**
   * The chat words both parsers derive from the informational `chat=`, `chat_db=` and `share_db=` lines (ad-ops-root
   * `portal_chat*` keys; the wrapper's `chat_db= share_db= chat_reason= chat_bin=`; `mode` is ad-ops only). Absent means
   * all five `unknown`. Only fixed words or `none|unknown|other` ever appear, never raw text.
   */
  chat?: ChatWords;
  /**
   * The store words both parsers derive from `settings_db=` and `usage_db=` (ad-ops-root `portal_settings_db`/`portal_usage_db`;
   * the wrapper's check line ends ` settings_db=<w> usage_db=<w>`). Absent means both `unknown` (an older image prints neither).
   */
  stores?: StoreWords;
  /**
   * The four M-3 store words from `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` (ad-ops-root
   * `portal_plan_db` and its three siblings; the wrapper's check line `run: mode=check plan_db= guests_db= newsletter_db=
   * editions_db=`). Absent means all four `unknown` (an image before audit-m3-fixes prints none of them).
   */
  m3?: M3Words;
  /**
   * The demo store word from `demo_db=` (ad-ops-root `portal_demo_db`; the wrapper's own check line `run: mode=check
   * demo_db=<w>`). Absent means `unknown` (an image before demo-account prints none).
   */
  demo?: string;
}

export interface M3Words {
  planDb: string;
  guestsDb: string;
  newsletterDb: string;
  editionsDb: string;
}

export const NO_DEMO = "unknown";

export const NO_M3: M3Words = { planDb: "unknown", guestsDb: "unknown", newsletterDb: "unknown", editionsDb: "unknown" };

export interface StoreWords {
  settingsDb: string;
  usageDb: string;
}

export const NO_STORES: StoreWords = { settingsDb: "unknown", usageDb: "unknown" };

export interface ChatWords {
  mode: string;
  reason: string;
  bin: string;
  chatDb: string;
  shareDb: string;
}

export const NO_CHAT: ChatWords = { mode: "unknown", reason: "unknown", bin: "unknown", chatDb: "unknown", shareDb: "unknown" };

const ENGINE_OK = ["smtp=skipped", "engine_db=ok version=9/9", "runs_db=ok version=2/2"];

const dbWord = (word: string): ReadinessFixture => ({
  name: `db=${word}`,
  lines: ["http=503", "ready=no", "config=ok", `db=${word}`],
  ready: "no",
  problems: `db=${word}`,
});

export const READINESS_FIXTURES: readonly ReadinessFixture[] = [
  { name: "ready", lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1"], ready: "yes", problems: "none" },
  {
    name: "ready with engine_db and runs_db ok",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK],
    ready: "yes",
    problems: "none",
  },
  {
    name: "ready with the informational chat= line last",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK, "chat=enabled"],
    ready: "yes",
    problems: "none",
    chat: { mode: "enabled", reason: "none", bin: "unknown", chatDb: "unknown", shareDb: "unknown" },
  },
  {
    name: "not ready with chat=disabled: the problems stay the config names",
    lines: ["http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", ...ENGINE_OK, "chat=disabled"],
    ready: "no",
    problems: "SMTP_PASS",
    chat: { mode: "disabled", reason: "none", bin: "unknown", chatDb: "unknown", shareDb: "unknown" },
  },
  {
    name: "ready with the informational sources_channels=enabled line after chat=",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK, "chat=enabled", "sources_channels=enabled"],
    ready: "yes",
    problems: "none",
    chat: { mode: "enabled", reason: "none", bin: "unknown", chatDb: "unknown", shareDb: "unknown" },
  },
  {
    name: "not ready with sources_channels=disabled: the problems stay the config names",
    lines: ["http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", ...ENGINE_OK, "chat=disabled", "sources_channels=disabled"],
    ready: "no",
    problems: "SMTP_PASS",
    chat: { mode: "disabled", reason: "none", bin: "unknown", chatDb: "unknown", shareDb: "unknown" },
  },
  {
    name: "old body: no chat_db, share_db or reason/bin words (an image from before OB-114)",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK, "chat=disabled", "sources_channels=disabled"],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "disabled", reason: "none", bin: "unknown", chatDb: "unknown", shareDb: "unknown" },
  },
  {
    name: "chat=disabled reason=no_token bin=found with chat_db and share_db ok (the quiet pre-token state)",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=ok version=1/1", "share_db=ok version=1/1", "chat=disabled reason=no_token bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "disabled", reason: "no_token", bin: "found", chatDb: "ok", shareDb: "ok" },
  },
  {
    name: "share_db=absent: no alarm",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
  },
  {
    name: "usage_db line after share_db: a coded word is the usage-db alarm, never part of ready or problems",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=DB_TOO_NEW", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["usage-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "unknown", usageDb: "DB_TOO_NEW" },
  },
  {
    name: "settings_db=ok and usage_db=ok after share_db: quiet",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
  },
  {
    name: "settings_db=absent and usage_db=DB_TOO_OLD: no alarm",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=DB_TOO_OLD", "settings_db=absent", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "absent", usageDb: "DB_TOO_OLD" },
  },
  {
    name: "settings_db=SQLITE_CORRUPT stays out of ready and problems",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=SQLITE_CORRUPT", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["settings-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "SQLITE_CORRUPT", usageDb: "ok" },
  },
  {
    name: "usage_db=write_fault (the breaker is closed): the usage-db alarm, ready unchanged",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=write_fault", "settings_db=ok version=1/1", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["usage-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "write_fault" },
  },
  {
    name: "planted settings_db and usage_db values do not survive",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=$(id) x", "settings_db=ok;rm", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["settings-db", "usage-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "other", usageDb: "other" },
  },
  {
    name: "chat_db=SQLITE_CORRUPT stays out of ready and problems",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=SQLITE_CORRUPT", "share_db=absent", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["chat-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "SQLITE_CORRUPT", shareDb: "absent" },
  },
  {
    name: "share_db=DB_TOO_OLD: a store the newer image migrates, no alarm",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=ok version=1/1", "share_db=DB_TOO_OLD", "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "ok", shareDb: "DB_TOO_OLD" },
  },
  {
    name: "chat=disabled reason=api_key bin=found stays out of ready and problems",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "chat=disabled reason=api_key bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["chat-config"],
    chat: { mode: "disabled", reason: "api_key", bin: "found", chatDb: "absent", shareDb: "absent" },
  },
  {
    name: "bin=missing with a not-ready portal: problems stay the config names",
    lines: [
      "http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "chat=disabled reason=no_binary bin=missing", "sources_channels=disabled",
    ],
    ready: "no",
    problems: "SMTP_PASS",
    checkReasons: ["chat-config"],
    chat: { mode: "disabled", reason: "no_binary", bin: "missing", chatDb: "absent", shareDb: "absent" },
  },
  {
    name: "ready with engine_db=DB_TOO_OLD (informational)",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", "smtp=skipped", "engine_db=DB_TOO_OLD", "runs_db=missing"],
    ready: "yes",
    problems: "none",
  },
  {
    name: "not ready, engine lines present",
    lines: ["http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", "smtp=skipped", "engine_db=SQLITE_CANTOPEN", "runs_db=missing"],
    ready: "no",
    problems: "SMTP_PASS",
  },
  {
    name: "config names",
    lines: ["http=503", "ready=no", "config=invalid problems=PORTAL_LOGIN_EMAIL,SMTP_PASS", "db=ok version=1/1"],
    ready: "no",
    problems: "PORTAL_LOGIN_EMAIL,SMTP_PASS",
  },
  ...[
    "SQLITE_CANTOPEN",
    "SQLITE_READONLY_DIRECTORY",
    "SQLITE_ERROR",
    "MIGRATION_FAILED",
    "DB_TOO_NEW",
    "EACCES",
    "ERR_DLOPEN_FAILED",
    "busy",
    "not_configured",
    "other",
  ].map(dbWord),
  {
    name: "planted values do not survive",
    lines: [
      "http=503",
      "ready=no",
      "config=invalid problems=lowercase-secret-value,PORTAL_LOGIN_EMAIL,PW=abc",
      "db=hunter2-secret value here",
    ],
    ready: "no",
    problems: "PORTAL_LOGIN_EMAIL",
  },
  {
    name: "planted chat values do not survive (reason, chat_db, mode)",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=ok;rm", "share_db=$(id) x", "chat=ena;bled reason=$(id) bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["chat-db", "share-db"],
    chat: { mode: "other", reason: "none", bin: "found", chatDb: "other", shareDb: "other" },
  },
  {
    name: "M-3 store lines (plan, guests, newsletter, editions) all ok or absent: quiet",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=ok version=1/1", "guests_db=absent", "newsletter_db=ok version=1/1", "editions_db=DB_TOO_OLD",
      "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "ok", guestsDb: "absent", newsletterDb: "ok", editionsDb: "DB_TOO_OLD" },
  },
  {
    name: "M-3 coded words: each is its own <name>-db alarm, ready unchanged",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=SQLITE_CORRUPT", "guests_db=DB_TOO_NEW", "newsletter_db=error", "editions_db=$(id) x",
      "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["plan-db", "guests-db", "newsletter-db", "editions-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "SQLITE_CORRUPT", guestsDb: "DB_TOO_NEW", newsletterDb: "error", editionsDb: "other" },
  },
  {
    name: "demo-account: a demo_db=SQLITE_CORRUPT line alarms demo-db, ready unchanged",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=ok version=1/1", "guests_db=absent", "newsletter_db=ok version=1/1", "editions_db=ok version=1/1", "demo_db=SQLITE_CORRUPT",
      "chat=enabled bin=found", "sources_channels=disabled", "demo=enabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: ["demo-db"],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "ok", guestsDb: "absent", newsletterDb: "ok", editionsDb: "ok" },
    demo: "SQLITE_CORRUPT",
  },
  {
    name: "demo_db=absent: quiet (the store is created by the first link request)",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=ok version=1/1", "guests_db=absent", "newsletter_db=ok version=1/1", "editions_db=ok version=1/1", "demo_db=absent",
      "chat=enabled bin=found", "sources_channels=disabled", "demo=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "ok", guestsDb: "absent", newsletterDb: "ok", editionsDb: "ok" },
    demo: "absent",
  },
  {
    name: "demo_db=DB_TOO_OLD: quiet (the newer image will migrate it)",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=ok version=1/1", "guests_db=absent", "newsletter_db=ok version=1/1", "editions_db=ok version=1/1", "demo_db=DB_TOO_OLD",
      "chat=enabled bin=found", "sources_channels=disabled", "demo=enabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "ok", guestsDb: "absent", newsletterDb: "ok", editionsDb: "ok" },
    demo: "DB_TOO_OLD",
  },
  {
    name: "an older image with no demo_db= line: unknown, no reason (the rollback proof of the new deploy/)",
    lines: [
      "http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK,
      "chat_db=absent", "share_db=absent", "usage_db=ok version=1/1", "settings_db=ok version=1/1",
      "plan_db=ok version=1/1", "guests_db=absent", "newsletter_db=ok version=1/1", "editions_db=ok version=1/1",
      "chat=enabled bin=found", "sources_channels=disabled",
    ],
    ready: "yes",
    problems: "none",
    checkReasons: [],
    chat: { mode: "enabled", reason: "none", bin: "found", chatDb: "absent", shareDb: "absent" },
    stores: { settingsDb: "ok", usageDb: "ok" },
    m3: { planDb: "ok", guestsDb: "absent", newsletterDb: "ok", editionsDb: "ok" },
  },
  { name: "no output (exec failed)", lines: [], ready: "unknown", problems: "unknown" },
  { name: "http=401, no body (image without the route)", lines: ["http=401"], ready: "unsupported", problems: "none" },
  { name: "http=404, no body", lines: ["http=404"], ready: "unsupported", problems: "none" },
  { name: "http=502 HTML", lines: ["http=502", "<html>502 Bad Gateway</html>"], ready: "unknown", problems: "unknown" },
  { name: "http=200 without ready=", lines: ["http=200", "hello"], ready: "unknown", problems: "unknown" },
  {
    name: "ready body without an http= line (old fetch shape)",
    lines: ["ready=yes", "config=ok", "db=ok version=1/1"],
    ready: "yes",
    problems: "none",
  },
];
