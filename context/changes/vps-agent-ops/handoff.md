# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-plan` step wrote this. `plan.md` has 4 coarse phases (1 `tdd`, then 3 `impl`) and 38 Progress rows, and nothing is implemented yet. Two things the next agent must not get wrong:
- Do not set `PROD_CURRENT_SHA_CMD` in `autonomous-run.env`, and do not put the image build into workflow `CI`. Both make `preflight.sh` FAIL on `main`.
- Every namespaced server name comes from `plan.md` "Critical Implementation Details" and must be used verbatim.

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops`, cut from `main` at `d5532f8` |
| Commits | 3 on the branch: `3ae1e85` change identity, `69ec937` research, and this step's `docs(vps-agent-ops): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`); 10 of them `[human]`, 3 `[reviewer]` (one is `(CI at ship)`) |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/vps-agent-ops/plan.md` | The plan, in four phases: (1) ops scripts test-first, with Vitest `include` widened; (2) install script and its Ubuntu container test; (3) `Dockerfile` and workflow `Image`; (4) runbook, profile § 5/§ 8/§ 10, `AGENTS.md`, follow-ups and seam sweep. It also holds `## Autonomous decisions` and `## Progress` |
| `context/changes/vps-agent-ops/plan-brief.md` | Two-page brief with the key-decisions table |
| `context/changes/vps-agent-ops/change.md` | Frontmatter only: `status: preparing → planned` |
| `context/changes/vps-agent-ops/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/vps-agent-ops` |
| `metadata-guard.mjs inspect` / `mark-planned` | `change.md` hash matched, status → `planned` |
| `grep -c '^- \[ \]' plan.md` | 38. Rows map one to one onto the phase Success Criteria bullets (checked after merging the "src diff" and "gate" bullets in Phases 2–4) |
| Driver lines | every `## Phase N:` body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate: no` |
| Roadmap lookup for Change ID `vps-agent-ops` | no match, so the roadmap was left untouched |
| `context/foundation/lessons.md` | absent, so no lesson applies |
| Local gate | not run: this is a docs-only step and no code changed. The contract baseline on `main` (192 tests in 13 files) is inherited and was not re-measured |
| Docker, shellcheck, actionlint | not run: planning only. They are the proofs of Phases 1–3 |

## 4. Next command

`/10x-plan-review vps-agent-ops`

## 5. Open

- **Gate-scope change in Phase 1:**
  - `vitest.config.ts` `include` becomes `["src/core/**/*.test.ts", "deploy/**/*.test.ts", "scripts/**/*.test.ts"]`.
  - The gate command text is unchanged, but its scope widens. The baseline after Phase 1 is 192 + delta in 15 files.
- **Docker in phase agents (Phases 1–3):**
  - If a phase agent is denied Docker, it returns `NEEDS_CONTINUATION — docker denied` without committing.
  - The orchestrator then runs the named commands with the sandbox disabled, and re-dispatches the phase to commit (plan, "Critical Implementation Details").
- **Values copied at implementation time (Phase 3):**
  - the `yt-dlp_linux` sha256 from release `2026.10.26` `SHA2-256SUMS`;
  - the commit shas of `actions/checkout@v7`, `docker/setup-buildx-action@v4`, `docker/login-action@v4` and `docker/build-push-action@v7`.
  - If either cannot be fetched, report `ARTIFACT GAP`. Never guess them.
- **UNVERIFIED until Phase 2:** whether the `Match User ad-ops` drop-in leaves `ops` and `root` unchanged. The container test settles it with `sshd -T -C`.
- **Ship-time row:** 3.8 `[reviewer] (CI at ship)`, workflow `Image` on the PR head, `ops-check` and `image` both `success`. No log line is asserted, because `Image` has never run.
- **Human checklist after the merge** (Phase 4 rows 4.8–4.17, runbook `deploy/README.md` §§ 2–9). In order:
  1. first `Image` push;
  2. agent key;
  3. `install-ops.sh` as root;
  4. `authorized_keys` line;
  5. `known_hosts` + `Host ad-ops`;
  6. GHCR classic PAT, pull, `APP_TAG` in `/opt/ai-digest/deploy.env`;
  7. `secrets.env` + `root/` owned 1000:1000;
  8. live proof (including `ssh cs-ops help`);
  9. Claude Code allow + sandbox exclusion + session restart;
  10. set `PROD_CURRENT_SHA_CMD` through a PR + `preflight.sh`.
- **Follow-ups**, to be written in Phase 4 to `follow-ups/review-fixes.md`:
  - `Trigger: S-04`: CLI swap to the SDK's binary;
  - `Trigger: F-01`: the `probe-transcripts` body in `ad-ops-root`, plus ffmpeg and `--js-runtimes` checks;
  - `Trigger: F-02`: ownership of `deploy.env`, and whether `Image` moves under deploy;
  - `Trigger: F-02`: close the `better-sqlite3` prebuild entry;
  - `Trigger: /10x-roadmap`: F-01's missing prerequisite.
- **Accepted cost:** `next`/`react` ship in the image through `pnpm install --prod`.

## 6. Autonomous decisions

- **No AskUserQuestion; complexity and budget.**
  - Chosen: 0 questions. Research plus `change.md` settle every product choice, and the remaining design choices are decided below.
  - Rejected: the skill's interview and the phase-approval prompts (the contract forbids asking).
  - Would change it: a maintainer correction at plan-review.
- **The plan's own decisions** are listed in full in `plan.md` "Autonomous decisions":
  - `Image` as a separate workflow that also runs on paths-filtered PRs;
  - shellcheck and the container test in `Image` job `ops-check`, not in `gate`;
  - Vitest scope widened;
  - sha-pinned actions;
  - `probe-transcripts` exits 1 and an argument exits 2;
  - the layout `/opt/ai-digest/{deploy.env,secrets.env,root/}`;
  - `USER node`;
  - `MAX_WORDS=6`;
  - `PROD_CURRENT_SHA_CMD` left empty;
  - `deploy` added to the rule-file roots;
  - 4 phases;
  - profile edits by hand;
  - no roadmap edit.

  Each entry there names what was chosen, what was rejected, why, and what would change it.
- **PRD deviation.**
  - Chosen: none recorded, and so no `[human]` PRD row.
  - Why: the superseded text (yt-dlp via pip, `claude login`, `cd /opt/ai-digest && pnpm run digest`) is in `ai-digest-2-PLAN.md` § 6/§ 7, not the PRD. The change source and shape-notes `## Forward: tech-stack` supersede it.
  - Would change it: plan-review reading a PRD sentence as contradicted.
- **Research's "Image job inside CI" first choice in `change.md`** is formally superseded by the `Image` workflow (research § 3), and the plan follows research.
- **Clipboard hand-off skipped.** Unattended run: no `pbcopy`.
