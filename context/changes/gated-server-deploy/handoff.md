# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-tdd gated-server-deploy phase 1` step of run `2026-11-09-f02-f03`. Phase 1 is committed (`ec24695`): `ad-deploy` and `ad-deploy-root` exist and are proven offline. The next agent must still not dispatch the workflow, write secrets/variables or touch the server; every server step is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | 5 on top of `main` (identity, research, plan, plan review, `ec24695` phase 1) plus this handoff/SHA docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 33 (`grep -c '^- \[ \]' plan.md`); 1.1–1.5 ticked with `ec24695`; 1.6 `[reviewer]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/ops/ad-deploy.test.ts` | new: 33 tests (shim, `deploy`, token handling, label, smoke, lock, PREV_TAG, retention, usage, status, help) |
| `deploy/ops/ad-deploy` | new: forced command shim (`MAX_WORDS=2`, stdin inherited by `exec sudo -n`) |
| `deploy/ops/ad-deploy-root` | new: root script, `cmd_deploy`, `write_env`, `prune`, `smoke`, `cmd_status` |
| `context/changes/gated-server-deploy/plan.md` | Progress rows 1.1–1.5 ticked with sha |
| `context/changes/gated-server-deploy/change.md` | `status: implementing` |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| RED (stubs `exit 1`) `vitest run deploy/ops/ad-deploy.test.ts` | 27 failed / 6 passed; first assertion: `AssertionError: expected 1 to be +0 // Object.is equality` (deploy happy path), also `expected '' to contain 'app_tag=none\n'` |
| GREEN same command | 33 passed. Two test bugs fixed on the way (presence `docker image inspect` is allowed before login; status needs `STUB_PRESENT=1`), no production change for them |
| `/bin/bash -n` both scripts; shellcheck v0.11.0 | ok; clean after quoting the `--tmpfs` array element (SC2054) |
| Break (a): `write_env` before `smoke` | red: both smoke-failure tests; restored |
| Break (b): `-p "$token"` instead of `--password-stdin` | red: the happy-path test (stdin assertion + DRY login argv) and the no-token-in-output test; restored. Meta-check: the argv goes through `%q` into the DRY line, so the "never prints the token" test inspects the full login argv for the token value, not merely the absence of a flag |
| Break (c): rewrite `deploy.env` without the key exclusion | red: happy path and same-sha redeploy tests; restored |
| `pnpm lint` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 20 files / 369 tests passed (baseline 19 / 336, +1 file, +33 tests) |
| `pnpm build` | OK |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Hooks (lint/related tests/end-of-turn) | no complaints at commit |

## 4. Next command

`/10x-implement gated-server-deploy phase 2`

## 5. Open

- **Row 1.6 `[reviewer]`**: read `cmd_deploy` against Critical Implementation Details (only the validated sha reaches docker; token only on `docker login` stdin; config dir removed on every exit path via the EXIT trap `cleanup`; `deploy.env` written only after `smoke`). Not ticked by this step.
- **Phase 2 must prove (not testable offline):** token through `sudo` with `use_pty` (installer container test); `ad-deploy-root` run really as root (`flock` on fd 9 on `$APP_DIR/.deploy.lock`, `mktemp -d` config dir, `docker image ls` ordering and `CreatedAt` format are only stubbed here).
- **Implementation notes for later phases:** `deploy` prints `app_tag=`, `prev_tag=`, `result=deployed`; `status` prints `app_tag=`, `prev_tag=`, `image=`, `image_present=`; the revision-label-absent case prints `note: revision label absent on …` to stdout; smoke failure/lock/login failures exit 1 via `die`. Presence is checked with `docker image inspect` before login (a read, so a missing image is expected to appear in the stub log).
- Earlier open items still hold: Profile change proposal, `[human]` checklist (plan Phase 4 rows 4.9–4.17), archive rule (F-02 → `in-progress`), Known risks, follow-ups for Phase 4 (see the previous handoff content in plan.md § Profile change, § Known risks).

## 6. Autonomous decisions

- **No `AskUserQuestion`.** Manual gate, commit message and "next phase" prompts decided in place: commit only the planned set (3 new files, `plan.md`, `change.md`), proposed message taken (Polish), stop after the phase. Would change: an interactive session.
- **Driver stays `tdd`.** Implementation was absent (the three files did not exist). No mixed-phase split needed; no inline scaffolding.
- **SHA ticking pattern.** Rows ticked in the phase commit without sha, sha appended in this follow-up docs commit (earlier-phase pattern of `server-transcript-probe`), no amend. Would change: the contract allowing amend.
- **Commit type `feat`** (production scripts dominate the diff), not `test`.
- **Tests exceed the 2–5 budget** (33): the plan lists ≥16 cases and the break matrix needs them; each is one behaviour from plan change 1.
- **Token validation only when the image is absent.** An image already present ignores stdin (even malformed), matching "empty allowed only if the image is already present". Would change: wanting strict rejection of any malformed token.
- **Retention counts APP_TAG and PREV_TAG toward the 3** and removes the rest beyond it; images are listed through `docker image ls … $IMAGE` (no `-f` on rm).
- **Hardcoded sudo-less read path:** `read -r -t 10 -n 256` for the token; a 256+ char line fails the regex and is rejected.
