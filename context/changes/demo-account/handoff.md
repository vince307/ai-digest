# Handoff — `demo-account` (slice S-10)

Written by the `/10x-tdd demo-account phase 1` step of run `2026-12-04-audit-batch`: phase 1 (demo store, operations, CLI, daily prune) is committed (`01861bd2`). Do not get wrong: **`.immediate()` on `consumeToken` is not provable by a test (see §3); phase 2 keeps demo exactly where a guest is; `requireOwner`/`routeSession` are never edited; `DemoStrip` goes inside each page's guarded component (plan-review F1).**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | 5 docs commits, then `01861bd2` `feat(demo-account): magazyn demo, operacje, CLI i dzienne czyszczenie (p1)`, then this handoff/plan-tick commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 49 (`grep -c '^- \[ \]' plan.md`): ticked 1.1, 1.2, 1.3, 1.4, 1.6; 1.5 left open (partial); 1.7, 1.8 are [reviewer] |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/demo-migrations/0001_demo.sql`, `src/core/db/demo.ts` | the new track and store: `contacts`, `tokens`, `sessions`, `link_requests`, `samples`; `requestLink`, `consumeToken`, `sessionContact`, `endSession`, `sampleAllowed`, `recordSample`, `listContacts`, `countNew7d`, `counts`, `removeContact`, `prune`, `withDemoRead`, `openDemoWriter` |
| `src/core/demo/operations.ts`, `src/core/run-demo.ts`, `src/core/cli.ts`, `package.json` | `demoCounts`, `listDemoContacts`, `removeDemoContact`, `pruneDemo`; CLI `pnpm run demo counts \| list \| remove <address> \| prune` |
| `src/core/db/guests.ts` | its own `LOGIN_TOKEN_TTL_MIN` copy removed, imported from `portal-auth.ts` (the demo store shares it) |
| `next.config.ts`, `scripts/image-smoke.sh` | `demo-migrations` traced; `PASS: demo track in the image` block (not run here: needs the image build, CI at ship, row 1.8) |
| `deploy/systemd/ai-digest-run.sh`, `src/core/run-notify-failure.ts` | `step demo-prune no no 120 demo prune` after `newsletter-prune`; advisory reason `demo-prune` in `only_advisory_reasons`, `ADVISORY_REASONS`, `ADVISORY_SENTENCE` (DESIGN-GAP sentence) |
| tests | `src/core/db/demo.test.ts`, `src/core/demo/operations.test.ts`, `src/core/run-demo.test.ts`, `deploy/systemd/ai-digest-run.test.ts` (step lists + 3 rows), `src/core/run-notify-failure.test.ts`, `src/core/db/read-only.test.ts` (demo head row), `src/core/run-backup.test.ts` |
| `context/changes/demo-account/plan.md`, `handoff.md` | rows ticked with the sha; this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | `demo.test.ts` against a stub returning wrong values: `AssertionError: expected { ok: false, capped: 'global' } to deeply equal { ok: false, capped: 'contact' }` (16 failed); operations/CLI: `AssertionError: expected 99 to be +0`, `expected 'failed' to be 'busy'`; wrapper: `expected [ 'check-mail', 'fetch', …(3) ] to deeply equal [ 'check-mail', 'fetch', …(4) ]` |
| GREEN / REFACTOR | store, operations, CLI, wrapper step implemented; the only refactor is the shared `LOGIN_TOKEN_TTL_MIN` |
| `node_modules/.bin/vitest run` (sandbox off) | 254 files / 5158 tests green (baseline 251 / 5122: +3 files, +36 tests) |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | build ok; smoke `portal-local: ok` |
| `install-ops.test.sh` (docker), shellcheck (AGENTS.md command) | `ALL PASSED`; shellcheck exit 0 |
| E2E | skipped: phase 1 says `Full e2e in phase gate: no` |
| Row 1.4 | the backup test passed at once (run-backup never listed `demo.db`): it is a regression freeze of the file set, not a RED/GREEN row |
| Break 1: per-contact count without the 24 h bound | RED on "caps the 4th request … allows again after 24 h" (`expected { ok: false, capped: 'contact' } to match object { ok: true }`) while the cap row stayed green: the after-24 h row is the one that proves the bound. Restored |
| Break 2: `.immediate()` dropped from `consumeToken` | STAYS GREEN (18/18). Meta-check: better-sqlite3 is synchronous, so two handles in one process cannot interleave inside a transaction, and in WAL a deferred read-then-write that loses the race fails with SQLITE_BUSY_SNAPSHOT instead of double-spending, so no outcome-level test distinguishes the two modes. The row's claim for this break is NOT ticked. Stronger proof: two child processes racing on one token and asserting one success and no `BUSY` error surfaced; deferred to the review of phase 2 (`requireOwner` rows) or a `[human]` note |
| Break 3: `demo-prune` removed from `only_advisory_reasons` | RED on the stamp rows (`expected false to be true` on `existsSync(stampFile())`, both the exit-code row and the old-image row) and on the four set-equality tests; the advisory set of the script and `ADVISORY_REASONS` stay equal after the restore |

## 4. Next command

`/10x-tdd demo-account phase 2`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (ARIOM, purpose, 12 months from the last entry, removal on request; PRD v4 OQ6) and then sets `PORTAL_DEMO=1` in `portal.env` — `src/lib/demo-request.ts` consent constant (plan phase 3), Progress row 5.14 — blocks: none
- QUESTION: Keep `data/demo.db` out of the people backup (D16 default „w tej samej kopii osób”), or take the follow-up with its own flag and a new pull-script copy — `src/core/run-backup.ts` optional stores, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE`, Progress row 5.15 — blocks: none
- Row 1.5 is open: break 2 (`.immediate()` in `consumeToken`) cannot be shown red by a test (§3). A reviewer may accept this as stated or ask for the two-process proof.
- DESIGN-GAP: the sentence `ADVISORY_SENTENCE["demo-prune"]` is a proposal until the owner accepts it (row 5.9 covers the copy gaps; add this one when the owner reads it).
- Rollback note for the Friday wrapper: an old image prints `Unknown command: demo` and exits non-zero, which is the advisory `demo-prune` (tested); deploy/ reinstall must follow the deploy (runbook § 15).
- Owner/human rows: 5.9, 5.13, 5.14, 5.15. Visual rows 3.9, 4.8, 5.8. Reviewer rows 1.7, 1.8, 2.8, 4.9, 5.10, 5.11, 5.12, 6.4, 6.5.
- Follow-ups: phase 5 writes `follow-ups/review-fixes.md` (S-03 forward note, backup follow-up, `readBoundedBody`, `portal-client-errors` #9).
- Carried risks: per-address „full” enumeration signal; rollback advisory `demo-prune`; E2E bounded by the global link limit 10 and `windowAllows("demo")`; phase 4 size.

## 6. Autonomous decisions

1. **Driver stays `tdd`** (no `tdd → impl`): no demo code existed. The track SQL file and the wrapper/CLI wiring were done inline as scaffolding next to the tests (named here: `0001_demo.sql`, `cli.ts` branch, `package.json` script, `next.config.ts`, `image-smoke.sh` block). Changes if: a reviewer wants these split.
2. **RED through stubs**: `demo.ts`, `operations.ts`, `run-demo.ts` first as wrong-value stubs so the quoted RED is an assertion, not a missing module.
3. **Store API is handle-based** (`requestLink(db, address, now)`), like `guests.ts`; the operations take `openWriter`/`onFault` seams like the newsletter ones. `counts.contacts` counts contacts with `entries > 0`; `list` shows the same set. Changes if: phase 2/5 needs never-entered contacts visible.
4. **`LOGIN_TOKEN_TTL_MIN` shared**: `guests.ts` now imports it from `portal-auth.ts` (plan seam follow-up #6); `login.ts` already imported it from there.
5. **Prune order**: contacts by `COALESCE(last_entry_at, created_at)` older than 365 days, then never-entered older than 7 days; tokens deleted when used or expired, sessions when expired, request and sample rows at 2 days. Changes if: the owner's retention notice (row 5.14) names other windows.
6. **Wrapper test stub names the step by the engine command** (`demo`), so `STEPS` lists gained `"demo"`; the step label is `demo-prune`.
7. **Commit message**: the skill's proposal taken; type `feat` (production code dominates), no push.
