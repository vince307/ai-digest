---
change_id: digest-email-delivery
title: Dostarczenie digestu e-mailem i jawna ponowna wysyłka tygodnia
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T13:30:04Z
---

## Notes

Roadmap slice **S-06** (`context/foundation/roadmap.md` `### S-06`). Outcome: the author receives the same digest
by e-mail as HTML, and re-sending a chosen week needs an explicit command. PRD refs: FR-010, FR-011, US-01 (the
e-mail half; the Markdown half was S-05). Test-plan risks #6 (a repeated run sends twice / the order of send and
record) and #7 (a mailbox password leaking to logs or the repo) bind this slice.

Created by autonomous run `2026-11-11-s05-s08-s06` (step `/10x-new`), branch `feat/digest-email-delivery` cut from
`main` at `6efc7c5`. Next: `/10x-research digest-email-delivery`.

### What binds the e-mail

- PRD FR-010: the **same** digest by e-mail as HTML. FR-011: re-send a given week by an explicit command.
  FR-010's Socrates note: the first sending stage checks delivery to the inbox (the spam unknown, below).
- PRD US-01 acceptance: subject `AI Digest W45 — 3 warto obejrzeć` (plan § 5); a repeated run of the same week
  sends no second e-mail (plan § 2).
- `ai-digest-2-PLAN.md` § 5: HTML "same content, rendered with `marked`, inline minimal CSS"; § 2 `mail.ts` sends
  over SMTP (`nodemailer`, Hostinger mailbox or a Gmail app password); § 2 CLI candidate `send <week>` (re-send);
  § 6 env names `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_TO`, `MAIL_FROM` (`DIGEST_DIR` is not
  needed: `digest/` already resolves under the root).
- Reader-facing text (subject, body, any CLI line the author reads in the mail) in Polish, tool names in English;
  code and comments in English (`AGENTS.md`).

### Design source

Phase 1 has no UI and no design kit (`context/foundation/autonomous-run.md` § 6). An HTML e-mail is not app UI:
its look comes from the plan (§ 5: `marked` + inline minimal CSS) and the PRD (same content as the Markdown). No
`DESIGN-GAP` applies; `designs/` is not read for this slice.

### Migration expected?

**Not expected.** `digests.sent_at` already exists (migration `0004_digests.sql`) and nothing writes it yet; the
week label, the file path and the claimed items (`digest_items`) are all stored. A migration (it would be
`0006_<name>.sql`, forward-only, one transaction; profile § 4) is needed only if research shows that the
send-then-record order needs extra state, e.g. a "sending" claim to survive a crash between the SMTP accept and the
`sent_at` write (test-plan risk #6), or a per-send log/recipient record. Adding a column to `digests` alters an
existing table, so it would need a proof test on a populated table.

### Roadmap claims checked against the repo (2026-11-11, `main` at `6efc7c5`)

| Roadmap / plan claim (plan-time) | Repo now | Correction |
|---|---|---|
| Prerequisite S-05 | Done and archived (`context/archive/2026-11-11-markdown-weekly-digest/`): `pnpm run build-digest` (`runBuildDigest` in `src/core/run-build-digest.ts`) writes `digest/<YYYY>-W<ww>.md` under the root; tables `digests` (`week` PK, `path`, `created_at`, `built_at`, `sent_at`) and `digest_items` (migration 0004) | Holds. |
| Parallel with F-02, S-02, S-08 | All three `done` (S-08 merged in `6efc7c5`) | Nothing to parallelise; S-06 is the next slice and S-07 waits on it. |
| Blockers: — | None in code. Real mailbox credentials do not exist anywhere the run can see (`.env.example` lists only `YOUTUBE_API_KEY`; server `secrets.env` holds only `YOUTUBE_API_KEY` + `CLAUDE_CODE_OAUTH_TOKEN`, `deploy/README.md` § 7) | Not a blocker for the slice: sending is proved against a fake SMTP server; production stays inactive until the owner adds the credentials (`[human]` row). |
| Unknown: inbox vs spam — Owner: autor, Block: no | Unresolvable by the run (no real send allowed) | Kept, author's; becomes a `[human]` verification row in the plan. |
| Risk: "this stage checks delivery before automation" | The run can only prove that an SMTP server accepted the message | Delivery to a real inbox is a `[human]` check after the credentials are added; the slice proves composition, idempotency and secret hygiene. |
| Outcome: the same digest as HTML | `renderDigest` (`src/core/digest/render.ts`) returns Markdown only; no HTML anywhere; `marked` not installed | S-06 adds HTML rendered from the same Markdown (or the same model); escaping of third-party text is required (follow-up #8). |
| Outcome: re-send a chosen week by an explicit command | CLI commands: `fetch`, `add-source`, `probe-transcripts`, `transcripts`, `summarise`, `build-digest` (`src/core/cli.ts` `main`); no send command; `package.json` has no `send` script | S-06 adds a send command (name decided in plan; plan § 2 suggests `send <week>`). |
| Plan § 2 `mail.ts` via `nodemailer`, credentials from `.env` | `nodemailer` not installed; the engine loads `<root>/.env` with `process.loadEnvFile` (`cli.ts`), which does not override variables already in the process; on the server env comes from `/opt/ai-digest/secrets.env` via `docker run --env-file` | Credentials are env names only; locally from `.env` (never written by the run), on the server from `secrets.env` (written only by the owner). `.env.example` gains the names with empty values. `deploy/README.md` § 7 ("only two secrets") needs an update. |
| Plan § 5 subject `AI Digest W45 — 3 warto obejrzeć` | The watch count exists only in `renderDigest`'s `counts` at build time; `digests` stores no counts | The send path must re-derive the count (re-render from `entries(week)` or read the stored file); research decides. Plural/zero form of the subject ("0 warto obejrzeć") is a plan decision. |
| US-01 / plan § 2: a repeated run of the same week sends no second e-mail | `sent_at` is never written; `saveDigest` upserts and `claim` appends newly eligible items to an existing week on every `build-digest` (`createDigestStore`) | A sent week must not grow (follow-up #1) and an automatic path must skip a week with `sent_at`; only the explicit command re-sends. Order of SMTP send vs `sent_at` write is test-plan risk #6. |
| Plan § 6: cron runs the full `digest` command (fetch → … → send) | No scheduler and no chained command exist (S-07); production runs only manual `docker run` / `ssh ad-ops` allowlisted commands | Nothing in production sends automatically after this slice merges; the chained run is S-07. |
| Test-plan risk #7: secrets never in logs/mail | `scrubUserinfo` (`src/core/transcripts/types.ts`) and `fatalLine` (`src/core/fatal.ts`) scrub URL userinfo only | SMTP errors (nodemailer error messages can carry the server's response, the user name, or a URL with credentials) need a scrub test that checks the **value**, not just the name. |

### Open follow-ups whose `Trigger:` names S-06

| Source | Item | Take on scope |
|---|---|---|
| `context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md` #1 | Sent digests must not grow: after `sent_at` a same-week rebuild must not append; an unsent earlier digest keeps its claims when a new week is built (send or fold; test-plan risk #2) | **In scope.** The "must not grow" half is a precondition for a correct `sent_at`. The "unsent earlier week" half is a decision the plan must make (send the older week too, fold its items into the new week, or leave it for the explicit command) and test. |
| same file #2 | HTML from the same Markdown; send only weeks that have a `digests` row | **In scope** — the core of the slice. |
| same file #8 | Raw HTML in third-party text (titles, model-written fields) passes through `marked` into the e-mail; escape or render with HTML disabled; end-to-end test with a title like `Why <div> soup & <script>` | **In scope** — security-relevant for the e-mail body; the test is required. |
| `context/archive/2026-11-11-failed-item-retries/follow-ups/review-fixes.md` #7 | An exhausted summary failure claimed into `no_transcript`, then summarised by id, loses its "— nie udało się streścić" suffix on a rebuild (`weekEntries` in `createDigestStore`) | **In scope only if the plan edits `weekEntries` or `render.ts`** (likely, since the HTML path reuses the render model); otherwise carried with the reason. Cosmetic mislabel, no data loss. |

Not triggered by S-06 and out of scope: markdown-weekly-digest #4 (first-digest length floor, `[human]` 4.13), #6
(summarise-side hardening), #7 (`scripts/image-smoke.sh` — fires only if this slice edits that script, e.g. to smoke
the new command; then observability-fixes #14 joins); failed-item-retries #2, #4 (S-07).

### Maintainer's run rules for S-06

- Sending is tested **only against a fake SMTP server** (in-process, `127.0.0.1`, ephemeral port). No real mailbox
  is contacted by any step.
- Real mailbox credentials are a secret the run never writes: no `.env`, no `secrets.env`, no repo variables; env
  NAMES only, values never printed.
- In production sending stays **inactive** until the owner adds the credentials: the plan carries a `[human]` row
  with exact instructions — which variables, where on the server (`/opt/ai-digest/secrets.env`, `root:root` 600,
  edited on the server as in `deploy/README.md` § 7), and how to verify (a one-off send of a built week and a
  check that it reached the inbox, not spam).
- Re-sending a week happens only by an explicit command.
- Never write to `data/`; live checks only with a temporary, non-empty, absolute `AI_DIGEST_ROOT` under the
  scratchpad and a copied database.

### Dependency candidates (the plan decides)

- SMTP client: `nodemailer` (plan § 2, § 7; + `@types/nodemailer`). Alternative: none worth it (hand-rolled SMTP
  over `node:tls` is more risk than value).
- Markdown → HTML: `marked` (plan § 5; does not sanitise, raw HTML passes through → escape before rendering or
  override the `html` renderer). Alternative: `markdown-it` with `html: false` (escapes raw HTML by option).
- Fake SMTP for tests: `smtp-server` (from the nodemailer project, devDependency), or a minimal `node:net` sink in
  the test helpers (no dependency). Alternative: nodemailer's `streamTransport`/`jsonTransport` for composition tests
  only (not a server, so it does not prove the SMTP path).
- pnpm policy: `pnpm-workspace.yaml` sets no explicit `minimumReleaseAge`, only `minimumReleaseAgeExclude` for the
  Agent SDK packages (an exception the owner still has to accept, verdict-summary `[human]` 5.12). The plan picks
  versions old enough for pnpm 12's release-age guard and adds **no** new excludes; research confirms the effective
  window.

## Autonomous decisions

1. **Next step: `/10x-research`, not the skill's default `/10x-plan`.** Chosen because the step prompt fixes it and
   because three codebase questions need grounding first: how `build-digest` re-claims items into an existing week
   (follow-up #1), where the subject's watch count comes from at send time, and how env reaches the engine in the
   container. Rejected: `/10x-plan` directly; `/10x-frame` (FR-010/FR-011 framing is settled by the PRD's Socrates
   notes). Would change: research for this slice already on disk.
2. **Title in Polish**, matching the roadmap/PRD naming of slices. Rejected: English. Would change: a repo
   convention for English `change.md` titles.
3. **Migration: not expected** (reuse `digests.sent_at` from 0004). Rejected: a new table up front. Why: week, path,
   membership and the sent marker already exist. Would change: research showing the send/record order needs a
   "sending" state or a send log to satisfy test-plan risk #6 → migration `0006`.
4. **Production stays inactive by missing configuration, failing closed.** The send path requires every SMTP/mail
   variable and, when any is missing, sends nothing, writes no `sent_at`, names the missing variables (names only)
   and exits non-zero; `build-digest` keeps working without them. Rejected: a separate `MAIL_ENABLED` flag (a second
   switch that can disagree with the credentials). Why: no scheduler exists until S-07, so nothing calls send in
   production anyway; absence of credentials is the natural off switch. Would change: S-07 needing a different exit
   contract for "mail not configured" in the chained run.
5. **Fake SMTP only, in-process on `127.0.0.1`**, proving the SMTP conversation (envelope, subject, HTML body,
   auth) rather than only a stream transport. Rejected: any real or third-party sandbox mailbox (e.g. Ethereal):
   needs network and an account the run must not create. Would change: the owner providing a test mailbox.
6. **Re-send only through an explicit command with an explicit week**; the default (automatic) send path skips a
   week whose `sent_at` is set. Name and flags decided in the plan (plan § 2 suggests `send <week>`). Rejected: a
   `--force` on `build-digest`. Would change: the PRD changing FR-011.
7. **Follow-up scope as in the table above** (in: #1, #2, #8; #7 conditional on editing `weekEntries`/`render.ts`).
   Why: #1, #2, #8 decide correctness and safety of the sent mail; #7 is a cosmetic mislabel in code this slice may
   touch. Would change: the plan not touching `render.ts`/`weekEntries` (then #7 is carried with its trigger).
8. **Inbox vs spam stays the author's** (roadmap Unknown, Block: no): a `[human]` row, not a run check. Would
   change: nothing the run can do; only the owner's first real send.
9. No `lessons.md` exists in `context/foundation/`, so no lesson applies.
