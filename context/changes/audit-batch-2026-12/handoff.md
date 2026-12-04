# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-implement` step for phase 6 (the last phase: list-mail test over real render output, docs, follow-ups, seam sweep) is committed (`2cf4b7a`); phases 1-5 are `f94858b`, `7c6b708`, `9589a2a`, `f973779`, `a8a30b5`. All implementation phases are done and `change.md` is `implemented`. The next agent must not get wrong: phase 1 must be deployed and reinstalled before Tuesday 2026-12-08 05:00 (H-179), and the open `[reviewer]`/`[visual]`/`[human]` rows are not the implementer's to tick.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 5 docs/plan commits + p1 `f94858b`, p2 `7c6b708`, p3 `9589a2a`, p4 `f973779`, p5 `a8a30b5`, p6 `2cf4b7a` + phase docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | only `[human]`/`[reviewer]` rows: 1.10-1.13, 2.6, 2.7, 3.7, 4.6, 4.7, 5.8-5.10, 6.5-6.11 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/list-mail.test.ts` | new `describe` over real `renderDigest` output: both owner sections present in the Markdown, absent from list-mail text and html (OB-432) |
| `AGENTS.md` | new bullet „Audit batch 2026-12”; `newsletter check`, `send --confirm`, `dead=`, `db=`, `via=` on every outcome, `no_one_click_field`, narrowed `origin_mismatch=`, `newsletter:18`, `check 60`, `tuesday 12` |
| `deploy/README.md` | `Deploy` wording (header, table row, manual path, § 13 title, „powyżej”); `origin_mismatch` two doors; `via=`/`no_one_click_field`; the 670 s / 780 s budget sentence |
| `deploy/systemd/ai-digest-run.sh` | comment above `mode_check`: the budget sum made consistent (670 s, last 110 s) |
| `src/core/newsletter/door.ts` (+ test) | store reason and `no_one_click_field` join by `+`: one `reason=` word |
| `context/changes/audit-batch-2026-12/follow-ups/review-fixes.md` | OB-414, OB-401, OB-409, OB-410, wrapper-alarm-gaps retry count, portal-backup-watch #1, each with `Trigger:` |
| three archived `follow-ups/review-fixes.md` | closed entries: newsletter-delivery-audit-fixes #1 (`9589a2a`), digest-always-one-pick #2, two-weekly-editions #9 (`sentByTheWeekRow`) |

## 3. Verification

| Command | Result |
|---|---|
| Vitest (sandbox off) | 251 files / 5121 tests (phase 5 baseline 251 / 5119, +0 files, +2 tests: list-mail real-render row, door `+` row) |
| lint + format:check, typegen + tsc, `pnpm build`, smoke 3100, `bash -n` wrapper | clean / OK / OK / OK / OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Seam greps over `src/ deploy/ AGENTS.md` | `Wcześniejsze wydanie`: none. `edition-orphaned` Friday sentence: only in the Friday path and a test asserting the check does not quote it. `11min`: none. `595 s`: found, the budget comment was inconsistent (655 then 670, „last 125 s”) → rewritten, fixed. `newsletter:12`, `check 48` in AGENTS.md: stale → fixed (18, 60, tuesday 12). `send store=` without `db=`: none (all carry `db=`). `four doors` / `origin_mismatch` counting four doors in AGENTS.md and README: stale → fixed; the wrapper/fixtures comment „on the four doors” at `ai-digest-run.sh` and `engine-line-fixtures.ts` left as is (describes the origin check, still on four doors; the count is two). `potwierdzenie lub wypis`: only a negative test assertion. Duplicated helpers: none found (no second read-only opener pattern, no second host parser; the EREs are the fixture/wrapper pairs a test keeps equal) |
| Break: `section()` in `render.ts` emits `### ` | red: new list-mail row, render golden rows, `compose.test.ts` HTML row. Old hand-built list-mail rows stayed green (proves OB-432's gap: they never saw the renderer's headings). Restored by `git checkout`, suite green |
| Phase-5 oddity (two `reason=`) | fixed cheaply: `reason=no_store+no_one_click_field`; new test row |

## 4. Next command

`/10x-impl-review audit-batch-2026-12`

## 5. Open

**Phases**: none left.

**`[human]` rows (blocks: none)**: 1.10-1.13, 2.6, 2.7, 3.7, 4.6 (`[human-review]`: Caddy server paths unobserved), 4.7 (DESIGN-GAP), 5.8, 5.9 (`[human-review]`), 5.10 (DESIGN-GAP), 6.9-6.11. `[reviewer]` rows 6.5-6.8 are for impl-review and CI at ship.

**Carried risks**: Caddy paths unobserved; `send --confirm` during an in-flight send; `newsletter-missing` when every subscriber went `gone` mid-run; wrapper words reach the server only through `scripts/prod-reinstall-local.sh` (before 2026-12-08 05:00). The new `+` join is a product-visible change of the phase-5 journal word (tagged in §6).

No `QUESTION:` lines.

## 6. Autonomous decisions

1. **Phase 6 is `impl`**, as planned; commit type `docs` (mostly docs and a characterization test, plus one tiny code change). Message taken as proposed.
2. **Oddity fix** `[human-review]`: joined `reason=<store>` and `no_one_click_field` by `+` instead of ` reason=`, so a line carries one `reason=` word. Rejected: leaving it recorded only. Would change: a consumer that parses the old repeated form (none found in `src/` or `deploy/`).
3. **Wrapper/fixture comments** „on the four doors” left unchanged: they describe the doors that log `reason=origin`, not the count.
4. **Closed follow-ups** were appended to the archived files (append only), not edited in place.
