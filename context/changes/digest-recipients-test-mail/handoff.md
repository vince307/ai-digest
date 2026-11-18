# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-impl-review` step of run `2026-11-18-silent-fallbacks-s09`. Full-plan review done: APPROVED, `MERGE: CLEAR`;
two warnings fixed in `e4b885b`, four observations recorded. The next agent must not get wrong: the visual gate needs every
state of the „Adresy digestu” card from a scratch engine root (plan Phase 3 Implementation Note), never `data/`; and the
status lines of the card now render through `FormMessage` (`data-test-mail-status` kept).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `ff14951` (after `eb72da0`) |
| Commits | `eb72da0..HEAD`: 4 docs + P1 `a59a22f` + P2 `f259e8e` + P3 `0104a25` + P4 `db8d11a` + P5 `406f664` + handoffs + fix `e4b885b` + this review commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 7 open: `[reviewer] (CI at ship)` 4.8; `[human]` 3.5, 3.6, 4.9, 4.10, 4.11; `[visual]` 3.7 |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/reviews/impl-review.md` | the review report (F1–F6, evidence, `MERGE: CLEAR`) |
| `src/app/settings/form-message.tsx` | `FormMessage` gains optional `text` and passes other props to the live region (F1) |
| `src/app/settings/recipients-form.tsx` | `RecipientsForm` uses `FormMessage` for the save and test status lines (F1) |
| `AGENTS.md`, `deploy/README.md` | stale `settings_db=sources|default_prompt` replaced by `sources=`/`prompt_image=missing` (F2) |
| `context/changes/digest-recipients-test-mail/plan.md` | `[reviewer]` rows 1.5, 2.5, 3.8, 4.7, 5.5 ticked |
| `context/changes/digest-recipients-test-mail/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint && pnpm format:check` | green before and after the fix |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | green before and after |
| Vitest full (sandbox disabled) | 164 files / 3168 tests = baseline 158 / 3084 at `ff14951` + 6 / +84; same after the fix |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green before and after; port 3100 free |
| `pnpm exec playwright test` | 80 passed = baseline 75 + 5, before and after the fix; ports 3102/3103 free |
| shellcheck v0.11.0 (tracked shell files) | clean |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` (first try failed in `apt` „not signed” at 10 GiB Docker free; `scripts/docker-space.sh` pruned build cache; rerun green) |
| Break tdd P1 (a): `sendOneWeek` `to: config.to` | 3 rows of `run-send.test.ts` „recipients list (S-09)” red (`expected [ 'zzto-8842@reader.invalid' ] to deeply equal [ 'zza-1111@list.invalid', …(1) ]`); restored. Meta: real in-process SMTP envelope, not a mock |
| Break e2e P5 (a): `sendTestMail` `to: list[0]` | „the test mail reaches every saved address…” red (`Expected substring: "e2e-owner-b@e2e.invalid"`); restored. Meta: read through the sink's raw headers |
| Rollback | `ff14951` `readSettingsState`/`readPoolRows` read named keys only; old `send` mails `MAIL_TO` |
| `ssh ad-ops runs` (read-only) | real Friday lines `run: mode=friday step=send exit=0 seconds=1`, `run: mode=friday exit=0` — unchanged by the slice; reasons go to the runs.db record only (F5) |

## 4. Next command

visual gate (orchestrator), then /10x-archive digest-recipients-test-mail

## 5. Open

- `[visual]` 3.7: „Adresy digestu” at 1280/400, light/dark, every state from a scratch root (plan Phase 3 Implementation Note).
- `[reviewer] (CI at ship)` 4.8: `scripts/ci-local.sh --log <ship sha> ops-check` shows `::: shellcheck (<n> files)` and `ALL PASSED` (as `.ci-local/9a9db14…/ops-check.log`).
- `[human]` 3.5 product defaults, 3.6 PRD reading, 4.9 reinstall `deploy/`, 4.10 first Friday on a stored list, 4.11 live test mail.
- Observations (report): F3 `recipients-form.tsx` `normalise` duplicates `parseRecipients` split; F4 CLI `sendTestMail` → `claimTestMailSlot` creates `settings.db`; F5 `friday_alerts` reasons not in the journal; F6 serial group in `tests/e2e/settings.spec.ts` leaves a stored list when it fails mid-way. Known risk unchanged: E2E retries under `CI=1` vs `TEST_MAILS_PER_DAY` 5.
- No follow-ups file written (no unfixed warning).

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's „how to proceed” | triage now, in place | triage later / done | contract rule 1 and the step prompt | none |
| 2 | F1 (FormMessage not reused) | fix: extend `FormMessage` with `text` + passthrough props | follow-up | cheap, makes row 3.8 pass; E2E re-run green | a reason the card must differ visually |
| 3 | F2 (stale words) | fix the docs | follow-up | one-line edits; row 4.7 | none |
| 4 | F3–F6 | record as observations | fix now | no behaviour risk; F5/F6 belong to a later ops/E2E-CI slice | E2E becomes a `ci-local` job (F6), owner wants Friday reasons in `ssh ad-ops runs` (F5) |
| 5 | Installer test first failure | treat as environment (Docker space), prune build cache, rerun | report red | `apt` signature errors at the 10 GiB floor; owner consent to prune cache (memory 2026-11-17) | rerun failing again |
