# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-research` step: research is complete (all five open questions answered from code), nothing is
planned or implemented. The next agent must not reopen the owner's substance (threshold 3, Origin after the honeypot,
clause O and the edition-orphaned sentence accepted) and must keep configuration first in both sign-up doors (order:
type, size, body, config, honeypot, Origin, …) and gate clause O at ≥ 3 on a constant tied to the wrapper by a test.

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` (code tree = `eb619b5` = production) |
| Commits | 2 on the branch: change identity (`332d96f`) + `docs(origin-mismatch-threshold): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/origin-mismatch-threshold/research.md` | findings (a)–(e), every threshold/ERE copy, exact current and proposed copy of clause O, runbook § 7 amendment, check-mail sentence, phase shape |
| `context/changes/origin-mismatch-threshold/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/origin-mismatch-threshold/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/origin-mismatch-threshold` |
| reads of `handleTesterRequest`, `handleSubscribe`, `handleDoor`, `doorLog`, `originCause`/`originAllowed`, `parsePublicUrl`/`readSessionConfig`, `portal_errors_line`, `PORTAL_ERROR_EREs`, `portalErrorClauses`, the check branch of notify-failure, `ad-ops-root` `cmd_runs`, runbook §§ 7/16, AGENTS.md | results in research.md with file + symbol |
| `metadata-guard.mjs inspect` / `mark-researched` | ok, `changed: true` |
| Gate suites | not run: docs-only step, no code changed (baseline on main at 2a01213 from the contract, unverified here) |

## 4. Next command

`/10x-plan origin-mismatch-threshold`

## 5. Open

- Migration: none (profile § 4). No rendered UI, no visual gate.
- Proposed phases (research.md „Phase Shape”): 1 doors (tdd, `Full e2e in phase gate: yes` — door handlers are routes);
  2 counter + threshold + clause O + check-mail sentence (tdd, `no`); 3 docs sweep (impl, `no`).
- `deploy/systemd/ai-digest-run.sh` changes → reinstall after the deploy (`scripts/prod-reinstall-local.sh`); no
  `deploy/ops/ad-ops-root` change (research (e)).
- `[human-review]` carried from change.md decision 2: clause O text names the mailed confirm/unsubscribe link and
  „w ciągu doby” (proposed copy in research.md, `ORIGIN_MISMATCH_CLAUSE`); confirm/unsubscribe refusals have no
  honeypot damping, threshold 3 is the only one.
- Follow-up re-arm: none expected — `src/core/portal/public-form.ts` needs no edit, so the audit-m3-fixes
  `readBoundedBody` follow-up does not fire.

## 6. Autonomous decisions

- Honeypot placed after config, before Origin (rejected: honeypot before config). Why: keeps the plan-review F2
  config-first rule and its test; the owner's rule is only „after the honeypot”. Would change: owner wanting bots to get
  202 on a misconfigured server.
- `doorLog` keeps its signature; the Origin call passes `origin cause=${originCause(…)}` (rejected: hard-coded
  `cause=mismatch`, a new parameter). Would change: a second call site needing a tail.
- Clause O gate: numeric compare with an exported constant (3) plus a test reading `PORTAL_ORIGIN_MISMATCH_MAX` from the
  real wrapper (rejected: a threshold ERE). Would change: nothing in this run.
- No sub-agents: narrow scope, all evidence read directly. No `AskUserQuestion` (contract rule 1).
