# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-plan` step of run `2026-11-16-chat-share-fixes`. `plan.md` (6 phases, `## Progress` unchecked) and
`plan-brief.md` are on disk; nothing is implemented. The next agent must not let any new readiness fact reach `ready=` or
`problems=` (`scripts/prod-verify.sh` would roll back the deploy that introduces it) and must never log free text
(`ChatOutcome.reason`, SDK exit `message`, nodemailer `message`/`response`, `operations.ts` `detail`).

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 3 on the branch after this step: change identity, research, `docs(chat-share-obs-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`, `changed: true`) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/chat-share-obs-fixes/plan.md` | the plan: 6 phases with Driver / Driver why / Full e2e lines, baseline + delta criteria, deliberate breaks with meta-checks, `[reviewer]`/`[reviewer] (CI at ship)`/`[visual]`/`[human]` rows, `## Autonomous decisions`, `## Progress` |
| `context/changes/chat-share-obs-fixes/plan-brief.md` | two-page brief |
| `context/changes/chat-share-obs-fixes/change.md` | frontmatter only: `status: preparing → planned` |
| `context/changes/chat-share-obs-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/chat-share-obs-fixes` |
| `scripts/ci-local.sh --log 8603f6f… image` / `ops-check` | no log: 8603f6f's `summary` says `reused d4f238b… same tree`, d4f238b's says `reused 89acce5… only context/ changed` |
| `scripts/ci-local.sh --log 89acce5910234665f79c324abf714a3b5d8d6149 image` | lines seen: `PASS: portal starts the bundled Claude CLI under the server flags`, `PASS: portal healthy under the server flags`, `PASS: backup in the image: share.db snapshotted when present`, `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `ALL PASSED` — cited by rows 1.5, 2.5, 3.5, 4.6 |
| `scripts/ci-local.sh --log 89acce5910234665f79c324abf714a3b5d8d6149 ops-check` | lines seen: `PASS: systemd units installed and verified`, `ALL PASSED` — cited by row 4.7 |
| `grep -n` of `scripts/image-smoke.sh` readiness regex | anchored body ending `… runs_db=ok version=1/1 chat=disabled sources_channels=disabled$` (Phase 4 rewrites it) |
| Criteria ↔ Progress mapping (python count per phase) | 1:3+3, 2:3+2, 3:3+2, 4:4+5, 5:3+5, 6:3+1 — one-to-one; every phase body has the three Driver lines |
| `metadata-guard.mjs inspect` / `mark-planned` | roadmap has no row with this Change ID (non-roadmap slice); `mark-planned` `changed: true` |
| lint / typecheck / unit / build / smoke / e2e | **not run** — docs-only step; baseline on main `8603f6f` (unit 110 files / 2320 tests, e2e 47) inherited from the contract, unverified here |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-plan-review chat-share-obs-fixes`

## 5. Open

- **Phases:** 1 CRITICAL pair (tdd, e2e no); 2 cause words + store errors + one-shot lines (tdd, e2e yes — edits both
  API routes); 3 share transitions + share actions + sources journal (tdd, e2e no); 4 readiness + Friday check +
  `deploy/` (impl, e2e yes, own docker build + `image-smoke.sh` + installer test); 5 client states + E2E fakes + seam
  sweep (impl, e2e yes, visual); 6 E2E specs (e2e).
- **Human checklist (after the merge, in this order):** 1.6 owner confirms PRD v2 amend via `/10x-prd`
  (`allowed_warning` never pauses); 4.8 reinstall `deploy/` after `prod-verify <merge sha>` exits 0 and before the token;
  4.9 token into `portal.env` (runbook § 16), restart, `portal_ready=yes`; 5.7 owner accepts G2/G3/G5/G7 wording; 5.8
  first live chat turn, partial send never checked live.
- **Visual:** row 5.6 names every new state, light/dark, 1280/400; G3 `api_key`/`no_binary`, G6, G7 and busy are not
  reachable through the product and are recorded as copy-proven by Vitest, never faked.
- **DESIGN-GAPs** G2, G3, G5, G7 use research § E wording verbatim; G1, G4, G6 reuse existing copy.
- **Follow-ups to write in Phase 5** (`follow-ups/review-fixes.md`): auth escalation (Trigger: first `reason=auth`),
  cgroup OOM read (Trigger: first `exited_137`/`signal_SIGKILL`), rejected-list persistence, deferred MEDIUM/LOW.
- **No migration:** any phase finding one necessary stops with `BLOCKED`.

## 6. Autonomous decisions

- **Pause only on `rejected`** (owner 2026-11-16, S-04 row 5.7) against PRD v2's „bliski wyczerpania”; `[human]` row 1.6
  for the PRD. Would change: the owner asking for a utilization threshold.
- **Partial send = `sent` + `reason='partial'`, accepted recipients, no migration.** Would change: the owner wanting the
  rejected list after a refresh.
- **Readiness facts informational; `chat-config` alarm on `api_key` or `bin=missing` unconditionally.** Would change: the
  maintainer wanting rollback on a missing binary.
- **No auth escalation, no `Options.stderr`.** Would change: the owner wanting a mail on revocation; a production
  `query_failed` with no better word.
- **Phases reshaped** (research 3+4 merged; readiness before client) so the last impl phase carries the seam sweep and
  the E2E phase follows it. Would change: Phase 3 too large for one agent.
- **CI rows cite 89acce5** because 8603f6f and d4f238b reused it (same tree for code). Would change: a fresh CI run on
  8603f6f with its own logs.
- **Token row names no script**: none exists in the repo; the row points at runbook § 16. Would change: the owner naming
  the script.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run.
