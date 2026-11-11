# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-plan` step of run `2026-11-11-audit-fixes-s09`. `plan.md` has six phases: five `tdd` phases
(engine catch hygiene, send path, engine commands and the line contract, daily wrapper, check liveness) and one
`impl` phase (docs and owner rows). Progress has 48 rows. The reviewer must not accept any change that makes a stop
silent in either install order. The wrapper reads the engine's `^stopped: ` and `^0/[1-9]… channels ok` lines, and
the Phase 3 contract tests pin them.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | 3 on top of `0eca3c0`: change identity; research; `docs(audit-fixes-batch): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (via `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 48 (`grep -c '^- \[ \]' plan.md`): 35 automated, 9 `[reviewer]` (4 of them `(CI at ship)`), 4 `[human]` |
| Working tree | clean after the commit |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-batch/plan.md` | full plan: 6 phases with `Driver:` lines, Critical Implementation Details (install-order safety, output capture, stamp, DST-safe previous week, notify header keep), Known risks, Autonomous decisions A1–A12, `## Progress` |
| `context/changes/audit-fixes-batch/plan-brief.md` | two-page brief with the decision table |
| `context/changes/audit-fixes-batch/change.md` | frontmatter `status: planned` (helper) |
| `context/changes/audit-fixes-batch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| Success Criteria ↔ Progress (awk count per phase) | 6/6, 6/6, 8/8, 8/8, 8/8, 12/12, one to one |
| `grep -n '^Driver\|^Full e2e' plan.md` | every phase has a `Driver:` line, a `Driver why:` line and `Full e2e in phase gate: no` |
| `scripts/ci-local.sh` logs at `0eca3c0…` (`.ci-local/<sha>/{gate,ops-check,image}.log`, read locally) | cited lines seen: `Test Files  45 passed (45)`, `::: shellcheck (15 files)`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs through the forced command: …`, `PASS: notify-failure fails closed without SMTP configuration (exit 2, names SMTP_HOST)`, `ALL PASSED` |
| `metadata-guard.mjs inspect` then `mark-planned` | `{"changed":true}` |
| lint / typecheck / vitest / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review audit-fixes-batch`

## 5. Open

- Human checklist (plan Phase 6). 6.9: reinstall `deploy/` only after `scripts/prod-verify.sh <merge sha>` exits 0,
  Saturday–Wednesday, never Friday 05:00–09:15, with no unit running. 6.10: observe the first daily run with the new
  wrapper. 6.11: observe the first Friday check. 6.12: confirm the Mon–Thu check rule (`check-sent --previous`)
  against the owner's 5.15.
- Known risk: `After=` ordering of independently queued jobs (`ai-digest-check.service`). The backstop is `lock 300`
  in `ai-digest-run.sh` `mode_check`, which fails loud.
- Coupling: the wrapper classifier in `ai-digest-run.sh` reads `runFetch`'s summary line. S-09 (the next slice) may
  change `fetch`. Phase 6 writes a follow-up with `Trigger: S-09 blog-post-summaries`.
- Deferred with Triggers (Phase 6 writes `follow-ups/review-fixes.md`): DG-1, DG-2, SE-5, PL-3, EF-3, EF-4,
  friday-run #12, #13d, and the "abandon an older week" command.
- PRD FR-012 is narrowed for the daily run by owner decision #16, with no PRD edit (plan A10).
- No `lessons.md` in the foundation folder.

## 6. Autonomous decisions

- **AskUserQuestion steps of `/10x-plan` skipped.** Complexity HIGH, 0 questions; the phase structure was approved in
  place. Research plus owner decisions #14–#16 settle the design. Would change: none in an autonomous run.
- **B1 over B2** (plan A1): `SuccessExitStatus=1` on the daily unit, with alerts raised to ≥ 2. Rejected B2 (wrapper
  maps items-only to 0) because it hides item failures. Would change: the owner preferring `exit=0`.
- **`check-mail` first in `mode_daily`** (A2). Would change: none.
- **OB-4 neutral subject** `AI Digest — alarm kontroli (exit <status>)` (A3). Rejected per-cause exit codes. Would
  change: the owner wanting the cause in the subject.
- **#11 via `After=` + `lock 300`, `TimeoutStartSec` unchanged** (A4). Rejected a 5 h lock wait, because flock is
  not FIFO. Would change: the queue-ordering risk observed on the server.
- **Mon–Thu check asks about the previous week** (A5). This narrows the 5.15 "alarm only" policy for the check, so
  `[human]` 6.12 confirms it. Would change: the owner answering "keep alarming".
- **OB-5 split** (A6), **SE-7 exit 1 `skipped:`** (A7), **narrow `unsentOlder`** (A8), **one shared flag array**
  (A9).
- **Drivers: tdd ×5, impl ×1** (A11). Research proposed `impl` for the wrapper phases, but stub-binary tests can
  lead them, as in the S-07 wrapper phase. Would change: a phase agent finding the behaviour present
  (`Driver: tdd → impl`).
- **Six phases kept** rather than merging P1 and P2. Each touches a different test suite, and both are mid-sized.
  Would change: plan-review finding either one trivial.
