# Handoff — `markdown-weekly-digest` (slice S-05)

Written by the `/10x-implement` Phase 4 step of run `2026-11-11-s05-s08-s06`. Phase 4 (image proof, docs, follow-ups, live check, seam sweep) is committed `7929cff`; all four phases are done and `change.md` is `implemented`. The next step is `/10x-impl-review`.

## 1. State

| | |
|---|---|
| Branch | `feat/markdown-weekly-digest`, cut from `main` at `6a6e1f7` |
| Commits | docs commits, `91a9531` (p1), `3005dd3` (p2), `f1bb610` (p3), `7929cff` (p4), plus the sha/epilogue and handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 9: 1.5, 2.5, 3.5, 4.10, 4.11, 4.12 `[reviewer]`; 4.13, 4.14 `[human]` (plus any other open reviewer row; count with `grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/image-smoke.sh` | new check `PASS: build-digest in the image: Polish header` (fresh `/srv/ai-digest`, first line regex with Polish month) |
| `AGENTS.md` | `pnpm run build-digest` command (exit 0/1/2, root rules, migration 0004), `run-build-digest.ts`, `digest/`, `db/digests.ts` in the structure |
| `context/changes/markdown-weekly-digest/follow-ups/review-fixes.md` | 7 follow-ups with `Trigger:` lines (S-06, S-08, first real digest, closed and still-open earlier items) |
| `plan.md`, `change.md` | rows 4.1-4.9 ticked with sha; status implemented |

## 3. Verification

| Command | Result |
|---|---|
| `docker build --platform linux/amd64 -t ai-digest:s05-p4 .` (sandbox off) | OK; `src/core/digest/` (`render.ts`, `week.ts`, tests) is inside the image despite the bare `digest` .dockerignore pattern (it only matches at the context root) |
| 4.1 ICU in the image | `Intl.DateTimeFormat('pl',{dateStyle:'long'}).formatRange(2026-11-05, 2026-11-09)` in the image prints `5–9 listopada 2026` |
| 4.2 `scripts/image-smoke.sh ai-digest:s05-p4` | `PASS: build-digest in the image: Polish header` ... `ALL PASSED` |
| 4.3 Break: month alternation changed to English in the smoke | `FAIL: build-digest header is not Polish: '# AI Digest — tydzień 46 (11 listopada 2026)'`; restored (copy back, diff clean) |
| 4.4 shellcheck v0.11.0 on `scripts/*.sh` | clean |
| 4.5 Seam sweep | one definition each of `isoWeek`, `warsawDate`, `NO_CAPTIONS_WINDOW_MS`, `channelLabels`, the `@` strip and the Markdown escape (render.ts); no stale "digest not implemented" comment; the only `user_version 3` is a deliberate old-database fixture; `cli.ts` usage names `build-digest` |
| 4.6 `validate-rule-files.sh` | PASS (13 rule files, 0 missing) |
| 4.7 Scope | diff: `AGENTS.md`, `scripts/image-smoke.sh`, follow-ups file, plan.md, change.md only |
| 4.8 Break: `pnpm run build-digest` renamed in AGENTS.md | `validate-rule-files.sh` stayed PASS (wrong break for that tool, it checks paths); a check of every `pnpm run X` in AGENTS.md against `package.json` scripts went red (`MISSING script: build-digests`) and clean after restoring. Ticked on that basis; no repo script holds that check |
| 4.9 Local gate | lint OK; typecheck OK; build OK; Vitest 38 files / 711 tests = baseline 34 files / 652 tests + p1-p4 (+4 files, +59 tests; p4 adds none) |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Live check (4.11, not ticked) | temporary root `/private/tmp/claude-501/s05-live` with a backup copy of `data/ai-digest.db` plus `sources.yaml`, `channels.json`. Run 1 and run 2 both exit 0: `build-digest: week=2026-W46 file=digest/2026-W46.md added=0 listed=0 watch=0 skim=0 skip=0 no_transcript=0 held=15 skipped=0`; `held: pending=0 no_row=11 blocked=0 error=0 no_captions_young=0 no_summary=4`. File header `# AI Digest — tydzień 46 (11 listopada 2026)` and count line `0 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń`; no section headings, no entries. The author's database holds no stored summaries yet, so the live check proved only the empty week (no real entries to count). `data/ai-digest.db` mtime 2026-11-11 00:01 (before this session), repo has no `digest/` |
| Hooks | no complaints |

## 4. Next command

`/10x-impl-review markdown-weekly-digest`

## 5. Open

- Rows left: 1.5, 2.5, 3.5, 4.10, 4.11, 4.12 `[reviewer]`; 4.13, 4.14 `[human]`. 4.11 needs a live check with real summaries (run `summarise` on a copied database first) to see entries and counts.
- The temporary root `/private/tmp/claude-501/s05-live` could not be removed (the permission system denied `rm -rf`); it holds a database copy only, safe to delete. The Docker tag `ai-digest:s05-p4` can be removed (`docker rmi ai-digest:s05-p4`).
- Follow-up 7: `2026-11-11-observability-fixes` #14 (smoke exits without `FAIL:` on a missing binary) has its trigger fired by this smoke edit and was not addressed (audit findings are batched).
- No `DESIGN-GAP`, no `ARTIFACT GAP`.

## 6. Autonomous decisions

1. **Execution mode, commit message, dirty-path, next-phase prompts** decided in place: implemented in this context, proposed message taken, stopped after the phase.
2. **Smoke check placement**: after the `summarise` checks, `--entrypoint sh` with `|| fail`, writing to the container's own `/srv/ai-digest` (no mount, no network flags needed).
3. **Row 4.8**: the planned break (rename in AGENTS.md) is not caught by `validate-rule-files.sh`; used a `pnpm run` vs `package.json` scripts comparison as the catching check, and reported that here.
4. **Live check result**: ticked nothing in 4.11 (`[reviewer]`); empty-week outcome stated as is.
5. Earlier decisions (p1-p3) stand.
