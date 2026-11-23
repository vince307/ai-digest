# wrapper-alarm-gaps — Plan Brief

> Full plan: `context/changes/wrapper-alarm-gaps/plan.md`
> Research: `context/changes/wrapper-alarm-gaps/research.md`

## What & Why

Close the alarm gaps two observability audits (2026-11-18, 2026-11-23 evening) found in the engine, the host wrapper
`deploy/systemd/ai-digest-run.sh` and the ops view: a rollback that silently narrows the digest recipients, store
faults that never escalate or never reach `ssh ad-ops runs`, an orphaned manual request hidden while its unit is
active, a failing `systemctl` read as „disabled”, and a stalled server backup hidden by a fresh Pi pull.

## Starting Point

The wrapper turns fixed engine lines into reason tokens and mails through `notify-failure`; it greps deny-lists,
returns before its settings grep on a crash, mails Friday reasons only on a non-zero exit, and keeps no memory of a
configured store. Engine lines lack `list_missed`, positions, retry counts and a deep fault cause.

## Desired End State

Every finding but OB-230 has a line, a token and (where it advises) a sentence; a pre-S-09 rollback mails
`recipients-ignored`; store faults print their code on `run:` lines and escalate after 72 h; runbook and `AGENTS.md`
match. Old/new image × old/new wrapper combinations are pinned by fixture rows.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Marker storage | wrapper stamp files in `/opt/ai-digest/` | no `runs.db` reader exists; stamps survive a lost `data/` and a rollback | Research |
| OB-213 detection | `sent` line without `send: recipients=` + marker or `settings.db` present; Friday `WORST ≥ 1` on any reason | an old image's `send` exits 0, so a reason alone would mail nothing | Research |
| OB-238 route | separate `run: … settings_fault=` / `store_fault=` lines | reasons lines are `$`-anchored for the mail parser; no `ad-ops-root` change | Research |
| OB-230 | deferred with a `Trigger:` | no read-write mount allowed; `:ro`/`immutable=1` cannot read a WAL store reliably; no address leaks today | Plan (orchestrator constraint) |
| Tokens | alarms `recipients-ignored`, `settings-store-repeat`, `systemctl-unknown` (check); advisory `settings-lost`, `systemctl-unknown`, `backup-stamp` (daily) | research recommendation; advisory keeps the daily stamp | Research → Plan |
| Copy | four new DESIGN-GAP sentences as `[human]` rows; no accepted copy changed; OB-214 step in the runbook only | run contract | Plan |
| Phases | 5 (research's masking phase dropped with OB-230) | each alarm family end to end in one phase | Plan |

## Scope

**In scope:** OB-213, OB-214, OB-219, OB-220, OB-222, OB-225, OB-226, OB-227, OB-228 (11-18); OB-235, OB-238,
OB-241, OB-243, OB-244, OB-245 (11-23e); runbook §§ 7, 15, 17, 18; `AGENTS.md`.

**Out of scope:** OB-230 (deferred), retry count on `send: recipients=`, Pi script, systemd units, `ad-ops-root` code,
migrations, UI/E2E, changes to accepted mail copy.

## Architecture / Approach

Per alarm family: engine line → `deploy/engine-line-fixtures.ts` (EREs spelled as the script, old/new sample lines) →
wrapper grep inside `step` → reason token → `record_run` and `run-notify-failure.ts` (advisory set and sentences kept
in parity by a test reading the real script). No new `src/core` import edge, so no `Dockerfile` change.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Fault describer and recipient words (tdd) | cause walk, `no_root`, CLI test-mail fallback | changed `NonError` tails in existing tests |
| 2. Friday recipients alarms (tdd) | `list_missed`, `rejected_idx`, `recipients-ignored`, raised exit, `store_fault=` | field order breaking `SENT_REJECTED_ERE` |
| 3. Daily settings-store alarms (tdd) | allow-list, `settings-lost`, `settings-store-repeat`, `settings_retry`, `settings_fault=` | stamp lifecycle on a night without a header |
| 4. Ops units and backups (tdd) | active orphan 1800 s, `systemctl-unknown`, daily `backup_ok` | stub `systemctl` fidelity |
| 5. Runbook, guides, seam sweep (impl) | docs match code, follow-ups | drift between docs and tokens |

**Prerequisites:** branch `feat/wrapper-alarm-gaps` at `d51349a`; Docker for shellcheck and `install-ops.test.sh`.
**Estimated effort:** ~4–5 agent sessions (one per phase) plus impl-review with an image build.

## Open Risks & Assumptions

- `settings.db` presence over-approximates a stored list: one explained mail after a rollback.
- The check is weekly, so `settings-store-repeat` can lag up to a week behind the daily advisory mails.
- New tokens appear only after the post-ship reinstall of `deploy/` (never Friday 05:00–09:15 Warsaw).

## Success Criteria (Summary)

- A rollback to a pre-S-09 image, a store fault, an orphaned manual request, a mute `systemctl` and a stalled backup
  each produce a named reason that mails the owner.
- `ssh ad-ops runs` shows the store fault code; no line carries an address or a message.
- Owner accepts the four new Polish sentences.
