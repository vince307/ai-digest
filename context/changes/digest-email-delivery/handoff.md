# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-research digest-email-delivery` step of autonomous run `2026-11-11-s05-s08-s06`. Research is on
disk (`research.md`, status complete); `change.md` moved `new` → `preparing`; no plan or code yet. The next agent
must not get wrong: SMTP has no idempotency, so "send then write `sent_at`" alone violates test-plan risk #6 — the
research recommends a `send_started_at` marker (migration `0006`) and an automatic path that never re-sends an
uncertain week; and HTML must come from markdown-it with `html: false` (marked passes `<script>` through).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | 2 on top of `6efc7c5`: `docs(digest-email-delivery): change identity (autonomous run)`, `docs(digest-email-delivery): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-email-delivery/research.md` | source-backed research: library pins + pnpm release-age window, markdown-it vs marked escaping experiment, smtp-server fake (127.0.0.1, STARTTLS), send/idempotency options A/B/C, sent-week + older-week rule, subject count, fail-closed config + redaction, server secrets path, image, proposed phases, open questions |
| `context/changes/digest-email-delivery/change.md` | frontmatter only: `status: preparing`, `updated: 2026-11-11` |
| `context/changes/digest-email-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-email-delivery` |
| `pnpm config get minimumReleaseAge` | `undefined` (no explicit setting); pnpm 12.18.0 `CHANGELOG.md`: built-in default 1440 min, non-strict |
| `npm view <pkg> time` (nodemailer, smtp-server, markdown-it, marked, @types/*) | publish dates recorded in research § 1; chosen pins ≥ 13 days old |
| Scratchpad experiment `s06exp/exp.mjs` (nodemailer 10.3.1, smtp-server 3.21.3, markdown-it 15.0.3, marked 18.1.3) | markdown-it `html:false` escaped `<div>`/`<script>`/`<img onerror>` and refused `javascript:`; marked passed them through; fake SMTP on 127.0.0.1 accepted a send (250), EAUTH 535 message carried the user but not the password, `requireTLS` vs no STARTTLS → ETLS |
| Scratchpad `s06exp/tls.mjs` | STARTTLS with smtp-server built-in cert: sent with `tls.rejectUnauthorized:false`, `ESOCKET certificate has expired` without it |
| lint / typecheck / Vitest / build | not run: docs-only step, no product code changed, nothing installed in the repo |

No deliberate break: research step, no test written.

## 4. Next command

`/10x-plan digest-email-delivery`

## 5. Open

- Plan decisions listed in `research.md` `## Open Questions`: the "certainly not delivered" error whitelist that
  clears `send_started_at`; automatic `send` with no `digests` row for the current week (exit 1 vs 2, S-07 contract);
  send an empty week (recommended yes); one `MAIL_TO` vs a list; `send <week>` on an unbuilt week (recommended exit 2);
  cite Docker docs for `--env-file` quoting in the `[human]` row.
- Plan § 5 says `marked`; research recommends `markdown-it` (escaping). The plan records the substitution.
- Pins: `nodemailer@10.3.1`, `markdown-it@15.0.3` (dependencies), `smtp-server@3.21.3` (devDependency); no `@types/*`;
  after `pnpm add`, `git diff --exit-code pnpm-workspace.yaml` must pass (pnpm's default silently adds excludes).
- Follow-ups in scope: markdown-weekly-digest #1, #2, #8 (`context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md`);
  conditional: failed-item-retries #7 (fires if `src/core/digest/render.ts` is edited, e.g. to export the summary-line
  helper; fix in `createDigestStore` `weekEntries`); markdown-weekly-digest #7 + observability-fixes #14 fire if
  `scripts/image-smoke.sh` gets the `send` fail-closed check.
- `[human]` rows the plan must carry: (a) append `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`,
  `MAIL_TO` to `/opt/ai-digest/secrets.env` on the server (`root:root` 600, no quotes), then one `docker run
  --env-file … build-digest` + `send <week>`; (b) confirm inbox, not spam. Production stays inactive until (a).
- `deploy/README.md` § 7 ("tylko dwa sekrety") must be updated by the slice.
- No `DESIGN-GAP` (phase 1 has no UI).

## 6. Autonomous decisions

1. **markdown-it (`html: false`) over marked** for HTML. Why: observed escaping of raw HTML and `javascript:` links
   with no extra dependency; marked needs a sanitiser. Rejected: marked + DOMPurify/custom renderer. Would change: a
   requirement to render raw HTML from the Markdown (none exists).
2. **nodemailer 10.3.1 / smtp-server 3.21.3**, not latest. Why: smtp-server 3.21.3 pins nodemailer 10.3.1 (one copy);
   both 13 days old, clear of pnpm's 1-day default. Rejected: 10.5.0/3.21.4 (1 day old → silent exclude). Would
   change: a security advisory on 10.3.1.
3. **Recommend migration 0006 `send_started_at`** (option B). Why: test-plan risk #6 forbids relying on "write after
   send". Rejected: A (at-least-once), C (document only). Would change: the owner accepting rare duplicates.
4. **Sent week: build claims nothing; older unsent week: leave + report + explicit send.** Rejected: relabel to next
   week, fold claims, auto-send stale weeks. Would change: S-07 needing catch-up sends.
5. **Subject count parsed from the stored file's summary line.** Rejected: re-render (mail ≠ file), store counts
   (extra migration). Would change: the summary line format changing.
6. **Fake SMTP = `smtp-server` on 127.0.0.1:0.** Rejected: `node:net` sink, json/stream transports. Would change:
   none foreseen.
7. Delegation: the skill suggests parallel sub-agents; the scope was one subsystem plus three libraries already
   narrowed by `change.md`, so research ran locally. No `AskUserQuestion` used; no `lessons.md` exists.
