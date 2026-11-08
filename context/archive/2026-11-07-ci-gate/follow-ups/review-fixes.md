# Follow-ups — ci-gate

## Refresh test-plan after CI exists
`context/foundation/test-plan.md` § 4 row "Provider/platform" and § 5 gate locations still say "CI po roadmapie F-02". Refresh through the owning skill, not by hand.
Trigger: /10x-test-plan --refresh

## Stop hook runs tsc without typegen
`end-of-turn.sh` runs `tsc --noEmit` without `next typegen`; it is red on a fresh checkout (`TS2304 LayoutProps`).
Trigger: /10x-configure-hook

## Widen the standing authorisation
Profile § 5 still stops the run at an open PR. Allowing merge on a green `gate` is the maintainer's decision.
Trigger: first green CI run on main
Closed 2026-11-08 by change `ci-local` (`context/archive/2026-11-08-ci-local/`): the maintainer widened profile § 5 on 2026-11-07, and `ci-local` rewrote it to merge on a green `ci-local` commit status plus impl-review `MERGE: CLEAR`.

## Google Fonts fetched at build
`next build` fetches Google Fonts; a transient network failure reads as a red `build` step.
Trigger: a red build step in CI whose log names fonts.googleapis.com
