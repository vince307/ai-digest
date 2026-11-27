# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-new` step of run `2026-11-27-one-pick`: the change folder and `change.md` (identity, claim table,
follow-up triage, autonomous decisions) exist; no research, plan or code yet. The next agent must not get wrong:
the previous image reads summary JSON leniently (zod strip) but the SDK output schema is strict
(`additionalProperties:false`), and every row stored before this change has no score — a fallback ranking is
mandatory.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | 1 on the branch (this step: `docs(digest-always-one-pick): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-always-one-pick/change.md` | Change identity: notes, source, claim table (repo now / correction), portal and design scope, triggered follow-ups, autonomous decisions |
| `context/changes/digest-always-one-pick/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-always-one-pick` (observed) |
| `node -e` with the installed `zod`: `z.object({a}).safeParse({a,score})` and `z.toJSONSchema` | success, extra key stripped; JSON schema carries `additionalProperties:false` (observed) |
| lint / typecheck / unit / build / smoke / e2e | not run — docs-only step, no code changed |

## 4. Next command

`/10x-research digest-always-one-pick`

## 5. Open

- Research questions (from `change.md` § Claims and § Autonomous decisions): weighting source (optional model score in
  `summaries.json` vs deterministic ranking from stored data) and the fallback for old rows; whether the pick counts
  in the subject (`src/core/mail/compose.ts` `SUMMARY_LINE`, `src/core/digest/render.ts` `renderDigest` summary line);
  where the mark shows in the Markdown (a promoted video vs a promoted post, „🎯 Warto obejrzeć” vs „📝 Blogi”);
  a possible `build-digest:` line word without breaking `deploy/engine-line-fixtures.ts` `BUILD_SKIPPED_ERE`.
- Polish copy of the mark is new owner-facing text → the plan needs a `[human]` acceptance row.
- Portal mark is out of scope (DESIGN-GAP if ever shown: no screen in `designs/signal/`); follow-up to be filed by the
  plan/archive with Trigger „owner asks to see the pick in the portal, or the pick gets stored”.
- Fired follow-up to decide in research: `2026-11-11-digest-email-delivery` #1 (`createDigestStore` `weekEntries`
  `summaryFailed` suffix) — carry unless one condition.
- `[human-review]` in `change.md` decision 5: the promoted item departs from the PRD literal „pogrupowane według
  werdyktu”; PRD update via `/10x-prd` after ship.

## 6. Autonomous decisions

- Next step `/10x-research` instead of the skill default `/10x-plan` — fixed by the step prompt; weighting undecided.
  Would change: a decided weighting.
- Direction presentation-only (stored verdict unchanged), no fourth verdict value — rollback safety (previous image's
  `VERDICTS` enum and the `summaries` CHECK). Would change: the owner wanting the pick as a real verdict.
- Portal out of scope; no migration and no `deploy/` change expected. Would change: storing the pick or alarming on it.
- Run contract says „follow-up 4”; the file numbers the entry 3 (same text, Trigger `digest-always-one-pick opened`) —
  treated as the same item, not an artifact gap.
- PRD departure tagged `[human-review]` in `change.md` decision 5.
