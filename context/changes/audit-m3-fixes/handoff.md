# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-research` step of run `2026-11-29-audit-fixes`. `research.md` settles a fix direction per finding,
every new journal word/reason with its parsers and rollback behaviour, and a six-phase shape. The next agent must not
drop the S-07 F4 rule (`newsletter_signup=rejected` = a **recipient** refusal, never a fault; a `MAIL FROM`/`DATA`/
auth/connection refusal becomes `failed`, told apart by nodemailer `err.command`) nor add an alarm for the previous
image after a rollback (H-145).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes`, cut from `main` at `a6743ad` |
| Commits | 2 on top of `a6743ad`: change identity, `docs(audit-m3-fixes): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/research.md` | research: §1 newsletter door (OB-345/388/382/383), §2 fault list + scan test + `door_failed=` (OB-346/387/361/290), §3 readiness + guests (OB-347, F7, OB-352, OB-359, OB-360), §4 plan (OB-353/355/354/357), §5 chat end (OB-369/375), §6 editions (OB-376/377, #9), §7 word/parser/rollback table, open questions, proposed phases |
| `context/changes/audit-m3-fixes/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/audit-m3-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/audit-m3-fixes` |
| 4 parallel read-only workers (newsletter, alarm parsers, readiness+guests, chat/plan/editions) | all completed; reports merged into `research.md` |
| Parent spot checks: `read-only.ts` `versionFailure`/`openReadOnly`; nodemailer `smtp-connection` `_actionMAIL` (`'MAIL FROM'`) and `_envelopeError` (`'RCPT TO'`); `run-send.ts` `existsSync(editionsDbPath…)`; `run-build-digest.ts` `edPath`/`relPath`; `login.ts` `requestLinkForAddress` failure lines; wrapper `portal_errors_line` | all confirm the worker claims |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true` |
| Gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan audit-m3-fixes`

## 5. Open

- `[human-review]` (for the plan): threshold 1 for a failed unsubscribe through a new last field `door_failed=` of the
  daily `run: mode=daily portal_errors=` line (`deploy/systemd/ai-digest-run.sh` `portal_errors_line`); a single store
  fault otherwise yields 2 counted lines, under `PORTAL_FAULTS_MAX` 3.
- DESIGN-GAP (plan must write): Polish `FRIDAY_SENTENCE` entries in `src/core/run-notify-failure.ts` for
  `build-failed`, `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned`, each `// DESIGN-GAP` + a
  `[human]` row. No sentence needed for the new check reasons (`guests-lost`, `newsletter-lost`, `*-db`): the check mail
  lists reasons (`CHECK_REASONS_LINE_RE`).
- Recommendation recorded, not decided: `plan_unparsed` informational only (no advisory reason) — `src/core/usage/plan.ts`
  `planReadingsOf`.
- Unproven at runtime: whether the CLI ends a `max_output_tokens` chat turn as success + `stop_reason` or as
  `is_error` — `src/core/chat/agent.ts` `createChatAgent`; the fix covers both.
- Follow-up two-weekly-editions #10 (`previousBuiltAt`) fires if OB-376 edits `run-build-digest.ts` `runBuildDigest`;
  plan decides.
- PR #142 (owner decisions, `lessons.md`) still unmerged; its lesson binds implement/impl-review.

## 6. Autonomous decisions

- **OB-383 without a threshold**: classify by nodemailer `err.command` (RCPT TO 55x → `rejected`; MAIL FROM/DATA/
  auth/conn → `failed` + `stage=` + `| Name CODE`). Rejected: a daily `rejected` count with a threshold (bots could
  raise it). Would change: a relay that refuses the sender at RCPT stage (then a per-day „every sign-up rejected”
  rule). Resolves change.md decision 3 `[human-review]` in favour of keeping F4.
- **OB-382 visitor page stays `done`/`invalid` for an absent store**; only the journal gets `reason=no_store`, and a
  null root becomes a counted `failed reason=no_root`. Why: no subscriber exists at a root without a store, the E2E
  spec runs storeless, page copy H-208/H-209 accepted. Would change: subscriber mailing shipping while a store can be
  lost (then `error`).
- **Lost-store alarm in check mode** (stamps `guests-configured`/`newsletter-configured`), not daily: the daily run
  reads no readiness. Would change: an engine step that prints the guests store word daily.
- **`login_link result=failed` stays a state**; `login_link send failed` is counted instead (each failure already has
  one counted line). Would change: a failure path without a preceding line.
- **`test_mail=uncertain` stays a state** (`share_send=uncertain` precedent). Would change: owner wanting lost replies
  alarmed.
- **OB-352 narrowed** to a store-word parameter of `withReadPass` for the four new stores. Would change: plan finding
  it a wider edit.
- **`editions-store` reason folded into `send-error`**: send prints no `editions store` line. Would change: a send
  line naming the store.
- **Six phases** (newsletter; fault list; store words; plan; chat; editions), all `tdd`; UI/routes in 1, 3, 4, 5.
  Would change: plan merging 2 into 1 if the ERE edit is too small alone.
