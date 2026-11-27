# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-plan-review` step of run `2026-11-27-one-pick`: verdict PROCEED, two warnings fixed in `plan.md`,
`change.md` is `plan_reviewed`. The next agent must not get wrong: pick candidates are **readable** skip entries only
(`groups.skip` also holds unreadable rows), and the subject's suffix pattern must be anchored to the summary line
(`^\d+ nowych · …`), never a bare `· wybór automatyczny: n$` that a „⏭ Pomiń” line could match.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | 4 on the branch (`3878686` identity, `f4712d6` research, `dbc8c5b` plan, this step `docs(digest-always-one-pick): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 15 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-always-one-pick/reviews/plan-review.md` | Plan review: 0 critical, 2 warnings (fixed), 3 observations; `VERDICT: PROCEED` |
| `context/changes/digest-always-one-pick/plan.md` | Edited: code-unit id tie-break (F3); anchored subject suffix pattern + decoy compose row (F1); wrapper-unchanged criterion narrowed to `ai-digest-run.sh` and `deploy/ops` (F2); new `## Known risks` (F4, F5) |
| `context/changes/digest-always-one-pick/change.md` | `status: planned → plan_reviewed` |
| `context/changes/digest-always-one-pick/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-always-one-pick` (observed) |
| read `render.ts` `renderDigest`/`fullEntry`/`verdictOf`, `compose.ts`, `run-build-digest.ts`, `DigestEntry` | plan's current-state claims confirmed (observed) |
| grep `SUMMARY_LINE\|nowych ·` over `src deploy scripts tests` (non-test) | only `compose.ts` parses, only `render.ts` writes (observed) |
| grep `build-digest` in `ai-digest-run.sh`, `ad-ops-root` | wrapper greps only `skipped=[1-9]` (position-free); `ad-ops-root` only `MANUAL_REQ_RE` (observed) |
| grep `sources_failing` | `run-build-digest.ts`, its test, `deploy/systemd/ai-digest-run.test.ts` (two literal lines), AGENTS.md (observed) → F2 |
| `digest_items` migration 0004 | `item_id TEXT PRIMARY KEY` → id tie-break is a total order (observed) |
| archived follow-ups with Trigger on `render.ts`/`weekEntries`/this change | all checked; verdict-skim-narrowing #1 already closed by summarise-failure-visibility (observed) |
| lint / typecheck / unit / build / smoke / e2e | not run — docs-only step, no code changed |
| Claude calls | 0 |

## 4. Next command

`/10x-tdd digest-always-one-pick phase 1`

## 5. Open

- Manual rows (human checklist): 2.8 [human] Polish copy — `src/core/digest/render.ts` `renderDigest`,
  `src/core/mail/compose.ts` `composeDigestMail`; 2.9 [human] ranking — `src/core/digest/auto-pick.ts` `autoPick`;
  2.10 [human] PRD FR-009 departure, `/10x-prd` after ship. Reviewer rows 1.5, 2.6, 2.7 (CI at ship).
- Known risks in `plan.md` `## Known risks`: F4 (pick line beside unreadable items, wording for row 2.8); F5 (AGENTS.md
  `Deploy`-disabled clause sourced only from the plan-step prompt; profile § Deploy provider still says enabled —
  impl-review checks it against the run log).
- DESIGN-GAP (Phase 1 change 3): the mark copy has no source; noted in `change.md` § Portal and design by the
  implement step.
- Follow-ups to file at archive: portal pick mark; model-score hybrid (c). Carried unchanged:
  `2026-11-11-digest-email-delivery` #1 (needs a `digest_items` migration), `2026-11-26-verdict-skim-narrowing` #5.
- No `deploy/systemd`/`deploy/ops` script change planned → no reinstall at ship.

## 6. Autonomous decisions

- **Verdict PROCEED, no RETHINK**: the deterministic render-time pick stores nothing and keeps every previous-image
  parser matching. Would change: a parser of the digest file or summary line found outside `compose.ts`.
- **Triage done in place** (contract rule 1, no questions): F1, F2, F3 fixed in `plan.md`; F4, F5 accepted into
  `## Known risks`. Would change: owner rejecting the copy (row 2.8) or the Deploy clause.
- **No sub-agent for Step 3**: the risky claims sit in four short modules, read directly. Would change: none.
- **Drivers and E2E lines left as planned** (`tdd`, `no` in both phases): no implementation exists, no UI or route.
