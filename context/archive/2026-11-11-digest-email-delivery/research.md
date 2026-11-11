---
date: 2026-11-11T13:36:18+01:00
researcher: Claude (autonomous run 2026-11-11-s05-s08-s06, step /10x-research)
git_commit: 68fe2cba937712c7d9350f72a678f5b328f35c16
branch: feat/digest-email-delivery
repository: ai-digest
topic: "S-06 digest-email-delivery: SMTP client, Markdown→HTML with escaping, fake SMTP, send/idempotency, sent-week rule, fail-closed config, server secrets, image"
tags: [research, digest, email, smtp, nodemailer, markdown-it, smtp-server, idempotency, secrets]
status: complete
last_updated: 2026-11-11
last_updated_by: Claude (autonomous run 2026-11-11-s05-s08-s06)
---

# Research: S-06 `digest-email-delivery`

**Date**: 2026-11-11T13:36:18+01:00
**Researcher**: Claude (autonomous run step)
**Git Commit**: `68fe2cb` (branch tip; = `main` `6efc7c5` + the change-identity commit)
**Branch**: `feat/digest-email-delivery`
**Repository**: ai-digest

Anchors are file + symbol (run rule: no line numbers). Library facts were observed on the exact versions installed
in a scratchpad directory (`$scratchpad/s06exp`, outside the repo; nothing installed in the repo, no network SMTP,
no real e-mail).

## Research Question

From `change.md` (roadmap corrections, open unknowns, triggered follow-ups) and the step prompt: which SMTP client
and version (inside pnpm's release-age policy, no new `minimumReleaseAgeExclude`); how to turn the same Markdown file
into HTML with third-party raw HTML escaped; which fake SMTP server for tests (127.0.0.1 only); the send order and
idempotency under interruption (does it need a migration 0006?); what a rebuild does to a sent week and to an older
unsent week; the explicit re-send command; the subject's watch count; fail-closed configuration (names, reporting);
how secrets reach the engine on the server; whether the image needs anything; how to cut the plan into phases.

## Summary

1. **Libraries (exact pins, all ship their own TypeScript types, no `@types/*` needed):**
   `nodemailer@10.3.1` (published 2026-10-29), `markdown-it@15.0.3` (2026-10-16), devDependency
   `smtp-server@3.21.3` (2026-10-29). `smtp-server@3.21.3` itself depends on `nodemailer` **exactly** `10.3.1`, so
   the pair resolves to one nodemailer copy (observed: `npm i` of the four candidates gave 11 packages, one
   `nodemailer`). pnpm 12.18.0's built-in `minimumReleaseAge` is **1440 minutes (1 day) and non-strict**: an
   immature version is *silently added to `minimumReleaseAgeExclude`* instead of failing (pnpm 12.18.0
   `CHANGELOG.md`, entry for #14409). The repo sets no explicit `minimumReleaseAge` (`pnpm-workspace.yaml`), so the
   default applies; all three pins are ≥ 13 days old. The plan must check that `pnpm-workspace.yaml` is unchanged
   after `pnpm add` (a new exclude line = a version that was too new). Newer releases exist and are deliberately not
   chosen: `nodemailer` 10.4.0/10.4.1/10.5.0 (2026-11-07…10), `smtp-server` 3.21.4 (2026-11-10), `marked` 18.2.0.
2. **Markdown → HTML: `markdown-it` with `html: false`, not `marked`.** Observed on the same input
   (`### [Why <div> soup & <script>alert(1)</script>](…)`, `TL;DR <img src=x onerror=alert(1)>`,
   `[t](javascript:alert(1))`): markdown-it escapes every raw tag to `&lt;…&gt;`, escapes `&`, and refuses the
   `javascript:` link (renders it as text; its `validateLink` rejects `vbscript|javascript|file|data` URLs);
   `marked@18.1.3` passes `<div>`, `<script>`, `<img onerror>` and the `javascript:` href through unchanged, and its
   README says it does not sanitise. `html: false` is markdown-it's default preset value, but the code should set it
   explicitly. Source of the HTML = the stored Markdown file (`digests.path`), so mail and file cannot drift.
3. **Fake SMTP: `smtp-server` (devDependency) bound to `127.0.0.1`, port 0.** It exercises the real nodemailer SMTP
   path: envelope, `Subject` (UTF-8 Q-encoded), AUTH, and even STARTTLS with its built-in self-signed certificate
   (client override `tls.rejectUnauthorized: false` in tests only). A hand-written `node:net` sink would have to
   re-implement EHLO/AUTH/STARTTLS/DATA; rejected.
4. **Send/idempotency: SMTP has no idempotency key, so "send then write `sent_at`" alone leaves a duplicate window**
   (test-plan risk #6 names exactly that assumption as false). Recommended: migration `0006` adds a nullable
   `digests.send_started_at`; the automatic path writes it (committed) before talking to SMTP, writes `sent_at` after
   the 250 reply, and clears it only on errors that certainly happened before the message was handed over. A week
   with `send_started_at` set and `sent_at` NULL is "uncertain": the automatic path never sends it again; only the
   explicit command does. That makes the automatic path at-most-once.
5. **Sent week must not grow:** today `runBuildDigest` always upserts (`saveDigest`) and claims (`claim`) into
   `isoWeek(now)` and rewrites the file. Recommended: when that week's row has `sent_at` (or `send_started_at`), build
   claims nothing and does not rewrite the file; eligible items stay unclaimed and fall into the next week's build.
   An older unsent week keeps its claims (no fold); it is reported and sendable only by the explicit command.
6. **Command:** `send [<week>]` (mirrors `transcripts [<id>]`). No argument = automatic path for the current week
   only; `send <YYYY-Www>` = explicit (re)send of that week, the only way to send a sent/uncertain/older week.
7. **Subject:** `AI Digest W<ww> — <n> warto obejrzeć`. The count is not stored; parse it from the file's summary
   line, which `renderDigest` writes (`… · <n> warto obejrzeć · …`), with a round-trip test against `renderDigest`.
   "warto obejrzeć" has no noun to inflect, so 0/1/5 read correctly.
8. **Config, fail-closed:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO` (plan § 6
   names). All six required for `send`; missing/blank ones are listed **by name** on stderr, exit 2, nothing sent,
   nothing written. `build-digest` does not read them. TLS: port 465 → `secure: true`, else `requireTLS: true`
   (never plaintext AUTH). nodemailer errors carry the server's reply and can carry the user name and addresses
   (observed: `Invalid login: 535 Invalid credentials for me@example.test`; `Invalid sender "<addr>"`), not the
   password — so every printed error goes through `describeError(err, redact)` with a redactor of all six values.
9. **Server secrets:** the engine already gets env from `docker run --env-file /opt/ai-digest/secrets.env`
   (`deploy/README.md` § 7); `ad-ops-root` has no engine-run command except `probe-transcripts`. The `[human]` row:
   the owner appends the six lines to `secrets.env` on the server (no quotes), then runs one `docker run … send
   <week>`. Nothing in production calls `send` until S-07.
10. **Image:** no new system package; `nodemailer`/`markdown-it` are prod deps (installed by `pnpm install --prod`),
    `smtp-server` is dev-only and not in the image. A cheap in-image check: `send` with no SMTP variables exits 2 and
    names them (no network). Editing `scripts/image-smoke.sh` triggers follow-ups markdown-weekly-digest #7 and
    observability-fixes #14.

## Detailed Findings

### 1. Libraries and pnpm's release-age window

- `package.json` `packageManager` = `pnpm@12.18.0`; `pnpm-workspace.yaml` has `allowBuilds` and nine
  `minimumReleaseAgeExclude` lines (all `@anthropic-ai/claude-agent-sdk*@0.3.322`), no `minimumReleaseAge` key;
  `pnpm config get minimumReleaseAge` prints `undefined` (observed).
- pnpm 12.18.0 `CHANGELOG.md` (corepack cache `~/.cache/node/corepack/v1/pnpm/12.18.0/CHANGELOG.md`):
  "`minimumReleaseAgeStrict` now defaults to `true` when `minimumReleaseAge` is explicitly configured … **The built-in
  1440-minute default stays non-strict.** Previously an explicit cutoff was treated as non-strict, so immature
  versions were silently added to `minimumReleaseAgeExclude`". Inference: with the default, adding a < 1-day-old
  version appends to `minimumReleaseAgeExclude` rather than failing — the likely origin of the SDK excludes.
  Consequence for the plan: pin exact versions and assert `git diff --exit-code pnpm-workspace.yaml` after install.
- Publish times (npm registry `time`, observed 2026-11-11): `nodemailer` 10.3.0/10.3.1 2026-10-29, 10.4.0
  2026-11-07, 10.4.1 & 10.5.0 2026-11-10; `smtp-server` 3.21.2/3.21.3 2026-10-29, 3.21.4 2026-11-10; `markdown-it`
  15.0.3 2026-10-16; `marked` 18.1.3 2026-11-02, 18.2.0 2026-11-09.
- Types: `nodemailer@10.3.1` `types` = `./dist/cjs/nodemailer.d.ts`; `smtp-server@3.21.3` `types` =
  `./dist/cjs/smtp-server.d.ts`; `markdown-it@15.0.3` `types` = `./dist/markdown-it.d.cts`. So no `@types/*`.
- Engines: `nodemailer` 10.x `node >=20`; the image is `node:22.22.3-bookworm-slim` (`Dockerfile`).
- `smtp-server@3.21.3` `dependencies`: `nodemailer: "10.3.1"`, `punycode.js`, `ipv6-normalize`. Choosing
  `nodemailer@10.3.1` avoids two copies in dev.
- `markdown-it@15.0.3` deps: `argparse`, `entities`, `linkify-it`, `mdurl`, `punycode.js`, `uc.micro` (all old
  enough is not verified per transitive package; pnpm's check covers them at install — the diff assertion above catches it).

### 2. Markdown → HTML and escaping (follow-up markdown-weekly-digest #8)

- Current escaping: `src/core/digest/render.ts` `linkText` escapes `\`, `[`, `]`; `oneLine` collapses whitespace;
  nothing escapes `<`, `>`, `&`. Titles (`items.title`) and summary fields are third-party/model text.
- Experiment (`$scratchpad/s06exp/exp.mjs`): markdown-it `{ html: false, linkify: false, typographer: false }`
  output `<h3><a href="https://youtu.be/x?a=1&amp;b=2">Why &lt;div&gt; soup &amp; &lt;script&gt;alert(1)&lt;/script&gt;</a> — kanał</h3>`,
  `<p>TL;DR &lt;img src=x onerror=alert(1)&gt; &amp; co</p>`, `<li>[t](javascript:alert(1)) — x</li>`.
  marked default output kept `<div>`, `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>` and
  `<a href="javascript:alert(1)">`.
- markdown-it `dist/markdown-it.cjs.js`: presets `default` and `zero` set `html: false`, `commonmark` sets `html: true`;
  `BAD_PROTO_RE = /^(vbscript|javascript|file|data):/` used by `validateLink`. marked `README.md`: "Marked does not
  sanitize the output HTML. Please use a sanitize library…". Choosing marked would need DOMPurify/sanitize-html (DOM
  or extra dependency) or a custom `html` renderer — more surface for the same result.
- Plan § 5 says "rendered with `marked`"; this is a library substitution with the same intent (same content, inline
  minimal CSS) and is recorded as an autonomous decision. Emoji headings (`🎯 Warto obejrzeć`) are plain UTF-8 text.
- Escaping of the Markdown file itself (`<` in `digest/*.md`) is unchanged: the file is Markdown for reading in an
  editor; HTML safety is enforced at the HTML boundary only. Required test (follow-up #8): a title
  `Why <div> soup & <script>` through `renderDigest` → file → HTML shows `&lt;div&gt;` and no `<script`.
- Multipart: nodemailer `sendMail({ text, html })` sends both; `text` = the Markdown file verbatim (readable as plain
  text), `html` = markdown-it output wrapped in a small template with a `<style>`/inline styles. Template details are a
  plan choice.

### 3. Fake SMTP server for tests

- `smtp-server@3.21.3` `SMTPServer`: `listen(0, "127.0.0.1", cb)` bound `{ address: '127.0.0.1', port: <ephemeral> }`
  (observed). Hooks `onAuth(auth, session, cb)` and `onData(stream, session, cb)` give the envelope
  (`session.envelope.mailFrom/rcptTo`) and the raw message; options `allowInsecureAuth`, `disabledCommands`
  (README section on `disabledCommands`).
- Observed with nodemailer@10.3.1 as client:
  - accept: `info.response` = `250 OK: message queued`, `info.accepted` = `[ 'you@example.test' ]`, header
    `Subject: =?UTF-8?Q?AI_Digest_W46_=E2=80=94_3_warto_obejrze?=…`;
  - auth reject: `code=EAUTH responseCode=535 command="AUTH PLAIN"`, message `Invalid login: 535 Invalid credentials
    for me@example.test` — the password string was in neither `JSON.stringify(err)` nor `err.stack`; the user was;
  - `requireTLS: true` against a server with STARTTLS disabled: `ETLS Error upgrading connection with STARTTLS: 500
    Error: command not recognized` (proves "no plaintext AUTH");
  - default server (STARTTLS on, built-in cert) + client `requireTLS: true, tls: { rejectUnauthorized: false }`:
    sent, `session.secure === true` at AUTH; without the override: `ESOCKET certificate has expired` (so production
    certificate verification stays on and is untouched by tests);
  - port 1: `ESOCKET connect ECONNREFUSED 127.0.0.1:1`.
- smtp-server prints a one-line WARNING about its built-in certificate to stderr; tests should pass `logger: false`
  / their own key or tolerate it.
- Not a server: nodemailer `jsonTransport`/`streamTransport` prove composition only; rejected as the proof of sending.

### 4. Send order and idempotency (test-plan risk #6)

- Schema today: `src/core/db/migrations/0004_digests.sql` `digests (week PK, path, created_at, built_at, sent_at)`;
  nothing writes `sent_at` (grep of `src/core` for `sent_at`: only the migration and the `digests.test.ts`/schema
  reads, no writer in `createDigestStore`).
- Test-plan row #6: "Drugi run tego samego tygodnia nic nie wysyła, a jawne polecenie wysyła"; false assumption „Zapis
  po wysyłce wystarczy” (przerwanie między krokami); level: integration; forbidden: a mock that does not check state.
- nodemailer error shape (`dist/cjs/smtp-connection/index.js` `_formatError`): `code` (one of `ERROR_CODES` in
  `dist/cjs/errors.d.ts`: `ECONNECTION`, `ETIMEDOUT`, `ESOCKET`, `EDNS`, `ETLS`, `EPROTOCOL`, `EENVELOPE`, `EMESSAGE`,
  `ESTREAM`, `EAUTH`, `ENOAUTH`, `ECONFIG`, …), `response`, `responseCode`, `command` (`CONN`, `AUTH <method>`,
  `MAIL FROM`, `RCPT TO`, `DATA`, `API`, …).
- Options compared:
  - **A. send → `sent_at`** (no migration). Death or a lost 250 between SMTP accept and the UPDATE → next automatic
    run sends again (at-least-once). Fails risk #6 as worded.
  - **B. `send_started_at` marker (migration 0006) → send → `sent_at`** (recommended). Automatic path: skip if
    `sent_at` set ("already sent", exit 0); refuse if `send_started_at` set and `sent_at` NULL ("uncertain: check the
    inbox, then `send <week>`", exit 1); else commit `send_started_at`, send, then `sent_at`. On an error, clear the
    marker only when delivery certainly did not happen: `code` in {`EDNS`, `ESOCKET`/`ECONNECTION` with `command`
    `CONN`, `ETLS`, `EAUTH`, `ENOAUTH`, `EENVELOPE`, `ECONFIG`} or `command` in {`MAIL FROM`, `RCPT TO`} — keep it for
    anything at/after `DATA` and for unknown errors. The exact whitelist is the plan's to fix and test against the fake
    server (it can reject at each stage). Migration: `ALTER TABLE digests ADD COLUMN send_started_at TEXT;` — alters an
    existing table → proof test on a populated table (profile § 4); runner `migrate` in `src/core/db/open.ts` applies
    each file in one transaction and checks gapless numbering.
  - **C. Keep A and only document the window.** Rejected: contradicts risk #6 and FR-011's "automatyczny run nigdy
    nie wysyła drugi raz".
- Explicit `send <week>`: sends whatever the state (sent, uncertain, older), sets `send_started_at` and `sent_at`
  (overwriting, so `sent_at` = last delivery). Whether to keep a history of sends is out of scope (no requirement).

### 5. Sent week must not grow; older unsent week (follow-up #1)

- `runBuildDigest` (`src/core/run-build-digest.ts`) in one `db.transaction(...).immediate()`: `store.eligible(now)`,
  `store.saveDigest(week.label, relPath, now)` (upsert, `ON CONFLICT(week) DO UPDATE SET built_at`), `store.claim(...)`
  (INSERT per item, `digest_items.item_id` PK so an item is claimed at most once), `store.entries(week.label)`,
  `renderDigest`, `deps.writeFile` (atomic). So a rebuild in a sent week would append items to a sent file today.
- Recommendation: in `runBuildDigest`, read the current week's row first; if `sent_at` or `send_started_at` is set,
  claim nothing, do not rewrite the file, print one line (e.g. `build-digest: week=… already sent; nothing added`),
  exit 0. Eligible items stay unclaimed (`eligible` = not in `digest_items`) and land in the next ISO week's build.
  Rejected: relabelling into the next week now (file name ≠ build week; breaks `isoWeek` as the single label rule).
- Older unsent week (week W-1 built, never sent, now building W): claims stay in W-1 (rows already in
  `digest_items`; `eligible` skips them). Options: send both automatically (could mail stale weeks — e.g. the weeks
  built since S-05 merged on the maintainer's `data/` and possibly on the server); fold W-1's claims into W (moves rows
  between weeks; W-1's file then lies); **leave and report** (recommended): automatic `send` handles only
  `isoWeek(now)`, prints `unsent older week=<label>` lines (exit 0), and `send <label>` sends it explicitly.
  "What would change it": S-07 needing catch-up sending after a missed Friday — then send the older week first.
- `send` only for weeks with a `digests` row (follow-up #2): `send <week>` with no row → exit 2; automatic path with
  no row for the current week → exit 1 or 2 is the plan's call (S-07 chains build before send, so "no row" means
  the build did not run).
- Empty week (`listed.length === 0` → "Brak nowych pozycji od poprzedniego digestu.") is still a digest; sending it
  is the plan's call (recommended: send — the author sees the run is alive).

### 6. Subject line and the watch count

- `renderDigest` returns `{ text, counts }`; `counts` is used only for the `build-digest:` stdout line and not stored
  (`runBuildDigest`). Second block of the file: `${total} nowych · ${counts.watch} warto obejrzeć · ${counts.skim}
  przejrzeć · ${counts.skip} pomiń`.
- Options: (a) parse that line from the stored file (subject and body come from the same bytes); (b) re-render from
  `entries(week)` at send time (can differ from the file if a summary arrived later — and then the mail would not be
  "the same digest"); (c) store counts (another migration). Recommended (a) with one exported pattern/helper next to
  `renderDigest` and a round-trip test; an unparsable file → refuse (exit 2) rather than send a wrong subject.
- Week label → subject: `digests.week` `YYYY-Www` → `W<ww>` (plan § 5 example `AI Digest W45 — 3 warto obejrzeć`).

### 7. Fail-closed configuration and secret hygiene (test-plan risk #7)

- Env loading: `src/core/cli.ts` `main` resolves the root (`resolveRoot`), then `process.loadEnvFile(join(root,
  ".env"))`, ignoring ENOENT; `loadEnvFile` does not override variables already set (Node semantics), so server
  `--env-file` values win. Existing pattern for a missing secret: `run-fetch.ts` (`YOUTUBE_API_KEY is missing or
  empty; set it in .env (see .env.example)`), deps-injected `env`.
- Names: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO` (plan § 6; `DIGEST_DIR` not
  needed). `SMTP_PORT` must parse as an integer 1–65535 (report the name only). One `MAIL_TO` address is enough for a
  personal digest; a list is a plan choice. `.env.example` gains the six names with empty values.
- Reporting: one stderr line listing missing/blank names, e.g. `send: missing SMTP_HOST, SMTP_PASS; set them in .env
  (local) or the server's secrets.env`; exit 2; no DB write. Never echo a value.
- Error output: `describeError(err, redact)` in `src/core/fatal.ts` already accepts a redactor and scrubs URL userinfo
  (`scrubUserinfo` in `src/core/transcripts/types.ts`). A redactor that replaces each non-empty configured value
  (`SMTP_PASS`, `SMTP_USER`, `MAIL_FROM`, `MAIL_TO`, also `SMTP_HOST`) with `***` covers the observed leaks (user name
  in a 535 reply, address in `EENVELOPE`). Test must assert on the **value** (risk #7: "Sprawdzanie tylko nazw zmiennych"
  is the forbidden shortcut), e.g. fake server whose reject message echoes the user and password.
- nodemailer debug/logging is off unless `logger`/`debug` are set; keep them unset (`logger: true` would log the
  SMTP conversation including AUTH).
- TLS: `secure` true only for 465 (nodemailer README troubleshooting: "This should be set to `true` only for port
  465"); otherwise `requireTLS: true`. A test-only `tls` override is injected through deps, not env.

### 8. How secrets reach the engine on the server

- `deploy/README.md` § 7: `/opt/ai-digest/secrets.env` (`root:root`, 600) holds `YOUTUBE_API_KEY` and
  `CLAUDE_CODE_OAUTH_TOKEN`; created/edited on the server with an editor; example run `docker run --rm --env-file
  /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest ghcr.io/vince307/ai-digest:$SHA fetch`.
- `deploy/ops/ad-ops-root`: commands `help`, `status`, `probe-transcripts` only; the probe's proxy goes through a
  root-only temporary `--env-file`. No engine command (fetch/summarise/build-digest/send) is reachable through
  `ad-ops`, so the run cannot and need not touch production sending.
- `[human]` instructions for the plan (exact): on the server, `${EDITOR:-nano} /opt/ai-digest/secrets.env`, append
  `SMTP_HOST=…`, `SMTP_PORT=587` (or 465), `SMTP_USER=…`, `SMTP_PASS=…`, `MAIL_FROM=…`, `MAIL_TO=…` one per line,
  **no quotes** (Docker's `--env-file` takes the value literally; not re-verified against Docker docs in this step —
  the plan should cite them); check `stat -c '%U:%G %a' /opt/ai-digest/secrets.env` = `root:root 600`; build and send
  one week: `docker run --rm --env-file … -v … "ghcr.io/vince307/ai-digest:$SHA" build-digest` then `… send <week>`;
  confirm the mail is in the inbox, not spam (roadmap Unknown). `deploy/README.md` § 7's "tylko dwa sekrety" text
  must be updated by the slice.
- Production stays inactive by construction: no scheduler (S-07), no `ad-ops` command, and `send` fails closed
  without the six variables.

### 9. Image

- `Dockerfile` `deps` stage: `pnpm install --prod --frozen-lockfile` → `nodemailer`, `markdown-it` (dependencies)
  are in the image; `smtp-server` (devDependency) is not. `runtime` copies `src/core` and runs `tsx src/core/cli.ts`.
  No system package needed (pure JS; TLS from Node).
- `scripts/image-smoke.sh` already runs `summarise`, `build-digest`, `fetch` exit-code checks. Candidate check:
  `docker run --rm "$img" send` → exit 2 and stderr naming `SMTP_HOST` (proves the command loads in the image with
  its dependencies and fails closed, no network). A send against a fake SMTP inside the image would need
  `smtp-server` in the image or a sidecar; not worth it (in-repo Vitest covers the SMTP path). Editing the script
  triggers markdown-weekly-digest #7 / observability-fixes #14 ("a missing binary in the image smoke exits without a
  `FAIL:` line"), which then joins the slice.

### 10. Follow-up failed-item-retries #7 (conditional)

- `createDigestStore` `weekEntries` computes `summaryFailed` as `s.item_id IS NULL AND f.attempts >= ?`; an item
  claimed into `no_transcript` that later gets a summary loses the suffix in `renderDigest`'s "Bez transkryptu" line.
  S-06 as recommended does not need to edit `render.ts` beyond exporting the summary-line helper, nor `weekEntries`;
  if the plan exports the helper from `render.ts`, the trigger ("touches `src/core/digest/render.ts`") fires and the
  plan must take or explicitly carry it. Fix shape (inference): `summaryFailed` true when `d.section = 'no_transcript'`
  and `f.attempts >= limit`, regardless of a later summary.

## Code References

- `src/core/run-build-digest.ts` `runBuildDigest`, `defaultRunBuildDigestDeps` — build transaction, deps shape to mirror for `runSend`.
- `src/core/db/digests.ts` `createDigestStore` (`saveDigest`, `claim`, `entries`, `weekEntries`, `eligible`) — store to extend (`digest(week)`, `markSendStarted`, `markSent`, `clearSendStarted`).
- `src/core/db/migrations/0004_digests.sql` — `digests.sent_at`; `0005_summary_failures.sql` — last migration (next: `0006`).
- `src/core/db/open.ts` `migrate` — one transaction per file, gapless numbering.
- `src/core/digest/render.ts` `renderDigest`, `linkText`, `oneLine` — summary line source; escaping gap.
- `src/core/digest/week.ts` `isoWeek` — week label rule.
- `src/core/cli.ts` `main` — command allowlist, usage string, `.env` loading.
- `src/core/fatal.ts` `describeError`, `fatalLine` — redactor hook for SMTP errors.
- `src/core/transcripts/types.ts` `scrubUserinfo`, `sanitizeDetail`.
- `src/core/run-fetch.ts` — missing-secret message pattern.
- `src/core/fs-atomic.ts` `writeFileAtomic`.
- `deploy/README.md` § 7; `deploy/ops/ad-ops-root` command `case`.
- `Dockerfile`; `scripts/image-smoke.sh`; `.env.example`; `pnpm-workspace.yaml`; `package.json`.

## Architecture Insights

- Commands are `run<Name>(deps, args): number` with a `defaultRun<Name>Deps(root)` factory and injected I/O; a
  `runSend` with injected `env`, `now`, `readFile`, `transport` (factory), `out`, `err` fits and keeps tests
  network-free except for the 127.0.0.1 fake server.
- Exit-code convention across the engine: 0 ok / nothing to do, 1 ran but something failed, 2 usage/config/DB.
- Heavy dependencies are loaded lazily in `cli.ts` (`run-summarise` via dynamic `import`) so other commands do not
  depend on them; `send` can do the same with nodemailer.
- Membership (`digest_items`) is the claim, never a timestamp — the sent-week rule should keep that: skip claiming,
  do not invent a time boundary.

## Historical Context (from prior changes)

- `context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md` #1, #2, #8 (Trigger: S-06) —
  supported by the code read above: #1 (`saveDigest`/`claim` append into any existing week), #2 (no HTML anywhere), #8
  (`linkText`/`oneLine` escape no HTML).
- `context/archive/2026-11-11-failed-item-retries/follow-ups/review-fixes.md` #7 — conditional (§ 10).
- `ai-digest-2-PLAN.md` § 2 (`mail.ts` via nodemailer; `send <week>`), § 5 (`marked`, subject), § 6 (env names) —
  supported except `marked` (superseded by markdown-it for escaping, § 2 above) and `DIGEST_DIR` (not needed).
- `context/foundation/test-plan.md` risks #6, #7 and their rows — bind the tests.

## Related Research

- `context/archive/2026-11-11-markdown-weekly-digest/research.md` (S-05; boundary and claim model) — not re-read in
  full; the claim model was verified directly in `createDigestStore`.

## Proposed phase shape for the plan (4–6 coarse, vertical, no UI/routes)

1. **Mail composition** (`tdd`): markdown-it HTML from the stored Markdown (`html: false`), template + minimal CSS,
   subject from the summary line (helper next to `renderDigest`), escaping end-to-end test (`Why <div> soup &
   <script>`); adds `markdown-it`, `nodemailer` deps (pinned; `pnpm-workspace.yaml` unchanged).
2. **Send state + sent-week rule** (`tdd`): migration `0006` `send_started_at` with populated-table proof test; store
   methods; `runBuildDigest` refuses to grow a sent/uncertain week; older-week report.
3. **`send [<week>]` command over SMTP** (`tdd`): config fail-closed, transport (465/STARTTLS), order marker→send→
   `sent_at`, error classification, redaction; integration tests against `smtp-server` on 127.0.0.1 (second run sends
   nothing, explicit re-send sends, simulated death between accept and `sent_at`, value-based leak test); CLI wiring,
   `package.json` script.
4. **Ops and docs** (`impl`): `.env.example`, `deploy/README.md` § 7 (secrets + one-off send), `AGENTS.md` command
   entry, image smoke `send` fail-closed check (+ follow-ups #7/#14 if the script is edited), `[human]` rows.

## Open Questions

- Exact "certainly not delivered" error whitelist for clearing `send_started_at` (§ 4) — plan decides and tests each
  stage with the fake server.
- Automatic `send` when the current week has no `digests` row: exit 1 or 2 (affects S-07's chained exit contract).
- Send an empty week or not (recommended: send).
- One `MAIL_TO` or a comma list.
- Whether `send <week>` on a never-built week should build first (recommended: no; exit 2, build is separate).
- Docker `--env-file` quoting rule should be cited from Docker docs in the plan's `[human]` row (not re-verified here).
- Inbox vs spam: author's `[human]` check after the first real send (roadmap Unknown, Block: no).
