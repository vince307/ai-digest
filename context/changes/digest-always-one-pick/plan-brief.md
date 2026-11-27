# digest-always-one-pick — Plan Brief

> Full plan: `context/changes/digest-always-one-pick/plan.md`
> Research: `context/changes/digest-always-one-pick/research.md`

## What & Why

When every item of a week's digest (videos and posts together) sits in „⏭ Pomiń”, the owner gets a mail with
nothing to watch. Owner rule (2026-11-26): never an all-„Pomiń” digest — one item, the best by an internal weighting,
is promoted and visibly marked as an automatic pick; one for the whole digest, only in that case.

## Starting Point

`renderDigest` groups the week's stored summaries by verdict; `composeDigestMail` builds the subject from the
summary line's watch count; `runBuildDigest` re-renders the whole unsent week on every build and prints one
`build-digest:` line, whose `skipped=` the Friday wrapper greps.

## Desired End State

An all-„Pomiń” week opens with `## ⭐ Wybór automatyczny`, an explanatory line and the picked item as a full entry
(no longer listed under „Pomiń”); the subject reads `AI Digest W<ww> — 0 warto obejrzeć, 1 wybór automatyczny`; the
summary line ends ` · wybór automatyczny: 1`; the build line carries ` auto_pick=1`. Every other week is unchanged.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Weighting | Deterministic ranking at render time | Old rows dominate W49 and stored owner prompts would not emit a model score. | Research |
| Ranking key | whats_new count, highlights count, complete text, newer, id | Concrete content signals, total order, no model call. | Research |
| Pick condition | Readable watch+skim (videos+posts) = 0 and ≥ 1 readable skip | An unreadable entry is useless to read and never blocks. | Research |
| Stored verdict | Unchanged | Portal, `verdict-skew` and rollback stay truthful. | Research / change.md |
| Subject | Honest watch count + „, 1 wybór automatyczny” | Never claims a verdict the model did not give. | Research |
| Journal word | ` auto_pick=<0\|1>` before ` sources_failing=` | Documented line ending kept; wrapper ERE position-free. | Plan (research said after) |
| Pick form | Full entry; picked post drops „pomiń” in meta | Only item worth reading that week; avoids a contradictory label. | Plan |
| Phases | 2, both `tdd`, no phase E2E | No UI or route touched; impl-review and CI run E2E. | Plan |

## Scope

**In scope:** `autoPick` (new `src/core/digest/auto-pick.ts`), the pick section in `render.ts`, the subject in
`compose.ts`, the `auto_pick=` word in `run-build-digest.ts`, seam rows, AGENTS.md/runbook § 15 text, the AGENTS.md
clause that GitHub `Deploy` is disabled since 2026-11-27.

**Out of scope:** model score, schema/prompt/migration changes, a portal mark (DESIGN-GAP follow-up), an alarm,
any `deploy/systemd`/`deploy/ops` change, PRD hand edits.

## Architecture / Approach

A pure function over the week's `DigestEntry[]` picks at most one readable skip entry; `renderDigest` places it in a
new first section and appends a suffix to the summary line (prefix kept for the previous image's parser);
`composeDigestMail` reads the optional suffix; `runBuildDigest` prints the count.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Pick and render | `autoPick` + pick section, Pomiń removal, summary-line suffix | Unreadable entries leaking into candidates |
| 2. Subject, build word, seam, docs | Subject, ` auto_pick=`, rollback and ERE rows, docs sweep | Breaking the previous `SUMMARY_LINE` or `BUILD_SKIPPED_ERE` |

**Prerequisites:** branch `feat/digest-always-one-pick` at the research commit; no live Claude call.
**Estimated effort:** ~2 implement sessions plus review; target production before the W49 send (2026-12-04).

## Open Risks & Assumptions

- The ranking key is unmeasured on real skip rows (local DB has no summaries); owner checks the first real pick.
- Polish copy is proposed (DESIGN-GAP) and needs owner acceptance; PRD FR-009 departure needs owner word.

## Success Criteria (Summary)

- An all-„Pomiń” week always mails exactly one marked pick; other weeks are byte-identical.
- A rollback to the previous image still sends a new-image file; the Friday `digest-skipped` alarm still works.
