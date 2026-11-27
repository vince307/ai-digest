# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-tdd` step, Phase 2 (last phase), of run `2026-11-27-one-pick`: Phase 2 committed as `4de0df6`. All automated
rows are ticked; what is left is reviewer/human rows. The subject pattern is anchored to the summary line, the build word sits before
` sources_failing=`, and the wrapper and `deploy/ops` are untouched.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | `ded2f50` Phase 1, `4de0df6` Phase 2, plus the docs commits (sha rows, handoff) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 6 (`grep -c '^- \[ \]' plan.md`): 1.5, 2.6, 2.7 reviewer; 2.8, 2.9, 2.10 human |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/compose.ts` | `PICK_SUFFIX` (anchored to the summary line), subject gains `, 1 wybór automatyczny` |
| `src/core/mail/compose.test.ts` | `composeDigestMail automatic pick subject` (5 rows incl. frozen previous-image pattern) |
| `src/core/run-build-digest.ts` / `.test.ts` | ` auto_pick=<n>` before ` sources_failing=`; `automatic pick on the build line` (2 rows); expected lines gain `auto_pick=0` |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts` | comment above `BUILD_SKIPPED_ERE`; fixture lines gain ` auto_pick=0`; wrapper test run |
| `AGENTS.md`, `deploy/README.md` | build-digest and send entries, verdict-skew „planned” wording removed, `Deploy` workflow disabled clause; README § 15 |

## 3. Verification

| Command | Result |
|---|---|
| RED (compose) | `AssertionError: expected 'AI Digest W45 — 0 warto obejrzeć' to be 'AI Digest W45 — 0 warto obejrzeć, 1 w…'` (observed); run-build-digest rows red on the `auto_pick=0` expected lines (`AssertionError: expected 'build-digest: week=2026-W46 file=dige…' to be …`) (observed) |
| GREEN | compose 18 passed; run-build-digest + `deploy/systemd` 515 passed with sandbox disabled (observed) |
| Break 1 (PICK_SUFFIX unanchored, BSD sed, diff confirmed) | red: `ignores a Pomiń line that ends with the suffix text` (`expected 'AI Digest W45 — 1 warto obejrzeć, 1 w…'`); meta-check: this row, not the pick row, protects the anchor; restored (observed) |
| Break 2 (`auto_pick=` after ` sources_failing=`) | red: 9 failures in run-build-digest.test.ts (expected lines and the `auto_pick=1 sources_failing=0$` rows); restored, `git diff` clean of the break (observed) |
| Seam sweep greps | one `function autoPick`, one `wybór automatyczny: (` parser (compose.ts), no „planned/planowana” for the pick; `git diff --stat main -- deploy/systemd/ai-digest-run.sh deploy/ops` empty |
| `pnpm lint && pnpm format:check`, typegen + `tsc` | OK (observed) |
| `vitest run --passWithNoTests` (sandbox off) | 207 files / 3970 tests: baseline 206 / 3938 + 1 / + 32 (Phase 1 +25, Phase 2 +7), all pass (observed) |
| `pnpm build`, smoke 3100 | OK, `portal-local: ok` (observed) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Claude calls / data/ | 0 / untouched |

## 4. Next command

`/10x-impl-review digest-always-one-pick`

## 5. Open

- Manual rows: 1.5 [reviewer]; 2.6, 2.7 [reviewer] (CI at ship); 2.8 [human] Polish copy; 2.9 [human] ranking; 2.10 [human] PRD FR-009 departure.
- Known risk F4 (pick line beside unreadable items).
- Follow-ups at archive: portal pick mark; model-score hybrid (c); PRD update through `/10x-prd`.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, stop after Phase 2, no clipboard hand-off; the `/10x-tdd` skill itself was not re-invoked, the plan's Phase 2 body was followed directly. Would change: none.
- **Driver stays `tdd`**: nothing existed beforehand; the docs were done inline after the tests (the mixed part: AGENTS.md, README, fixture comment).
- **Subject test for the Pomiń-line trap** appends a bare `- … · wybór automatyczny: 1` line to a watch digest; it is the row that protects the anchor.
- **`Deploy` workflow clause** added to the `deploy.yml` bullet of AGENTS.md as the orchestrator instructed (disabled 2026-11-27, billing).
- **Skill file `lessons.md` absent**: nothing applied.
