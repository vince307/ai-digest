// The readiness vocabulary seam: one set of fetch outputs and the `ready` / `problems` both shell parsers must derive
// from them (deploy/ops/ad-ops-root `portal_ready`, deploy/systemd/ai-digest-run.sh `portal_ready`). Both parser
// tests loop over this list, so a change to one parser that the other does not follow fails a test. Not a test file
// (Vitest globs `*.test.ts`); `smtp=` rows stay wrapper-only in ai-digest-run.test.ts.
export interface ReadinessFixture {
  name: string;
  /** What the fetch script prints: `http=<status>` first (when the fetch got an answer), then the body lines. */
  lines: string[];
  ready: "yes" | "no" | "unknown" | "unsupported";
  problems: string;
}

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
  },
  {
    name: "not ready with chat=disabled: the problems stay the config names",
    lines: ["http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", ...ENGINE_OK, "chat=disabled"],
    ready: "no",
    problems: "SMTP_PASS",
  },
  {
    name: "ready with the informational sources_channels=enabled line after chat=",
    lines: ["http=200", "ready=yes", "config=ok", "db=ok version=1/1", ...ENGINE_OK, "chat=enabled", "sources_channels=enabled"],
    ready: "yes",
    problems: "none",
  },
  {
    name: "not ready with sources_channels=disabled: the problems stay the config names",
    lines: ["http=503", "ready=no", "config=invalid problems=SMTP_PASS", "db=ok version=1/1", ...ENGINE_OK, "chat=disabled", "sources_channels=disabled"],
    ready: "no",
    problems: "SMTP_PASS",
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
