# Handoff — `video-verdict-summary` (slice S-04)

Written by the Phase 4 step (`/10x-implement video-verdict-summary phase 4`, run `2026-11-10-s03-s04`). Phase 4 is committed (`76877af`); the slice is mid-implementation. The next agent must not get this wrong: Phase 5 is docs, follow-ups and live tuning, and its live calls must use a temporary root with a copied database, never `data/`, and never `ANTHROPIC_API_KEY`.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | `eed9e72` … `a6af5a8` (P1), `7dc4300` (P2), `90c51f6` (P3), `76877af` (P4), then `docs(video-verdict-summary): handoff po p4` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 16 (`grep -c '^- \[ \]' plan.md`); 4.1–4.5 ticked; 4.6, 4.7 are `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `Dockerfile` | removed `ARG CLAUDE_CODE_VERSION` and the global `npm i -g @anthropic-ai/claude-code`; comment names the SDK-bundled binary |
| `scripts/image-smoke.sh` | `claude --version` check replaced by: bundled binary (exactly one `*claude-agent-sdk-linux-x64*` file `claude`) version `2.1.322`, no `claude` on PATH, `summarise` offline exit 0 with `No videos waiting for a summary`, `summarise` with `ANTHROPIC_API_KEY=smoke-key` exit 2 naming the variable without the value |
| `deploy/README.md` | § 10 bullet and the `Dockerfile` table row and size sentence reworded (Polish): Claude binary comes with the SDK, update = SDK bump |
| `context/changes/video-verdict-summary/plan.md` | Progress 4.1–4.5 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| `rg -n "CLAUDE_CODE_VERSION\|@anthropic-ai/claude-code" Dockerfile scripts deploy` | nothing (exit 1) |
| `docker build --platform linux/amd64 -t ai-digest:local .` (sandbox off) | OK; image has only `claude-agent-sdk-linux-x64` (glibc), `src/core/prompts/summarise.md` present, `command -v claude` empty |
| `scripts/image-smoke.sh ai-digest:local` | all PASS incl. `PASS: claude-agent-sdk binary 2.1.322 (Claude Code)`, `PASS: no claude on PATH`, `PASS: summarise loads in the image: nothing waiting, exit 0`, `PASS: summarise refuses ANTHROPIC_API_KEY`; `ALL PASSED` |
| Break: literal `2.1.321` in the smoke | `FAIL: bundled claude version is '2.1.322 (Claude Code)'`; restored (meta-check: the message shows the version comes from the binary's own `--version` output, not from `package.json`) |
| shellcheck v0.11.0 (AGENTS.md command) | clean (exit 0) |
| actionlint 1.7.7 | clean (exit 0) |
| `pnpm lint` / `next typegen && tsc --noEmit` | OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 33 files / 574 tests passed (baseline 28 / 527; P1–P3 delta +5/+47; P4 +0) |
| `pnpm build` | OK |
| Image size | `docker image ls`: before 1.16GB (old image, `e7b73c08efdf`), after 1.03GB: smaller, within the ~5 % bound only as a reduction (row 4.7 stays for the reviewer) |
| E2E | skipped: `Full e2e in phase gate: no`, E2E off |

## 4. Next command

`/10x-implement video-verdict-summary phase 5`

## 5. Open

- `[reviewer]` Progress 1.5, 2.5, 3.6, 4.6 (CI at ship: `ci-local --log <sha> image` must show `^PASS: claude-agent-sdk binary 2\.1\.322` and `ALL PASSED`), 4.7 (size recorded above: 1.16GB to 1.03GB).
- Carried (plan "Known risks"): `apiKeySource` live unobserved; the SDK runtime binary is proven spawnable only by S-07's first call (smoke runs `--version` and loads the module); JSON-schema keywords (`maxItems`, `pattern`) live; verdict quality is a human judgement (Phase 5 tuning).
- Production image change for the PR owner section: global Claude CLI `2.1.319` replaced by the SDK-bundled `2.1.322`; closes follow-up `2026-11-08-vps-agent-ops` #1 (Phase 5 notes it in the follow-ups file).
- Phase 5 follow-ups (`follow-ups/review-fixes.md`, 6 `Trigger:` lines) unchanged; `[human]` rows 5.8–5.11 remain.

## 6. Autonomous decisions

- **Driver `impl`** as the plan says; no redirect.
- **Binary lookup in the smoke** by `find /app/node_modules -path '*claude-agent-sdk-linux-x64*' -type f -name claude` with exactly-one check, so the musl package (not installed in the image) could not satisfy it silently. Would change: pnpm starting to install the musl variant too.
- **Extra PASS line** `no claude on PATH` (plan listed three new lines; this is a fourth, from the plan's "and no `claude` on PATH"). Would change: wanting the plan's exact count.
- **README wording** also touched the size sentence (`binarka Claude z SDK`); size figure left at ~1.15 GB (measured 1.03 GB). Would change: the maintainer wanting the figure updated.
- **Handoff commit** separate, `docs(video-verdict-summary): handoff po p4`; stopped after Phase 4.
