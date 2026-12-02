# Handoff — `newsletter-delivery` (slice S-08)

Written by the `/10x-plan` step: `plan.md` (5 phases, 35 Progress rows) and `plan-brief.md` are written; nothing is
built. The next agent must not get wrong: the list send lives in a NEW store `data/newsletter-sends.db` (never a `0002`
on `newsletter-migrations`/`editions-migrations`/`runs-migrations`), runs in its own unit started `--no-block` after the
Friday/Tuesday alert line without touching `WORST` — and no step ever mails the real list (smtp-server / E2E sink only).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery`, cut from `main` at `fbd0e48` |
| Commits | 3 on the branch: change identity, research, `docs(newsletter-delivery): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 35 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery/plan.md` | the plan: 5 phases (1 store+readers tdd, 2 `newsletter send` tdd, 3 one-click door tdd full E2E, 4 ops+docs+seam sweep impl, 5 E2E chain e2e full E2E), `## Autonomous decisions` 1–12, `## Progress` |
| `context/changes/newsletter-delivery/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/newsletter-delivery/change.md` | frontmatter `status: planned`, `updated: 2026-12-02` |
| `context/foundation/roadmap.md` | S-08 status `proposed → planning` (at-a-glance row and item body), `updated: 2026-12-02` |
| `context/changes/newsletter-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery` (observed) |
| Criteria ↔ Progress check (python over `plan.md`) | every phase: Success Criteria = Progress rows one-to-one (observed 5/6/6/12/5 rows for phases 1–5), titles equal, each body opens with `Driver:`, `Driver why:`, `Full e2e in phase gate:`; 35 unchecked rows |
| `scripts/ci-local.sh --log fbd0e48ec6d74c658cbd631d2cd4f9809a0d747b gate|ops-check|e2e|image` | seen: `Test Files  246 passed (246)`, `ALL PASSED`, `140 passed (3.7m)`, `PASS: editions track in the image` (cited by the `(CI at ship)` rows) |
| Code re-read in this step | `mode_friday`, `step`, `record_run` (returns for unknown modes), manual refusal loop, `handleDoor` (`FORM_TYPE` urlencoded only, body token), `newsletterOpen`, `MailTransport`, `isCertainlyUndelivered`/`smtpStage`, `EditionStore`, `withNewsletterRead`, `INTRO`, unit lists in `install-ops.sh`, `units.test.ts`, `prod-reinstall-local.sh`, `prod-deploy-local.sh`, `ad-ops-root` `cmd_runs` |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review newsletter-delivery`

## 5. Open

- Manual-only Progress rows (human checklist):
  - 1.5 `[reviewer] (CI at ship)` image job line `PASS: newsletter-sends track in the image`.
  - 2.6 `[human]` footer copy (DESIGN-GAP 1, `src/core/mail/list-mail.ts` `composeListMail`) + decisions 3, 5, 6 `[human-review]`.
  - 3.6 `[reviewer]` door E2E spec edits limited to the GET row.
  - 4.7 `[human]` failure-mail intro (DESIGN-GAP 3, `src/core/run-notify-failure.ts` `INTRO`) + decisions 1, 2 `[human-review]`.
  - 4.8 `[human]` people backup (H-221, `/opt/ai-digest/backup-people`) before the first real list send — blocks: none.
  - 4.9 `[human]` post-ship: first real list send observed (journal counts, no address, footer + provider unsubscribe) — blocks: none.
  - 4.10 `[reviewer]` seam sweep; 4.11, 4.12, 5.5 `[reviewer] (CI at ship)` ops-check, gate, e2e; 5.4 `[reviewer]` spec isolation.
- DESIGN-GAPs: 1 subscriber footer (`composeListMail`), 3 list failure intro (`INTRO["ai-digest-newsletter.service"]`); DESIGN-GAP 2 (owner view line) out of scope.
- Risks: provider handling of a 200 one-click answer unverified; H-179 (Tuesday timer) still open → Friday only until enabled; a throttle on both Friday runs leaves the rest unsent past 36 h; phase 5's chain spec must keep its scratch root under `$AI_DIGEST_E2E_DIR` and leave shared E2E state untouched.
- Follow-ups `2026-11-29-newsletter-signup` #1 and #4 stay out; re-armed in `follow-ups/review-fixes.md` by phase 4's seam sweep.
- No `QUESTION:` lines: every choice decided (decisions 1–12 in `plan.md`).

## 6. Autonomous decisions

1. **Five phases, not research's four.** Chosen: the browser proof split into its own `e2e` phase 5 after the seam sweep (phase 4), as the contract allows one driver per phase. Rejected: `tdd + e2e` in one phase. Would change: plan-review finding phase 5's chain spec too costly (then fold the one-click E2E rows into phase 3 only).
2. **Wrapper-started static unit, journal-only, `portal.env`, alert on any non-zero exit, uncertain never re-sent** — plan decisions 1, 2, 3, 5, 6, all `[human-review]`, collected by `[human]` rows 2.6 and 4.7. None is against the PRD's literal text. Would change: the owner's answers on those rows.
3. **Edition pick = newest owner-sent label ≤ 36 h** (plan decision 7). Rejected: `latest()` (a mid-week manual build hides a sent edition). Would change: a need to mail an older edition by hand.
4. **Rollback guard `image_predates`** (plan decision 10): the wrapper reads the old usage line frozen in `deploy/engine-line-fixtures.ts`. Would change: a CLI version probe.
5. **No `next.config.ts` track entry** for `newsletter-sends-migrations`: the portal never opens the file; the image smoke proves the engine track. Would change: a portal reader of list sends.
6. **Skill checkpoints decided in place:** MEDIUM complexity, zero interview questions (owner inputs H-327, change.md, research settle every choice), phase structure self-approved; roadmap status edit committed with the plan (contract's clean tree overrides the skill's „leave uncommitted”); no clipboard copy (unattended run).
