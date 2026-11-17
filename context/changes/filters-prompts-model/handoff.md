# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-tdd phase 2` step: Phase 2 is committed (`e134355`), test-first. The engine's `summarise` now reads
`settings.db` once per process; nothing in the engine creates the file. The next agent must not get wrong: Phase 3's preview
reads the store through the same `{ AI_DIGEST_ROOT: root }` env rule, and `SUMMARY_MODEL` stays in `summarise/agent.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | `51604b8` Phase 1, `e134355` Phase 2 (code + tests) on top of the docs commits; this handoff and the Progress ticks follow |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` Phase 2 | 2.1-2.4 ticked; 2.5 `[reviewer]`, 2.6 `[reviewer] (CI at ship)`, 2.7 `[human]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/settings/effective.ts` (+ test) | `effectiveSummariseConfig(env)`: prompts (`data`/`image` source), model (on the list, else `SUMMARY_MODEL`), store word `ok|absent|too_new|unreadable`; never throws, never creates the file |
| `src/core/summarise/agent.ts` (+ test) | `createAgentSummariser({ query, prompt, model? })` (default `SUMMARY_MODEL`; option and init fallback use it); `cliJsonSchema` exported |
| `src/core/chat/agent.ts` | `CHAT_MODEL` own literal `"claude-sonnet-5-5"` |
| `src/core/run-summarise.ts` (+ test) | `defaultRunSummariseDeps` calls the effective config once with `{ AI_DIGEST_ROOT: root }`; new dep `settings`; header ends ` model=<id> prompt=<data\|image>/<sha8> post_prompt=<data\|image>/<sha8> settings=<word>` |
| `src/core/run-backup.ts` (+ test) | snapshots `data/settings.db` when it exists; meta `settings_user_version=`, `settings_versions=` or `settings_db=absent` |
| `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh` (+ tests) | `SNAP_FILE_RE`/`SUMS_LINE_RE` accept `data/settings.db` |
| `next.config.ts`, `scripts/image-smoke.sh` | tracing adds the settings track and both summarise prompts; two new smoke lines |

## 3. Verification

| Command | Result |
|---|---|
| First RED | `effective.test.ts` against a wrong-valued stub: `AssertionError: expected 'unreadable' to be 'absent'` (8 failed); header cases: `expected 'summarise: 1 videos waiting no_transc…' to be …` (13 failed); backup: `expected 'name=…' to match /^settings_db=absent$/m`; pull harness `expected 1 to be +0`, wrapper `expected 3 to be +0` |
| GREEN | each new case green after its implementation |
| Deliberate breaks | pointer ignored: 3 red (data prompt, post prompt, restore). `runBackup` always snapshots: red (the planned absent case plus every fixture that counts files; broad, not only the planned case). `settings` dropped from `SNAP_FILE_RE`: red `publishes a snapshot that also carries data/settings.db`; meta-check: all 233 other wrapper cases (settings-less snapshots) stay green, so the regex is what is proven. Fallback `try` removed in `readSettingsState`: 3 red (`too_new`, unreadable, the run-summarise unreadable-store case). Each restored |
| lint / format / typecheck | green |
| unit (sandbox off) | 123 files / 2623 tests passed; baseline 117 / 2560: delta +6 files / +63 tests |
| build / smoke 3100 | green / `portal-local: ok` |
| shellcheck (ops/scripts list) | clean |
| install-ops container test | `ALL PASSED` |
| `docker build --platform linux/amd64` + `image-smoke.sh ai-digest:local` | built; `PASS: portal image carries the settings track`, `PASS: backup in the image: settings.db snapshotted when present`, `ALL PASSED` |
| e2e | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd filters-prompts-model phase 3`

## 5. Open

- Rows left in Phase 2: 2.5 `[reviewer]`, 2.6 `[reviewer] (CI at ship)`, 2.7 `[human]` (reinstall `deploy/` and copy the pull script before the first save in `/settings`).
- Phase 3 must use `cliJsonSchema` from `summarise/agent.ts` for the preview adapter; the `agent.ts` follow-ups of plan Phase 2 § 2 were deferred (no error path touched), Phase 5 re-arms them in `follow-ups/review-fixes.md`.
- `[human]` 3.6, 6.5, 6.6; `[visual]` 6.4; other risks as in plan `## Known risks`.

## 6. Autonomous decisions

1. Driver kept `tdd`: every behaviour (effective config, header, model parameter, backup, regexes, packaging) had a test written and seen red first; the adapter model parameter and `CHAT_MODEL` literal are inline scaffolding with a test for the parameter.
2. `RunSummariseDeps` gains a required `settings` field (header words) instead of re-reading the store in `runSummarise`; existing header expectations got the suffix constant `HDR` in `run-summarise.test.ts` (the plan says the header suffix is the only change).
3. `effective.ts` reads the image prompt through `imagePrompt` (same bytes and hash as `loadPrompt`), so the module stays free of `summarise/input.ts`.
4. A stored model off the list or a store with `modelSource` image yields `modelSource: "image"` but the prompts still follow the pointer.
5. Vitest and the CLI tests need the sandbox disabled (tsx IPC socket); no lessons file exists, none applied.
