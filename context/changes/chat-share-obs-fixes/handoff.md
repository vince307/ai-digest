# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-research` step of run `2026-11-16-chat-share-fixes`. `research.md` answers every in-scope finding
with file + symbol anchors and proposes 6 phases; nothing is implemented. The next agent must keep every new readiness
fact **out of `ready=` and `problems=`** (`scripts/prod-verify.sh` treats any unknown problem token as an image fault and
would roll back the deploy that introduces it), and must never log free text (`ChatOutcome.reason`, SDK exit `message`
with its stderr tail, nodemailer `message`/`response`, `operations.ts` `detail`).

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 2 on the branch after this step: `docs(chat-share-obs-fixes): change identity (autonomous run)`, `docs(chat-share-obs-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/chat-share-obs-fixes/research.md` | research: findings A–F (chat core, readiness, `deploy/`, share core, client + DESIGN-GAP wording, sources), code references, history, 6-phase shape, 5 open questions with recommendations |
| `context/changes/chat-share-obs-fixes/change.md` | frontmatter only: `status: new → preparing`, `updated` (metadata guard) |
| `context/changes/chat-share-obs-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/chat-share-obs-fixes` |
| nodemailer partial RCPT probe (worker, throwaway script under `$TMPDIR` against the repo's `smtp-server`) | partial reject resolves with `accepted`/`rejected`/`rejectedErrors` (`EENVELOPE`, 550); all rejected throws `EENVELOPE` |
| `grep getProcessExitError node_modules/@anthropic-ai/claude-agent-sdk/sdk.mjs` | confirms `errorClass` `process_exited_nonzero`/`process_killed_by_signal`, `exitCode`, `signal`; message carries a stderr tail |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true`, status `preparing` |
| lint / typecheck / unit / build / smoke / e2e | **not run** — docs-only step, no code changed; baseline on main `8603f6f` (unit 110 files / 2320 tests, e2e 47) inherited from the contract, unverified here |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-plan chat-share-obs-fixes`

## 5. Open

- **Phases (research § Proposed phase shape):** 1 pre-token gate core (tdd), 2 cause words + store errors (tdd),
  3 share state transitions + actions (tdd), 4 sources journal (tdd), 5 client states + E2E (impl → e2e, rendered UI,
  `Full e2e in phase gate: yes`, visual gate), 6 readiness + Friday check + `deploy/` (impl, route
  `/api/health/ready`, `Full e2e in phase gate: yes`).
- **[human] row for the plan:** the maintainer re-runs `install-ops.sh` after `prod-verify <merge sha>` exits 0 and
  **before** putting `CLAUDE_CODE_OAUTH_TOKEN` into `portal.env` (`deploy/README.md` § 15).
- **Body-pinning tests** the phase-6 change must update: `src/core/portal/readiness.test.ts` (`.at(-2)` positions),
  `scripts/image-smoke.sh` anchored regex, `tests/e2e/portal-readiness.anon.spec.ts`; keep `chat=`/`sources_channels=`
  the last two lines.
- **DESIGN-GAPs** G2, G3, G5, G7 get new Polish sentences (research § E table), each with a `DESIGN-GAP` comment in
  code; G1, G4, G6 reuse existing copy.
- **Open questions** (research § Open Questions): auth escalation deferred (Trigger: first `reason=auth` in
  `ssh ad-ops runs`); `chat-config` alarm on `bin=missing` or `reason=api_key`; partial-send rejected list not persisted;
  PRD v2 wording contradicts the owner decision; SDK exit-error fields must be pinned by a test.
- **New observation:** `src/core/db/read-only.ts` `withReadPass` rethrows unclassifiable errors, so
  `src/core/status/sources.ts` `readSourceStates` can throw despite its „Never throws” doc (phase 4).
- No migration; the follow-up „runBackup fails the whole snapshot on a newer optional database” does not fire.
  `deploy/ops/ad-ops-root` needs no change, so OB-119 and portal-audit-fixes F4 stay out.

## 6. Autonomous decisions

- **OB-111: pause only on `status === "rejected"`; `allowed_warning` logged as a word, turn continues.** Rejected:
  pausing on a high `utilization` threshold. Why: owner decision 2026-11-16 (S-04 row 5.7) overrides PRD v2 § Business
  Logic Changes („bliski wyczerpania”); budget, windows and the run-active marker still protect the nightly summarise.
  Would change: the owner asking for a utilization threshold.
- **OB-135: `status='sent'` + `reason='partial'`, `recipients` = accepted addresses, rejected list in the action result
  only; no migration.** Rejected: a `rejected` column (audit's suggestion). Why: no schema change, no backup follow-up,
  the previous image reads the row as sent. Would change: the owner wanting the rejected list after a refresh.
- **OB-114/OB-143: new facts informational (`chat=… reason= bin=`, `chat_db=`, `share_db=`), alarms only in the Friday
  check; `prod-verify.sh` and `ad-ops-root` unchanged.** Rejected: `no_binary` as a rollback problem (audit's
  suggestion). Why: a non-allowlisted token in `problems=` rolls back the deploy itself; `image-smoke.sh` asserting
  `bin=found` catches a broken image before deploy. Would change: the maintainer wanting post-deploy rollback on a missing
  binary (then `prod-verify.sh` allowlist work, in the same change as the token).
- **OB-116: no persisted auth state, no readiness word.** Why: readiness cannot test a token without a model call;
  keeps the no-migration verdict. Would change: the owner wanting a mail on token revocation.
- **6 phases rather than 5.** Why: sources (phase 4) is independent of share transitions (phase 3) and keeps each phase
  one testable vertical. Would change: the plan merging 3 and 4 if both stay small.
- **Research delegated to three read-only workers**, decisive facts (SDK exit error, sources/readiness seams, PRD text)
  re-read by the parent. Would change: nothing for the plan.
