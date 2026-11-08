# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The ship step wrote this before pushing: the change is archived to `context/archive/2026-11-08-vps-agent-ops/` and the branch goes to an open PR that the maintainer merges (the change grants an agent account on the production VPS shared with CoiledSpring). Nobody but the maintainer merges, connects to the server or sets `PROD_CURRENT_SHA_CMD`.

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` (cut from `main` at `d5532f8`) |
| Commits | docs (change, research, plan, plan review), Phase 1 `0287db7`, Phase 2 `3c6a2a0`, Phase 3 `36fe25b`, Phase 4 `ae7114b`, epilogue `f3ff518`, review fixes `772f3be`, impl review `d709479`, this handoff, archive commit |
| Pushed / PR / merged | PR/CI recorded in context/runs/2026-11-08-vps-agent-ops/run-log.md; merge and server install by the maintainer |
| `change.md` status | `archived` (set by `/10x-archive` in the archive commit) |
| `## Progress` rows remaining | 11 `- [ ]`: 3.8 `[reviewer] (CI at ship)` (ticked from CI evidence after the PR opens), 4.8–4.17 `[human]` |
| Working tree | clean (`tree-clean.sh`) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/archive/2026-11-08-vps-agent-ops/` | the whole change folder, moved with `git mv` |
| `context/archive/2026-11-08-vps-agent-ops/handoff.md` | this file, final pre-merge state |
| `context/archive/2026-11-08-vps-agent-ops/change.md` | `status: archived`, `archived_at` stamped |
| `context/foundation/roadmap.md` | unchanged: no item with Change ID `vps-agent-ops` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 225 passed in 15 files = baseline 192/13 + 33/2 (Phase 1) |
| `pnpm build` | exit 0 |
| Container test, image smoke, real-sshd proof | inherited from impl-review (`reviews/impl-review.md`), not re-run in this step: no ops or image file changed since `772f3be` |
| Forge CI (`CI`/`gate`, `Image`/`ops-check`, `Image`/`image`, `Image`/`publish` skipped) | recorded in the run log after the PR opens |

## 4. Next command

`none — PR open for the maintainer`

## 5. Open

- `[human]` post-merge checklist, in `deploy/README.md` order: 4.8 first `Image` run on `main` + `ghcr.io/vince307/ai-digest:<merge sha>`; 4.9 key `~/.ssh/ai_digest_ops`; 4.10 copy `deploy/` + `install-ops.sh` as root; 4.11 `authorized_keys` line; 4.12 `known_hosts` + `Host ad-ops`; 4.13 GHCR pull + `APP_TAG` in `deploy.env`; 4.14 `secrets.env` + `/opt/ai-digest/root/` 1000:1000; 4.15 live proof (row's "-L" = runbook § 8's `-R` line); 4.16 Claude Code permissions + restart; 4.17 `PROD_CURRENT_SHA_CMD` through a PR + `preflight.sh`.
- Follow-ups in `follow-ups/review-fixes.md`: S-04, F-01, F-02 ×3 (incl. engine uid), /10x-roadmap.
- Observations: `ad-ops-root` shebang `#!/usr/bin/env bash`; version literals in `scripts/image-smoke.sh` duplicate the Dockerfile ARGs.

## 6. Autonomous decisions

- **Archive despite open rows.** Chosen: `Continue archiving (Recommended)` — 0 automated, 11 manual pending. Rejected: resume implementation. Why: 3.8 is proven by the PR's CI, 4.8–4.17 are post-merge server/Mac steps the maintainer runs. Would change it: an automated row still open, or CI disproving 3.8.
- **No SHA repointing.** Chosen: archive without repointing. Why: no PR merged yet, the SHAs are on the branch; the maintainer's merge decides. Would change it: a squash merge, handled by a later archive-sha note on `main` if wanted.
- **Row 1.9 without a sha suffix** left as is (evidence is the impl-review report).
