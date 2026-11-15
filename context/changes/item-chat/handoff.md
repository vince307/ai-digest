# Handoff — `item-chat` (slice S-04)

Written by the `/10x-plan item-chat` step of run `2026-11-15-obsfix4-s04-s06-s05`. `plan.md` has six phases (3 tdd,
2 impl, 1 e2e) with `## Progress` (40 rows) and `## Autonomous decisions`; no product code yet. The next agent must not
miss that the code ships with chat **disabled** in production (no token in `portal.env`) and that `chat.db` is
snapshotted only when it exists, because the installed root/home backup scripts reject any extra file until the
maintainer reinstalls.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat`, cut from `main` at `b18539c` |
| Commits | 3 on the branch: identity, research, `docs(item-chat): plan` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 40 (`grep -c '^- \[ \]' plan.md`) |
| Roadmap | S-04 `proposed` → `planning` (table and body), `updated: 2026-11-15` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat/plan.md` | full plan: 6 phases with Driver lines, criteria (baseline + delta, deliberate breaks, compatibility tests), Autonomous decisions, Progress |
| `context/changes/item-chat/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/item-chat/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-04 status `planning` |
| `context/changes/item-chat/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat` |
| `scripts/ci-local.sh --log b18539c… ` (sandbox disabled) | `reused 370a337… same tree` → `reused 348f19a… only context/ changed`; job logs read from `348f19aaf598b41564b222e343539fb583548d08` |
| `--log 348f19a… image` | lines seen: `PASS: portal healthy under the server flags`, `PASS: summarise starts read-only with a tmpfs Claude home`, `ALL PASSED` (cited by rows 3.7) |
| `--log 348f19a… ops-check` | lines seen: `PASS: systemd units installed and verified`, `PASS: second run: no changes`, `ALL PASSED` (cited by row 1.7) |
| Repo checks for the plan | `PORTAL_FLAGS`/`portal_flags` (no `/home/node` tmpfs, 512m), `SNAP_FILE_RE`/`SUMS_LINE_RE` in wrapper and pull script, `checkReadiness` line order, `portal-local.sh` unset list (no Claude token), `next.config.ts` trace list, `proxy.ts` `/api/*` 401 — all as the plan states |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| Progress ↔ criteria | each phase's bullets map 1:1 to its Progress rows (checked by hand) |
| Local gate | not run: docs-only step; baseline on main inherited, unverified (`b18539c`: unit 81 files / 1811 tests, e2e 26) |

No deliberate break: nothing testable changed.

## 4. Next command

`/10x-plan-review item-chat`

## 5. Open

Manual-only Progress rows (human checklist after the merge, in this order):
- [ ] 1.8 [human] Reinstall `deploy/` (runbook § 15) and copy `deploy/home/ai-digest-pull.sh` to the home device before the token; next backup/pull ok.
- [ ] 3.8 [human] Owner decision: allow `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env`.
- [ ] 3.9 [human] Add the token, restart the portal; `portal_ready=yes`.
- [ ] 3.10 [human] Measure portal memory during a live turn; set the smallest passing `--memory` in `PORTAL_FLAGS` and `portal_flags`.
- [ ] 5.6 [human] First live turn streams and stops; no `portal: request_error` in `ssh ad-ops runs`.

Reviewer rows: 9 (two `(CI at ship)`: 1.7 ops-check, 3.7 image). Visual rows: 2 (4.5, 5.5).

Carried risks (plan § Open Risks): CLI memory unmeasured (1g guess, `PORTAL_FLAGS`); `resetsAt` unit
(`src/core/chat/agent.ts` `createChatAgent`, fallback +5 h); `request.signal` on disconnect unproven (Stop also calls
`stopTurnAction`); `QUIET_WINDOWS` in `src/core/chat/guards.ts` mirror today's timers; whether the CLI needs `exec` on
`/tmp` is decided by the Phase 3 image-smoke check.

DESIGN-GAPs to add in Phase 4/5 (`change.md` rows + code comments): pane visuals in the board theme, disabled/
run-active/window/limit/budget copy, „Poprzednie wersje (n)” disclosure. Follow-ups to write in Phase 5
(`follow-ups/review-fixes.md`): Markdown rendering + code copy (`Trigger: S-05`), usage API (`Trigger: SDK upgrade`).

## 6. Autonomous decisions

- **Six phases: 3 tdd, 2 impl, 1 e2e**; UI split in two (five new components > ~3), research's guards phase merged
  into the core turn. Rejected: seven phases. Would change: Phase 2 too big (move the wrapper marker to Phase 3).
- **Snapshot `chat.db` only when it exists; created by the first turn.** Rejected: always snapshotting (old
  `publish_backup`/pull scripts would fail every backup between deploy and reinstall). Would change: the reinstall
  becoming part of the deploy.
- **Stop at any `rate_limit_event` status other than `allowed`, `rate_limit` or 429; pause until `resetsAt` or +5 h;
  `CHAT_DAILY_TURNS` 30; quiet windows; never retried.** Rejected: the experimental usage API; stopping only at
  `rejected`. Would change: a stable usage API or owner tuning.
- **E2E-only scripted `query`** gated by `AI_DIGEST_CHAT_FAKE=1` + `AI_DIGEST_E2E_DIR` + engine root inside it,
  feeding the real adapter. Rejected: a fake `claude` binary; no streaming E2E. Would change: any production path
  setting both names.
- **Stop = fetch abort + `stopTurnAction`.** Would change: Phase 6 proving `request.signal` alone suffices.
- **`--memory 1g`, `/home/node` tmpfs, `CLAUDE_CONFIG_DIR`, `/tmp` no exec unless proven.** Would change: the
  `[human]` measurement or a spawn error in the smoke.
- **Plain-text answers; regenerate versions under a disclosure; no thread delete; `CHAT_MODEL` = `SUMMARY_MODEL`.**
  Would change: owner design/copy or model choice.
- **No decision against the PRD's literal text**; the token in `portal.env` stays an owner `[human]` row (3.8).
- **F-02 follow-up #1 (backup timer alarm) not taken.** Would change: owner asking for it in this slice.
- No `AskUserQuestion`; the skill's complexity/structure confirmations were taken as recommended (HIGH, approve
  phases). `lessons.md` absent, nothing applied.
