# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-plan digest-email-delivery` step of autonomous run `2026-11-11-s05-s08-s06`. `plan.md` (4
phases, 32 Progress rows) and `plan-brief.md` are on disk; `change.md` is `planned`; roadmap S-06 is `planning`; no
code yet. The next agent must not get wrong: the automatic `send` path is at-most-once through the `send_started_at`
marker (migration 0006) written before any SMTP traffic — only `send <week>` may send a sent or uncertain week — and
the run never writes real credentials; production sending stays inactive until the owner's `[human]` row 4.12.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | 3 on top of `6efc7c5`: change identity, research, `docs(digest-email-delivery): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-email-delivery/plan.md` | full plan: Phase 1 deps + composition (tdd), Phase 2 migration 0006 + send state + sent-week rule (tdd), Phase 3 `send [<week>]` over SMTP (tdd), Phase 4 ops/docs/image/live check/seam sweep (impl); `## Autonomous decisions`; `## Progress` |
| `context/changes/digest-email-delivery/plan-brief.md` | two-page brief with the key-decisions table |
| `context/changes/digest-email-delivery/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-06 `proposed` → `planning` (At a glance row and item body) |
| `context/changes/digest-email-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-email-delivery` |
| `metadata-guard.mjs inspect` / `mark-planned --expected-sha256 2bb46005…` | `{"changed":true}`; `change.md` status `planned` |
| `grep -c '^- \[ \]' plan.md` | 32 = 6 + 5 + 6 + 15 Success Criteria bullets (one-to-one) |
| `validate-rule-files.sh` | PASS (13 files, 110 paths) |
| `scripts/ci-local.sh --log 9f1624dd7dab90ec379af155bc01448852b564ce gate` / `image` | `Test Files  38 passed (38)`; `PASS: build-digest in the image: Polish header` (cited in row 4.11) |
| Docker CLI reference `docker run --env-file` (WebFetch) | documents `<variable>=value` and `#` comments only at line start; says nothing about quotes → `[human]` row says "no quotes" |
| lint / typecheck / Vitest / build | not run: docs-only step, no product code changed |

No deliberate break: planning step, no test written.

## 4. Next command

`/10x-plan-review digest-email-delivery`

## 5. Open

- `[human]` rows in `plan.md` Phase 4: 4.12 activate sending (six variables in `/opt/ai-digest/secrets.env`, no
  quotes, `root:root` 600, `build-digest` then `send <week>` by hand); 4.13 inbox vs spam after the first real send;
  4.14 confirm/reverse product decisions; 4.15 markdown-it instead of `marked` (against `ai-digest-2-PLAN.md` § 5).
- Follow-ups the plan closes in Phase 4: markdown-weekly-digest #1, #2, #7, #8; observability-fixes #14 (image smoke
  edited). Carried: failed-item-retries #7 (`createDigestStore` `weekEntries`; `render.ts` deliberately not edited).
- Expected test delta: baseline 38 files / 749 tests → + 3 files (`src/core/mail/compose.test.ts`,
  `src/core/mail/smtp.test.ts`, `src/core/run-send.test.ts`), + new tests in `db.test.ts`, `digests.test.ts`,
  `run-build-digest.test.ts`.
- Live check (Phase 4 § 5) relies on `NODE_EXTRA_CA_CERTS` + a self-signed `IP:127.0.0.1` cert so the real CLI keeps
  certificate verification on; if that fails, fall back to a scratchpad script calling `runSend` with the injected
  `tls` deps and record it.
- No `DESIGN-GAP`; no `lessons.md`.

## 6. Autonomous decisions

1. **Marker-clear rule** widened from research: explicit 4xx/5xx reply to any command (incl. end of `DATA`), or
   `ECONFIG`/`EDNS`/`ETLS`/`EAUTH`/`ENOAUTH`/`EENVELOPE`, or connect errors at `CONN` clear `send_started_at`; all
   else keeps it. Rejected: research's list (a 554 at `DATA` would force a manual step), clear-on-any-error. Would
   change: a provider seen delivering despite a refusal.
2. **Automatic `send` without a current-week row → exit 1** (S-07 contract). Rejected: exit 2. Would change: S-07
   wanting a distinct code.
3. **Send an empty week; one `MAIL_TO`; subject `AI Digest W<ww> — <n> warto obejrzeć` (two-digit week, bare
   count); `send <week>` on an unbuilt week → exit 2; explicit re-send overwrites `sent_at`, certain failure restores
   the previous marker.** Would change: the owner's answer in row 4.14.
4. **Sent/uncertain week takes no claims; older unsent week reported and sent only explicitly** (research). Would
   change: S-07 needing catch-up.
5. **`render.ts` not edited** (subject parser in `compose.ts`, round-trip tested) → failed-item-retries #7 carried.
   Would change: a reviewer wanting the helper exported from `render.ts`.
6. **All three deps added in Phase 1** (one install, one `pnpm-workspace.yaml` and lockfile proof). Would change:
   a reviewer wanting nodemailer/smtp-server added in Phase 3 where they are first used.
7. **Four phases, three `tdd` + one `impl`**. Would change: Phase 4 nearing the context limit.
8. **No `AskUserQuestion`, no subagents**: the skill's complexity/budget/structure questions replaced by the plan's
   `## Autonomous decisions` (complexity MEDIUM). Roadmap status edit committed with the plan (step prompt overrides
   the skill's "leave uncommitted").
