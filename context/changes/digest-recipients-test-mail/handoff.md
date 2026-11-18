# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-research` step of run `2026-11-18-silent-fallbacks-s09`. `research.md` answers (a)–(d), proves
rollback without a migration and proposes five coarse phases; `change.md` is `preparing`. The next agent must not get
wrong: the test mail goes through the **portal's** transport (`portal.env`) and the UI copy says so; `send` reads the
list through one never-throwing effective read, sends **one mail with all recipients in `To`**, and a store-fault
fallback still sends to `MAIL_TO` but exits 1 (Friday alarm, reason `recipients-store`); `MAIL_TO` stays required and
stays the alert address; no address in any log line.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `eb72da0` |
| Commits | 2 on the branch: `docs(digest-recipients-test-mail): change identity (autonomous run)`, `docs(digest-recipients-test-mail): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/research.md` | findings (a)–(d), send path, store/rollback proof, caps and words, design binding, phase cut |
| `context/changes/digest-recipients-test-mail/change.md` | frontmatter only: `status: preparing`, `updated` |
| `context/changes/digest-recipients-test-mail/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-recipients-test-mail` |
| grep `FROM settings` over `src`, `deploy`, `scripts` (non-test) | 3 readers (`readSettingsState`, `pruneVersions`, `readPoolRows`), none enumerates keys → new keys ignored by the previous image |
| nodemailer 10.5.0 `smtp-connection` source | all RCPT rejected → `EENVELOPE` (in `CERTAIN_CODES`); partial → resolves with `rejected` |
| `metadata-guard.mjs mark-researched` | `changed: true`, status `new` → `preparing` |
| gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan digest-recipients-test-mail`

## 5. Open

- Proposed phases (research § Summary): 1 store + `effectiveRecipients` + `send` on the list, redaction, words, exit,
  follow-up 11 (`tdd`, no UI); 2 `sendTestMail` operation + cap key `test_mail_day` + test-mail compose (G3) + CLI
  `test-mail`, `settings set-recipients|default-recipients`, `show` count (`tdd`, no UI); 3 `/settings` card „Adresy
  digestu” + Server Actions + `settings-props` (follow-up 13) (`impl`, **rendered UI + Server Actions**, full e2e
  yes); 4 E2E through the SMTP sink incl. `SINK_REJECT_ADDRESS` partial and refusal keeping the typed text (`e2e`,
  **UI**); 5 wrapper Friday grep `recipients-store` + `ad-ops-root` `test_mail=` and the follow-up-13 word + runbook
  §§ 7, 15, 16 + `AGENTS.md` (`impl`, ops-check).
- DESIGN-GAPs to number in the plan: G1 card copy and server-default state; G2 test button states and transport note;
  G3 test mail subject/body (research § 9 has proposals and the exact kit copy).
- Candidate `[human]` rows: test-mail cap 5/day; `To` vs `Bcc`; G1–G3 copy; share composer prefill (out of scope);
  reinstall `deploy/` after ship (runbook § 15) for `test_mail=`, the new log word and `recipients-store`.
- Follow-up 14 (filters-prompts-model, filters form reset) not triggered; the new form must not repeat it.
- Roadmap still cites `prd-v2.md` (FR-013/014 identical in `prd-v3.md`); not edited.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Research scope / question | derived from `change.md` and the step prompt (a)–(d), no questions asked | asking the owner | unattended run (contract rule 1) | none |
| 2 | Test-mail transport | portal transport only, copy says so; one operation with a CLI entry | manual-run kind `test-mail`; both | daily `check-mail` already proves the Friday SMTP copy; spool kind needs grammar change + reinstall + async UX | owner wants the Friday credentials proven from the portal, or the copies diverge |
| 3 | One mail vs per address; To vs Bcc | one mail, `To` | per-address mails; `Bcc` | keeps the per-week marker; matches `sendShare` | owner wants recipients hidden from each other (Bcc) |
| 4 | Store-fault fallback loudness | send to `MAIL_TO`, line word `store=`, exit 1, wrapper reason `recipients-store` | silent fallback; refusing to send | same class as `settings-store`; a digest still goes out | owner accepts a silent fallback |
| 5 | Partial rejection | mark sent, ` rejected=<n>`, exit 1 | treat as failure / resend | the mail left; a resend would duplicate | owner prefers no alarm for a partial |
| 6 | Storage format | comma-joined normalised list, re-validated by `parseRecipients` on read | JSON array | one parser for write and read | need for per-address metadata (then a table, `0002`) |
| 7 | Test-mail cap | 5 per Warsaw day, key `test_mail_day`, counted before send | share's 10; no cap | bounds a portal-triggered mail; no migration | owner sets another value |
| 8 | Backup meta | none | `settings_recipients=<n>` | the key rides inside `settings.db`; no wrapper/Pi regex change | owner wants it visible in `meta` |
| 9 | Follow-ups 11 and 13 | fold in (phases 1 and 3) | re-defer | triggers met, same files, small | plan finds them larger than estimated |
| 10 | Skill's clarification step | skipped | AskUserQuestion | contract rule 1 | none |
