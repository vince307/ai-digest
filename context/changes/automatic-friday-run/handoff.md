# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-new` step of autonomous run `2026-11-11-s07`: the change identity exists, nothing is researched or
planned yet. The next agent must not treat the server as installable by the run: systemd units need root, so delivery
ends at units/scripts in `deploy/` plus exact `deploy/README.md` commands and `[human]` rows.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | 1 on the branch (`docs(automatic-friday-run): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/automatic-friday-run/change.md` | identity; orchestrator-supplied server facts; owner decisions; roadmap claim table (10 claims); migration note; triggered follow-ups with scope take; open `[human]` rows; autonomous decisions D1–D7 |
| `context/changes/automatic-friday-run/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/automatic-friday-run` |
| grep `systemd\|\.timer\|OnCalendar\|crontab` in `deploy/ scripts/ src/ Dockerfile` | only comments in `deploy/ops/install-ops.sh` → no scheduler exists |
| grep `not tried` in `src/core/run-send.ts` | none → env-failures #10 not done |
| grep stuck/age bound in `src/core` | none → env-failures #9 not done |
| `ls src/core/db/migrations` | 0001–0006; next would be 0007 |

No gate commands run: docs-only step (no code changed). Baseline on main inherited from the contract, unverified here.

## 4. Next command

`/10x-research automatic-friday-run`

## 5. Open

Research questions (see `change.md` § Follow-ups for sources):
- Container shape for scheduled runs: reuse `deploy/ops/ad-ops-root` `cmd_probe_transcripts` hardening (`--read-only`,
  `--tmpfs /tmp`, `--cap-drop ALL`) and `read_proxy_file`; writable `CLAUDE_CONFIG_DIR`, telemetry opt-out for
  `summarise` (video-verdict-summary #1); how the unit reads `APP_TAG` from `/opt/ai-digest/deploy.env` at run time.
- Failure-mail mechanism: an engine command reusing `src/core/mail/smtp.ts` vs a shell wrapper; mapping of every exit
  code of `fetch`/`transcripts`/`summarise`/`build-digest`/`send` (incl. `send: week=<label> uncertain:`, `not built`,
  `marker=kept`) to "mail / no mail"; behaviour when SMTP itself fails.
- Independent sent check: reads `digests.sent_at` for the current ISO week (Europe/Warsaw); separate timer Friday ≥ 09:00.
- env-failures #9 age bound: derive from existing columns or add migration 0007 (proof test on a populated table).
- env-failures #10: `send` line naming the current week as not tried, in `runSend` (`src/core/run-send.ts`).
- video-transcripts #9 (NULL `audio_language` rows on the server path) and #11 (scheme-less proxy vs `read_proxy_file`).
- Carried risks: the check cannot alarm when the VPS or SMTP is down (owner-accepted, needs `[human]` row); the
  check's own liveness is unmonitored.
- `[human]` rows the plan must carry: install units (exact README commands); accept same-VPS check vs FR-012;
  first real daily run observation (covers video-verdict-summary 5.9 `apiKeySource`, observability-fixes 6.13 egress,
  failed-item-retries #2 exhausted count); first real Friday send + check.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` D1–D7. In short: research next (not plan); independent check on the same
VPS per owner (reversal: owner asks for off-server check, or a Friday with neither digest nor alarm); activation is
human (reversal: an `ad-ops` install command allowed); 30-day metadata refresh deferred with trigger "before
2026-12-10" (reversal: research shows it fits one small phase without migration); separate engine uid and probe
hardening deferred; exact timer times left to the plan within the 09:00 Friday bound.
