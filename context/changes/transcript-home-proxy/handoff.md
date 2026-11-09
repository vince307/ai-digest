# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-plan` step of run `2026-11-09-f02-f03`. `plan.md` (4 phases: tdd, tdd, impl, impl) and
`plan-brief.md` exist; `change.md` is `planned`; roadmap F-03 is `planning`. The next agent must not get wrong: the
proxy value reaches the probe container only through `ad-ops-root`'s root-only temp `--env-file` (five fixed lines,
plan § Critical Implementation Details) and is never printed anywhere; any Vitest child must delete BOTH cases of every
inherited `*_proxy` variable (the agent sandbox sets them, lowercase wins) and run the guard child before the probe.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | 3 on top of `main` (identity; research; `docs(transcript-home-proxy): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`, `changed: true`) |
| `## Progress` rows remaining | 33 (`grep -c '^- \[ \]' plan.md`), of which 8 `[human]` |
| Working tree | clean after the commit (only the files below staged) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/transcript-home-proxy/plan.md` | full plan: 4 phases, Critical Implementation Details, Archive handling (roadmap), Autonomous decisions, `## Progress` |
| `context/changes/transcript-home-proxy/plan-brief.md` | two-page brief |
| `context/changes/transcript-home-proxy/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | F-03 `ready` → `planning` (At a glance row + `### F-03` body) |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| Success Criteria ↔ Progress mapping (awk count per phase) | 6/6, 8/8, 5/5, 14/14 |
| `Driver:` / `Driver why:` / `Full e2e in phase gate: no` under each `## Phase N:` | present ×4 |
| `metadata-guard.mjs inspect` then `mark-planned` | `changed: true`, `status: planned` |
| `scripts/ci-local.sh` logs read for `[reviewer] (CI at ship)` rows | `.ci-local/33e9cbc25885e273d2a5c94a8c6231bbdb74c51c/{gate,ops-check,image}.log`: `Test Files … 22 passed (22)`, `PASS: probe-transcripts without APP_TAG exits 1 before docker`, `PASS: probe-transcripts offline: 8 error rows, exit 1` seen |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed (baseline in contract: 22 files / 395 tests) |
| E2E | not applicable (E2E=off; every phase `Full e2e in phase gate: no`) |
| Server contact | none |

## 4. Next command

`/10x-plan-review transcript-home-proxy`

## 5. Open

- Manual-only Progress rows (human checklist, plan Phase 4): 4.7 Pi tinyproxy + ACL; 4.8 server file
  `/opt/ai-digest/transcript-proxy` root:root 0600; 4.9 bridge → tailnet reachability; 4.10 ops re-install; 4.11 new
  image via `Deploy` after F-02 § 13 steps (or § 6); 4.12 re-probe + § 12 row; 4.13 close OQ2 and F-03; 4.14 confirm
  decisions (credentials in the proxy file not `secrets.env`, `user:pass@hostname` accepted, exit 3).
- Risk: `NODE_OPTIONS=--disable-warning=UNDICI-EHPA` unverified in `NODE_OPTIONS`; Phase 1 verifies it, fallback
  (drop the line, accept the stderr warning) is written into the plan.
- Risk: bridge → tailnet egress on the server is inferred (research (c)); `[human]` row 4.9.
- Archive rule: F-03 → `in-progress`, S-03 stays `proposed`, Backlog note per plan § Archive handling (roadmap).
- Follow-ups to be written in Phase 4 (`follow-ups/review-fixes.md`, 5 `Trigger:` lines): audit P5-P7, P9 (S-03);
  Node change; S-03/S-07 env-file rule; percent-encoded credentials; `--js-runtimes node` evidence.
- Profile change: none. Migration: none.

## 6. Autonomous decisions

- Interview replaced (no `AskUserQuestion`, unattended). Complexity treated as MEDIUM with 0 questions: research and
  the contract settled every solution decision. Would change: an interactive session.
- `NODE_USE_ENV_PROXY=1` in the container env over npm `undici`. Why: observed in-image, no dependency. Would change: a
  Node change removing the switch.
- Experimental warning suppressed only for `UNDICI-EHPA` via `NODE_OPTIONS` (rejected `NODE_NO_WARNINGS=1`, rejected
  accepting the noise). Would change: Node refusing the flag in `NODE_OPTIONS`.
- Validator accepts tailnet IPv4 or hostname with optional `user:pass@` now (PRD: paid fallback „przez to samo
  ustawienie”); value always treated as secret. Rejected IP-only. Would change: the maintainer wanting host:port
  printed.
- Credentials in the proxy file, not `secrets.env` (shape-notes) → `[human]` row 4.14. Not against the PRD's literal
  text. Would change: S-07 designing a shared secrets file.
- Exit 3 for "probe did not run" (P3), P4, P8 as `flock` + `docker rm -f`; P1, P2 in; P5-P7, P9 out. Why: one ops
  re-install covers them; P1/P2 change how the closing re-probe reads. Would change: a consumer of the old exit 1.
- Proxy file checked before `APP_TAG` (so the Ubuntu container test proves real root ownership); `proxy_file=` added to
  `status`. Would change: none.
- Four phases as research proposed (drivers tdd, tdd, impl, impl); seam sweep in Phase 4.
- Roadmap F-03 → `planning` committed with the plan (contract overrides the skill's "do not commit"). Clipboard copy
  skipped (unattended). No subagents: research covered the codebase.
