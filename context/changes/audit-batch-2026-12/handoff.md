# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-impl-review` step is done: full-plan review of phases 1–6, verdict APPROVED, `MERGE: CLEAR`; review fixes are committed as `fix(audit-batch-2026-12): poprawki z przeglądu`, the report as `docs(audit-batch-2026-12): przegląd implementacji`. The next agent must not get wrong: the wrapper changes (OB-426) reach the server only through `scripts/prod-reinstall-local.sh <sha>` after the deploy, before Tuesday 2026-12-08 05:00 (H-179); rows 6.6–6.8 are the ship step's CI rows.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 plan/docs + p1 `f94858b`, p2 `7c6b708`, p3 `9589a2a`, p4 `f973779`, p5 `a8a30b5`, p6 `2cf4b7a` + phase docs commits + review `fix(…)` + `docs(…): przegląd implementacji` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | `[human]` 1.10–1.12, 2.6, 2.7, 3.7, 4.6, 4.7, 5.8–5.10, 6.9–6.11; `[reviewer] (CI at ship)` 6.6–6.8 (1.13 and 6.5 ticked by this review) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-batch-2026-12/reviews/impl-review.md` | the review report (F1–F8, evidence, rollback verdict, `MERGE: CLEAR`) |
| `src/core/run-send.ts` `runConfirm` | F1: week mirror first, `editions.markSent` last inside the `ai-digest.db` transaction |
| `src/core/run-send.test.ts` | row „a failed week mirror leaves the edition uncertain” (trigger refuses the mirror → exit 2, both rows unchanged) |
| `src/core/portal/journal-seam.test.ts` | `reason=no_root+no_one_click_field via=one_click` in the `fault` and `doorFailed` positives |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | comments „four doors” → signup and tester; `edition-uncertain` samples carry the new `send --confirm` text (comment-only change in the wrapper) |
| `src/core/newsletter/deliver.ts` | `LIST_STALE_MS` doc comment back above its constant |
| `AGENTS.md`, `deploy/README.md` | F3 wording: clauses of the daily mail, OB-429, `dead=<n> editions=3`, `store= db=`, the confirm write order |
| `context/changes/audit-batch-2026-12/follow-ups/review-fixes.md` | § 7 confirm during an in-flight send, § 8 small words, each with `Trigger:` |
| `plan.md`, `change.md` | rows 1.13, 6.5 ticked, 6.6 expected count; status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off), before fixes | 251 files / 5121 tests = baseline 250 / 5041 + 1 file + 80 tests |
| same, after fixes | 251 / 5122 (+1 row) |
| `pnpm exec playwright test` (full, ports 3102/3103 free before/after) | 142 passed (2.3m) = baseline 142 + 0, no flaky/retry line |
| lint + format:check, typegen + tsc, `bash -n`, shellcheck `deploy/*.sh` | clean / OK / OK / clean (after fixes) |
| build + smoke 3100 | not re-run after the fixes (engine CLI, tests, docs only; nothing in the portal graph); the E2E webServer built the head before the fixes |
| Break: `WORST="$worst_before"` disabled in `mode_check` | red: 4 newsletter-check rows (`predates`, `busy`, `unavailable`, `unknown`); restored. Meta: proves the exit restore, not the word parsing |
| Break: old confirm order | the new mirror-failure row red (edition `sent_at` written); restored |
| Real CLI, temp `AI_DIGEST_ROOT` | `newsletter check`: `no_edition` 0, `no_subscribers` 0 (late confirmer only), `missing` 1 (sends store not created), `ok` 0, `store=unavailable db=newsletter | SQLITE_NOTADB` 2. `send --confirm`: bare week with editions 2, missing edition 1, usage 2, uncertain → `confirmed sent_at=2026-12-04T05:01:00.000Z (no mail)` 0, again `state=sent` 1, `check-sent` → `sent at …` 0 |
| Real wrapper (dry-run seams, docker stub running the real CLI) | new wrapper + branch: `newsletter_check=ok` / `missing` + reason; new wrapper + `3562af8` source: `predates`, no reason; old wrapper + branch: unchanged; `portal_url` vs the repo's Caddy site file + drop-in: `ok` (case-insensitive), `mismatch` + `portal-url`, `unknown cause=exec`; no host in any `run:` line |

## 4. Next command

`/10x-archive audit-batch-2026-12` then ship (no visual gate: no rendered view changed)

## 5. Open

**Ship step**: 6.6 `ci-local` `gate` line `Test Files  251 passed (251)`; 6.7 `ops-check` `ALL PASSED`; 6.8 `e2e` `142 passed`, no `flaky`. Deploy, then `scripts/prod-reinstall-local.sh <sha>` before 2026-12-08 05:00, outside 05:00–09:15 Fri/Tue and the 15 min before 03:30/05:00/09:15.

**`[human]` rows (blocks: none)**: 1.10–1.12, 2.6, 2.7, 3.7, 4.6 (`[human-review]`: Caddy server paths unobserved), 4.7 (DESIGN-GAP), 5.8, 5.9 (`[human-review]`), 5.10 (DESIGN-GAP), 6.9–6.11.

**Follow-ups**: `follow-ups/review-fixes.md` § 7 (`src/core/run-send.ts` `runConfirm` during an in-flight send), § 8 (`withNewsletterSendsRead` head word, `portal_url_line` silent on `en=unknown`, AGENTS `edition=<label|none>`), plus §§ 1–6 from phase 6.

**Carried risks**: Caddy paths unobserved on the server; `newsletter-missing` when every subscriber went `gone` mid-run.

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **F1 fixed in place** (WARNING, cheap): reorder inside the transaction rather than an idempotent mirror repair. Rejected: repair branch for `state=sent` + unsent week row (a new state rule in a CLI the previous image's semantics depend on). Would change: a send path that must write `editions.db` first.
2. **F2 deferred** with a trigger: refusing on `run-active` does not cover the owner's manual `send`, so the right guard needs a design. Would change: a confirm reported beside a running send.
3. **Fix commit type `fix`**, docs commit separate, messages as the step prompt names them.
4. **Build/smoke not re-run** after the fixes: no portal file changed. Would change: a fix touching `src/app/` or a module the portal bundles.
