# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-plan` step of run `2026-11-27-one-pick`: `plan.md` (2 phases, both `Driver: tdd`, no phase E2E)
and `plan-brief.md` are written, `change.md` is `planned`. The next agent must not get wrong: candidates for the pick
are **readable** skip entries only (`groups.skip` also holds unreadable rows), and the summary line may only be
appended to, never changed, so the previous image's `compose.ts` `SUMMARY_LINE` keeps matching.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | 3 on the branch (`3878686` identity, `f4712d6` research, this step `docs(digest-always-one-pick): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 15 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-always-one-pick/plan.md` | Plan: Phase 1 Pick and render (`autoPick`, pick section, summary-line suffix); Phase 2 Subject, build word, seam, docs and the seam sweep; `## Autonomous decisions`; `## Progress` 15 rows |
| `context/changes/digest-always-one-pick/plan-brief.md` | Two-page brief with the key decisions table |
| `context/changes/digest-always-one-pick/change.md` | Frontmatter `status: preparing → planned` |
| `context/changes/digest-always-one-pick/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-always-one-pick` (observed) |
| grep `BUILD_SKIPPED_ERE` over `src deploy scripts tests` | `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts`, `src/core/run-build-digest.test.ts`; wrapper spells it verbatim in `friday_alerts`; `ad-ops-root` does not read `build-digest:` (observed) |
| grep `sources_failing` (non-test) | only `run-build-digest.ts` and AGENTS.md (documented ending) → new word placed before it (observed) |
| grep `renderDigest\|composeDigestMail` callers; `tests/e2e` for digest files | callers `run-build-digest.ts`, `run-send.ts` only; no E2E reads the digest (observed) |
| `.ci-local/fa0b82e…/e2e.log` | line `113 passed (2.5m)` (cited by row 2.7) |
| `roadmap.md` grep `digest-always` | 0 → no roadmap edit |
| lint / typecheck / unit / build / smoke / e2e | not run — docs-only step, no code changed |
| Claude calls | 0 |

## 4. Next command

`/10x-plan-review digest-always-one-pick`

## 5. Open

- Manual rows (human checklist): 2.8 [human] Polish copy (section „⭐ Wybór automatyczny”, explanatory line, subject
  „0 warto obejrzeć, 1 wybór automatyczny”, summary-line suffix) — `src/core/digest/render.ts` `renderDigest`,
  `src/core/mail/compose.ts` `composeDigestMail`; 2.9 [human] ranking accepted and checked on the first real
  all-„Pomiń” digest — `src/core/digest/auto-pick.ts` `autoPick`; 2.10 [human] PRD FR-009 departure, `/10x-prd` after
  ship. Reviewer rows 1.5, 2.6, 2.7 (CI at ship).
- DESIGN-GAP (Phase 1 change 3): the mark copy has no source; noted in `change.md` § Portal and design by the
  implement step.
- Follow-ups to file at archive: portal pick mark (Trigger „owner asks to see the pick in the portal, or the pick gets
  stored”); model-score hybrid (c) (Trigger „owner judges the deterministic pick poor on a real week”). Carried
  unchanged: `2026-11-11-digest-email-delivery` #1, `2026-11-26-verdict-skim-narrowing` #5.
- No `deploy/systemd`/`deploy/ops` change planned → no reinstall at ship.

## 6. Autonomous decisions

- **No questions asked** (contract rule 1): research and the owner's fixed scope settled every product choice;
  complexity LOW. Would change: none in this step.
- **Two phases, both `tdd`, `Full e2e in phase gate: no`**; research's optional docs phase folded into Phase 2.
  Would change: plan-review finding Phase 2 too large.
- **` auto_pick=` before ` sources_failing=`** (research said after): keeps the documented line ending, precedent of
  `summarise-failure-visibility`. Would change: a parser anchored on the new word at the end.
- **Pick as a full entry; picked post's meta drops „pomiń”.** Would change: owner preferring the short form or the
  stored word (row 2.8).
- **Subject keeps the honest watch count.** Would change: owner wanting „1 warto obejrzeć”.
- **`[human-review]` PRD FR-009 departure** (carried from `change.md` decision 5) → row 2.10.
- **AGENTS.md clause „GitHub `Deploy` disabled since 2026-11-27 (owner, billing); deploys via
  `scripts/prod-deploy-local.sh` only”** placed in Phase 2 change 4 on the `deploy.yml` bullet (owed by the
  orchestrator). Would change: the owner re-enabling the workflow.
- No `plan.md` validator beyond one re-read; Progress rows map one-to-one to Success Criteria (4+1, 5+5).
