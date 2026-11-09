# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-implement gated-server-deploy phase 2` step of run `2026-11-09-f02-f03`. Phase 2 is committed (`c2caa11`): `install-ops.sh` installs the `ad-deploy` account and the container test proves it. The next agent must still not dispatch the workflow, write secrets/variables or touch the server; every server step is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | phase 1 `ec24695` and its docs commit, phase 2 `c2caa11`, plus this handoff/SHA docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; 2.1-2.4 and 2.6 ticked with `c2caa11`; 2.5 and 2.7 left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `deploy/ops/install-ops.sh` | installs `ad-deploy` (user, `.ssh`, both scripts, sudoers `ai-digest-deploy`, drop-in `62-ai-digest-deploy.conf`); second sshd comparison over `ops`, `root`, `ad-ops` |
| `deploy/ops/install-ops.test.sh` | new assertions: account files/sudo/sshd, `as_deploy` stdin proof, env_reset, mutual root-script refusal |
| `scripts/ci-local.sh`, `.github/workflows/image.yml`, `AGENTS.md` | shellcheck sets (and AGENTS.md structure line) list `ad-deploy` and `ad-deploy-root` |
| `context/changes/gated-server-deploy/plan.md` | Progress rows ticked |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| container test (`docker run ... install-ops.test.sh`, sandbox off) | the three new PASS lines (`ad-deploy: files, sudo rule and sshd scoped to ad-deploy`, `ad-deploy deploy reads the token from stdin through sudo`, `ad-deploy and ad-ops cannot run each other's root script`) then `ALL PASSED`; second run `done: no changes`; first try, no red phase (impl driver) |
| shellcheck v0.11.0 over the extended set | prints nothing (rc 0) |
| `rg -c deploy/ops/ad-deploy-root` | 1 in each of `scripts/ci-local.sh`, `image.yml`, `AGENTS.md` |
| Break (a): drop-in without `Match` line (scratch copy via `INSTALL_SH`) | red: `effective sshd config of ops/root/ad-ops changed; previous state restored` |
| Break (b): `ad-deploy` exec sudo with `</dev/null` (scratch copy) | red: files PASS line still shown, stdin proof fails with `no valid registry token` instead of `registry login failed`. Meta-check: a well-formed token reaches `docker login` (fails: no docker) only if stdin arrives, so the two messages differ and (b) distinguishes "stdin arrives" from "script fails anyway" |
| `validate-rule-files.sh` | FAIL, not caused by this phase: `MISSING: deploy/deploy.sh (asserted in agent-contract.md)`; the contract cites CoiledSpring's `deploy/deploy.sh` as a read-only reference, and the same FAIL appears before my changes (stash check). Row 2.5 NOT ticked. ARTIFACT GAP: the orchestrator should word that contract path so the validator skips it |
| `pnpm lint` / typegen + `tsc` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` | 20 files / 369 tests passed (baseline 19 / 336; phase 1 delta +1 / +33; this phase +0 / +0) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd gated-server-deploy phase 3`

## 5. Open

- **Row 2.5** left: validator FAIL is the contract's `deploy/deploy.sh` mention (see §3), outside this change's files.
- **Rows 1.6 and 2.7 `[reviewer]`** left. 2.7: at ship, `scripts/ci-local.sh --log <PR head sha> ops-check` must show `PASS: ad-deploy deploy reads the token from stdin through sudo` before `ALL PASSED`.
- Phase 3 notes: `deploy/ops/ad-deploy-root` messages used by the installer test: `no valid registry token` (absent image, missing/malformed token), `registry login failed`. The workflow must pipe the token on stdin to `ssh ad-deploy deploy <sha>` (single `deploy <sha>`; `MAX_WORDS=2`). The shellcheck set in `ci-local.sh` is derived from `git ls-tree`, so `ops-check` lists 12 files once actionlint lands (row 3.8 counts that).
- Earlier open items still hold: Profile change proposal, `[human]` checklist (plan Phase 4 rows 4.9-4.17), archive rule (F-02 -> `in-progress`), Known risks, follow-ups for Phase 4 (see plan.md Profile change and Known risks).

## 6. Autonomous decisions

- **No `AskUserQuestion`.** Manual gate, commit message and "next phase" prompts decided in place: commit the planned set only, Polish message `feat(gated-server-deploy): instalator konta ad-deploy i dowod w kontenerze (p2)`, stop after the phase. Would change: an interactive session.
- **Driver `impl`** as the plan says; no red phase.
- **Stdin proof uses a well-formed fake token** (30 chars) instead of the plan's literal `no token` / `token rejected` messages: `ad-deploy-root` has one message for absent/malformed token, so the proof that stdin arrives is that a well-formed token reaches `registry login failed`. Would change: splitting the two messages in `ad-deploy-root`.
- **Second drop-in comparison is its own `snapshot_deploy`** (ops, root, ad-ops) rather than widening the first one, so the ad-ops drop-in logic stays unchanged. Would change: wanting one shared function.
- **Row 2.5 not ticked** (validator FAIL outside my files); contract not edited (not mine). Would change: orchestrator fixing the contract line.
- **SHA ticking**: rows ticked in the phase commit, sha appended in a separate docs commit with this handoff; no amend.
- **AGENTS.md structure line** also names the deploy account (the plan listed only the shellcheck command).
