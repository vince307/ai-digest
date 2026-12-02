# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-impl-review` step: full-plan review of phases 1–3, verdict APPROVED, `MERGE: CLEAR`, no code fix
needed. The next agent must not forget the reinstall after the deploy (`deploy/systemd/ai-digest-run.sh` changed).

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` |
| Commits | identity, research, plan, plan review, p1 `dbe107e`, p2 `27b828e`, p3 `ec8b997`, handoffs, this impl-review commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| Progress rows remaining | 5: `[human]` 2.7, 2.8; `[reviewer] (CI at ship)` 2.9, 3.5, 3.6 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/origin-mismatch-threshold/reviews/impl-review.md` | review report: evidence, 3 observations (F1–F3, all ACCEPTED), `MERGE: CLEAR` |
| `context/changes/origin-mismatch-threshold/plan.md` | Progress 1.6 and 3.4 `[reviewer]` ticked |
| `context/changes/origin-mismatch-threshold/change.md` | `status: impl_reviewed` |

## 3. Verification

All observed in this step; baseline = contract line (main `2a01213`: 246 files / 4936 tests, e2e 140).

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | OK |
| Vitest (unsandboxed) | 246 files / 4951 tests passed (baseline 4936, +15; files +0) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` (full) | 140 passed (baseline 140, +0), 0 flaky/retries |
| deliberate break | Origin before honeypot in `handleSubscribe` + `ORIGIN_MISMATCH_MAX = 1` → 5 red (3 door rows `expected 403 to be 202`, clause-O-below-threshold row, wrapper-equality row `expected 1 to be 3`); restored, `git diff --quiet`. Meta: red on the status code, so the door rows prove the order; own-Origin row green by design |
| real door handlers (tsx, scratch root) | filled honeypot × foreign/null/absent Origin → `202 {}` + `reason=bot`; empty honeypot foreign → 403 `cause=mismatch`; confirm/unsubscribe foreign → 403 `newsletter_<kind>=refused reason=origin cause=mismatch`; nothing written |
| real wrapper `portal_errors_line` (verbatim extract) on that journal | 4 mismatches → `origin_mismatch=4` `reasons=portal-errors`; 2 → `origin_mismatch=2` `reasons=none`; bots only → `origin_mismatch=0` `reasons=none` |
| real `pnpm run notify-failure` into a local smtp-server sink | `door_failed=1 origin_mismatch=2` → clause D only; `origin_mismatch=4` → clause O („co najmniej 3 …”); check `edition-orphaned` → „Powody: edition-orphaned. Tydzień jest oznaczony …” sentence; no secret in mail files |
| migrations / hooks | none in diff; `.claude/` untouched, no `--no-verify` |

## 4. Next command

`/10x-archive origin-mismatch-threshold` then ship

## 5. Open

- `[human]` 2.7: owner accepts clause O text in `src/core/run-notify-failure.ts` `ORIGIN_MISMATCH_CLAUSE` and no honeypot damping on confirm/unsubscribe (`[human-review]` decision 2 in `plan.md`).
- `[human]` 2.8: post-ship first daily line in `ssh ad-ops runs` (fourteen fields, no `portal-errors` from `origin_mismatch` < 3).
- `[reviewer] (CI at ship)` 2.9 ci-local `ops-check` line `ALL PASSED`; 3.5 ci-local `gate` line `Test Files  246 passed (246)` (expect Tests 4951); 3.6 ci-local `e2e` line `140 passed`, no flaky.
- Ship: `deploy/systemd/ai-digest-run.sh` changed → `scripts/prod-reinstall-local.sh <sha>` after `scripts/prod-deploy-local.sh deploy <sha>`; image affected (portal doors, CLI `notify-failure`).
- No follow-ups file (no warning).

## 6. Autonomous decisions

- Review done inline instead of the skill's two subagents: ~10 code/doc files, all read in full in the diff; would change: a larger diff.
- Triage without asking: three observations ACCEPTED (F1 carried by `[human]` 2.7); continuation choice = Done. Would change: a warning or critical finding.
- Real notify-failure run used a local in-process `smtp-server` on 127.0.0.1:3199 with `NODE_TLS_REJECT_UNAUTHORIZED=0` (self-signed STARTTLS of the sink), never a real host. Would change: nothing.
