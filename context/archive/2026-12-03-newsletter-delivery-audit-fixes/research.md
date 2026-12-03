---
date: 2026-12-03T21:22:40+01:00
researcher: Claude (autonomous run 2026-12-03-newsletter-audit-fixes, research step)
git_commit: 0dd334e6bfe48dffad94a7c787c92fe092a8ec28
branch: feat/newsletter-delivery-audit-fixes
repository: ai-digest
topic: "Audit fixes for the S-08 list run and one-click unsubscribe (OB-419..OB-423, OB-425), list mail without the owner-facing sections (H-328), action-skew flaky (#155)"
tags: [research, newsletter, deploy-wrapper, notify-failure, door, deliver, list-mail, e2e]
status: complete
last_updated: 2026-12-03
last_updated_by: Claude (research step)
---

# Research: newsletter-delivery-audit-fixes

**Date**: 2026-12-03T21:22:40+01:00 · **Git Commit**: `0dd334e` (code tree = `dba2468`, prod) · **Branch**: `feat/newsletter-delivery-audit-fixes`

## Research Question

From `change.md` and the step prompt: (a) can `systemctl start --no-block` return 0 for a list unit that never runs, i.e.
is a Friday reason enough for OB-419 or is a check question needed; (b) the exact `mode_friday` reorder, the
`FRIDAY_SENTENCE` key test and the record grammar; (c) where to strip „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”
for the list only while the owner mail stays byte-identical; (d) a deterministic wait for #155 (in or out); (e) the
`held` split and the old-image/old-wrapper compatibility of the counts line; (f) what the reinstall's Friday window
means for Friday 2026-12-04 and whether rollout must be ordered; (g) the phase shape for the plan.

## Summary

- **OB-419: a Friday/Tuesday reason is enough; no check question.** The list unit has only weak dependencies
  (`Wants=`/`After=` on `network-online.target docker.service` in `deploy/systemd/ai-digest-newsletter.service`), no
  `Condition*=` and `OnFailure=ai-digest-alert@%n.service`. So once `systemctl start --no-block` returned 0 (job queued),
  every way the run can end badly reaches a human: a wrapper `die` (exit 3), a step exit 1/2, a start-limit or exec
  failure all put the unit in `failed` → `OnFailure=`. The one silent case is `mode_newsletter` exiting 0 without any
  result line; every exit-0 path of `src/core/newsletter/deliver.ts` `deliverEdition` prints either the counts line or
  `newsletter: send skipped reason=…` (read in full), so that case only arises from future drift — a cheap guard in the
  wrapper (below) covers it. Non-zero `start` (unit unknown after a deploy without reinstall, masked, D-Bus error) is the
  real gap and becomes `check_fail newsletter-start`.
- **The reorder**: in `deploy/systemd/ai-digest-run.sh` `mode_friday` the `if ((send_ran == 1))` start block sits after
  the `alert=` echo; it moves above `if [[ -n "$RUN_REASONS" && "$WORST" -lt 1 ]]` so `newsletter-start` raises `WORST`
  to 1, shows in `alert=yes reasons=…`, reaches `record-run --reasons` (grammar `TOKEN` in `src/core/run-record-run.ts`
  accepts it; the previous image's `record-run` validates by grammar only) and the Friday mail. The test „every literal
  check_fail word of friday_alerts and mode_friday has a FRIDAY_SENTENCE entry” in `deploy/systemd/ai-digest-run.test.ts`
  forces a `FRIDAY_SENTENCE["newsletter-start"]` entry (DESIGN-GAP copy). PRD v4 FR-025 says a list failure „nigdy nie
  blokuje maila właściciela ani alarmów”; an extra alarm after the owner's send blocks neither, so the PRD allows it. The
  S-08 plan's „outcome never touches the alert” is reversed → `[human-review]` (H-335 read as consent).
- **H-328 strip lives in `src/core/mail/list-mail.ts` `composeListMail`** (Markdown section cut before
  `composeDigestMail`). `run-send.ts` calls `composeDigestMail` directly, so the owner mail is untouched by
  construction. The two sections are rendered last by `src/core/digest/render.ts` `renderDigest` (`section(...)` after
  „📝 Blogi”), the whole file is re-rendered on every build (no append of raw text), and the summary line (`total`,
  `watch`, `skim`, `shownSkip`, `blogi`, `wybór automatyczny`) counts neither section, so the subject is unchanged.
- **#155 is IN, test-only.** Reproduced on this branch: 8 repeats of `tests/e2e/action-skew.spec.ts` with `CI=true` →
  **2 failed** on „a skewed prompt save keeps the draft…”, received value = draft **followed by the default prompt**
  (fill landed before hydration). With a hydration wait borrowed from `tests/e2e/signal-portal-settings.spec.ts` (fill a
  probe, wait for the client-only „niezapisane zmiany”, then fill the draft and assert its value): **16/16 passed**. The
  temporary spec edit was reverted (`git checkout`), the tree is clean. No product change: `prompt-editor.tsx` is a
  plain controlled `Textarea`; the cause is the spec's fill timing.
- **Compatibility rule for the counts line**: the old wrapper's `NEWSLETTER_SEND_ERE` is anchored with a fixed field
  sequence and `$`, so any new field in the counts line drops the run line under the old wrapper (and would trip the
  new „no result line” guard if the new wrapper required the new shape from an old image). The `held` split must
  therefore go on a **separate line** and the counts line stays byte-compatible.
- **Friday 2026-12-04**: the reinstall (`scripts/prod-reinstall-local.sh`) refuses Friday 05:00–09:15 and the 15 min
  before 03:30/05:00/09:15; the deploy refuses the same Friday window. At 0 confirmed subscribers every combination
  prints `skipped reason=no_subscribers`, exit 0, sends nothing. No ordering is required if the line grammar rule above
  holds (matrix in § Rollout).
- **Phase shape**: 4 coarse phases (not padded to 5–6); one touches a route (OB-420 door), none touches rendered UI;
  #155 is a test-only phase in the E2E suite.

## Detailed Findings

### OB-419 — list start failure (wrapper)

- `mode_friday` (`deploy/systemd/ai-digest-run.sh`): `send_ran=1` whenever the build exited < 2 (send result ignored);
  the start block `run systemctl start --no-block ai-digest-newsletter.service` → `newsletter=started|start_failed`
  runs after the `alert=` echo, and the comment „Its outcome never touches WORST, RUN_REASONS or the alert line above”
  states the old decision. `finish "$WORST"` then records the run (`record_run`).
- `step` calls `friday_alerts "$name"` for MODE friday|tuesday; `newsletter-start` is a `mode_friday` literal, not a
  step-output grep, so it goes in `mode_friday` itself (`check_fail newsletter-start` in the `else` branch).
- Exit/alarm path: the Friday unit has no `SuccessExitStatus` (`deploy/systemd/ai-digest-friday.service`), so exit 1 →
  `OnFailure=` → `src/core/run-notify-failure.ts` with `INTRO["ai-digest-friday.service"]` plus every known token's
  `FRIDAY_SENTENCE` (branch for friday/tuesday units reading `FRIDAY_REASONS_LINE_RE`). There is no advisory concept in
  Friday mode (the audit's „advisory, exit 2” applies to the daily run only); any Friday reason is exit ≥ 1.
- The INTRO says „Piątkowy run (build-digest → send) zakończył się błędem.” — the new sentence must say the owner's mail
  is not the problem; `send_ran=1` does not prove the owner's send succeeded, so the sentence should not claim it went
  out. Proposal (DESIGN-GAP, `[human]` row): „Jednostka wysyłki wydania do subskrybentów (`ai-digest-newsletter.service`)
  nie wystartowała (`newsletter=start_failed`), więc subskrybenci nie dostali wydania; uruchom `systemctl start
  ai-digest-newsletter.service` w ciągu 36 h od wysyłki (runbook § 15).” (36 h = `LIST_STALE_MS` in `deliver.ts`.)
- The 07:30 timer run (`deploy/systemd/ai-digest-friday.timer`, two `OnCalendar`) re-enters `mode_friday`, `send` says
  already sent, `send_ran=1`, and the start is retried — a second chance without new code.
- Existing test „%s: starts the list unit after the alert line when send ran; exit and alert line as without it” in
  `deploy/systemd/ai-digest-run.test.ts` (stub `STUB_START_FAIL`) asserts the old order and the unchanged exit; the
  plan rewrites it (start before the alert line; `start_failed` → exit 1, `alert=yes reasons=newsletter-start`).
- Second half („started but silent”): `mode_newsletter` prints `run: mode=newsletter $NEWSLETTER_COUNTS` only when
  set and otherwise finishes with `WORST`. Guard proposal: after the step, when not `NEWSLETTER_PREDATES`, no counts, no
  copied skipped/refused word (OB-423) and `WORST == 0`, print `run: mode=newsletter result=none` and set `WORST=1` so
  `OnFailure=` mails with the accepted `INTRO["ai-digest-newsletter.service"]` (H-329). That INTRO mentions „linia
  `newsletter: send` poniżej” which will be absent in this case; recommendation: no new copy (a near-unreachable guard,
  the journal line names it) — the plan may add one clause as an optional DESIGN-GAP.
- `systemctl start --no-block` semantics (systemd, observed from unit files, not run on the server): it returns after
  enqueueing; a not-found unit (`Unit … not found`) or a masked one returns non-zero; a queued job that later fails sets
  the unit `failed` (OnFailure), a job dropped for a weak `Wants=` dependency still starts the unit. Gap: not proven on
  the live host — acceptable, because the only 0-return-and-silent case left needs a `Condition*=` the unit does not
  have.

### OB-420 — one-click answer and `via=`

- `src/core/newsletter/door.ts` `handleDoor`: `doorLog(kind, result, reason); if (oneClick) return answer(200);` for
  every `TokenResult` (`ok|expired|unknown|full|busy|failed`). Fix: `answer(503)` for `busy|failed` in the one-click
  branch only; `ok|expired|unknown|full` stay `200` (the provider must not retry those). `answer` comes from
  `src/core/portal/public-form.ts` (already used for 503 in `handleSubscribe`).
- `via=`: add on the final result line only (`doorLog(kind, result, reason)`), placed **after** `reason=` so every
  existing ERE still matches: `doorFailed` and `fault` in `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` end in
  `( |$)` after the word; `originMismatch` needs `=refused reason=origin cause=mismatch` contiguous, and origin refusals
  happen before `oneClick` is known, so they carry no `via=`. `ad-ops-root` `cmd_runs` keeps lines by prefix
  `newsletter_unsubscribe=`. Seam: `src/core/portal/journal-emitters-scan.test.ts` row for `core/newsletter/door.ts`
  (needle `newsletter_${kind}=${word}`) and `src/core/portal/journal-seam.test.ts` need example lines with the tail.
  Recommendation: `via=` on `unsubscribe` lines only (`one_click|page`); confirm has one path.
- Copy: `DOOR_FAILED_CLAUSE` in `src/core/run-notify-failure.ts` can stay; naming the path is optional DESIGN-GAP
  copy. Recommendation: leave it (the journal word answers „which path”; the owner already accepted the clause, H-329/H-332).
- Tests: `src/core/newsletter/door.test.ts` `describe("one-click unsubscribe (RFC 8058) and the GET redirect")`; the
  E2E `tests/e2e/newsletter-delivery.anon.spec.ts` covers the `ok` one-click (200) and stays valid.
- Gap: how Gmail/Outlook treat a `503` on the one-click POST is not documented in the repo and was not fetched;
  RFC 8058 does not forbid it (audit § 8). Decision 4 of change.md stands.

### OB-421, OB-422, OB-425 — delivery state (`deliver.ts`, `newsletter-sends.ts`)

- `deliverEdition`: the certain-failure branch `try { store.forget(...) } catch { /* stays started */ }` → fix:
  `uncertain++` and `deps.err("newsletter: send store=unavailable | " + describeDbError(f))` (the same shape as the
  `markRejected`/`markSent` catches). `code()` then returns 1 (`uncertain > 0`) — already 1 from `stopped`.
- `markSent` failure: `sent++`, `stopped="store"`, the row stays `started` → on a rerun it is `held`; the split below
  makes it visible as `started`.
- OB-422: `createDeliveryStore` `begin` returns `"begun" | "exists"` from `INSERT … ON CONFLICT DO NOTHING`. The
  `deliveries.state` column (`started|sent|rejected`, `src/core/db/newsletter-sends-migrations/0001_deliveries.sql`)
  already holds the split; `begin` can `SELECT state` on conflict and return it — **no migration**. Line proposal
  (separate, only when held > 0, before the counts line): `newsletter: send held edition=<label> sent=<n> rejected=<n>
  started=<n>` (fixed words, integers). The counts line keeps `held=<total>`.
- OB-425: `if (!still.ok) throw new Error("read")` → print `store=<busy|unavailable>` (map `none` to `unavailable`:
  the file vanished mid-run) and stop with `stopped="store"`. `withNewsletterRead` (`src/core/db/newsletter.ts`) drops
  the `code` that `classifyDbError` (`src/core/db/read-only.ts`, `OpenFailure.code`) returned; widening
  `NewsletterRead`'s failure with an optional `code` lets the line end ` | <CODE>` (callers read only `ok`/`state`). An
  unclassifiable error already logs `newsletter_db=error | Name CODE` through `withReadPass` `head` and rethrows into the
  catch.

### OB-423 — skipped/refused words in the wrapper's run line

- Engine lines (stdout/stderr, both captured: `step` runs `docker run … 2>&1 | tee`): `newsletter: send skipped
  reason=<no_edition|stale|no_store|no_subscribers>[ edition=<label>]`, `newsletter: send refused reason=<config|
  compose|no_file>[ missing=…| edition=…]`, `newsletter: send store=<state>[ | …]`.
- Proposal: one ERE in `deploy/engine-line-fixtures.ts` (e.g. `NEWSLETTER_OUTCOME_ERE =
  '^newsletter: send (skipped|refused) reason=([a-z_]{1,20})( |$)'`) copied into the wrapper (equality test like
  `NEWSLETTER_SEND_ERE`), and `mode_newsletter` prints `run: mode=newsletter skipped|refused reason=<w>` — the same shape
  as the wrapper's own `skipped reason=no_portal_env|image_predates`. The previous image (`dba2468`) prints the same
  skipped/refused lines, so the new wrapper reads it.

### H-328 — the list mail without the two sections

- `composeListMail` passes `input.markdown` unchanged to `composeDigestMail` (`src/core/mail/compose.ts`), which reads
  `SUMMARY_LINE` and `PICK_SUFFIX` from the Markdown and returns `text` = Markdown (+ footer) and `html` from
  markdown-it. Callers: `deliverEdition` (twice: the compose probe and per subscriber) and the owner path
  `src/core/run-send.ts` (direct `composeDigestMail`).
- Cut rule: remove each block that starts with the exact line `## ⚠️ Bez transkryptu` or `## ⚠️ Źródła z błędami` up to
  the next line starting with `## ` or the end, then normalise the trailing blank lines to the render's single `\n`.
  Items inside sections use `### ` (`fullEntry`) or `- ` lines, so `^## ` is a safe boundary. Export the two titles
  from `render.ts` (one source) instead of repeating the literals.
- Tests: list text and html contain neither heading; subject unchanged; `composeDigestMail` output for a fixture with
  both sections hashes as before (owner byte-identity); a digest with neither section is unchanged by the strip.
- Edge: a week whose only items are „bez transkryptu” leaves the header, the summary line and no item sections in the
  list mail. The summary line already says „0 nowych …”; acceptable, the plan may note it.

### #155 — `tests/e2e/action-skew.spec.ts` „a skewed prompt save keeps the draft…”

- Spec: `page.goto("/settings")`, `skewActions`, `editor.fill(draft)` with no hydration wait. `src/app/settings/
  prompt-editor.tsx` `PromptEditor`: controlled `Textarea` (`useState(view.text)`), save disabled until `dirty` — the
  server HTML already has both buttons disabled, so `toBeEnabled()` after the fill proves nothing about the final value.
- Observed: `CI=true pnpm exec playwright test tests/e2e/action-skew.spec.ts --repeat-each=8 --retries=0` → 26 passed,
  **2 failed**, both `toHaveValue(draft)` with „Szkic promptu …Streszczasz materiały…” (draft + default prompt).
- Fix (test-only): before the draft, `await expect(async () => { await editor.fill("x"); await
  expect(card).toContainText("niezapisane zmiany", { timeout: 1000 }); }).toPass();` then `fill(draft)` and
  `expect(editor).toHaveValue(draft)`. „niezapisane zmiany” is rendered only by client state, so it is a hydration mark;
  the same idiom is in `tests/e2e/signal-portal-settings.spec.ts` (prompt editor undo test). Observed with that edit:
  `--repeat-each=16` on `action-skew.spec.ts:27` → 20 passed (16 + setup projects), 0 failed. Reverted after the run.
- Closes follow-up 3 of `context/archive/2026-12-02-newsletter-delivery/follow-ups/review-fixes.md` and issue #155
  (`Refs: #155`).

## Rollout and rollback (Friday 2026-12-04)

- Windows: `scripts/prod-reinstall-local.sh` refuses Friday 05:00–09:15 (`day == 5 && min in [300, 555)`), Tuesday the
  same, and the 15 min before 03:30, 05:00 and 09:15; `scripts/prod-deploy-local.sh` refuses the Friday window too. At
  21:22 Thursday a full chain (plan → review → 4 phases → impl-review → ci-local → ship) is unlikely to finish before
  03:15; the realistic outcome is that Friday 06:00/07:30 runs on `dba2468` + the current wrapper and this change lands
  after 09:15.
- Matrix at 0 confirmed subscribers (engine prints `skipped reason=no_subscribers`, exit 0 in every image ≥ `dba2468`):

| Wrapper \ image | `dba2468` (old) | new |
|---|---|---|
| old | today: no run line, exit 0 | counts line unchanged (rule above) → old ERE still matches when there is one; skipped → no line, exit 0 |
| new | skipped copied; `result=none` guard does not fire (skipped seen); `newsletter-start` only on a failed start | intended state |

- With subscribers later: the separate `held` line and the unchanged counts line keep the old wrapper reading the new
  image; the new wrapper reads the old image's counts line (same grammar) and old skipped/refused lines. `newsletter-start`
  is a wrapper token; `record-run` in either image accepts it by grammar. Conclusion: **no ordering constraint**; deploy
  then reinstall as usual (profile § 5 `DEPLOY_CMD`). The one rule the plan must keep: never change the counts line's
  field sequence.
- Rollback of the image alone (old image + new wrapper): the one-click answers 200 again and `via=` disappears; the
  `door_failed` ERE never needed `via=`. Nothing breaks.

## Proposed phases for `/10x-plan`

1. **List run alarm and run-line words (wrapper + fixtures + copy)** — OB-419 (`mode_friday` reorder, `check_fail
   newsletter-start`, `mode_newsletter` `result=none` guard), OB-423 (outcome ERE in fixtures + wrapper copy, equality
   test), `FRIDAY_SENTENCE["newsletter-start"]` DESIGN-GAP with a `[human]` row, runbook § 15 line. Driver: `tdd`
   (`deploy/systemd/ai-digest-run.test.ts` stubs `STUB_START_FAIL`, `STUB_OUT_newsletter`). No UI, no route.
   Full e2e: no. Needs the `install-ops.test.sh`/shellcheck checks (CI `ops-check`).
2. **Delivery state words (engine)** — OB-421, OB-422 (`begin` returns the row state, separate `held` line), OB-425
   (`store=<state>[ | CODE]`, optional `code` on `NewsletterRead`). Driver: `tdd` (`deliver.test.ts`,
   `newsletter-sends` store tests). No migration. Full e2e: no.
3. **One-click 503 and `via=` (door, route)** — OB-420 in `door.ts`, seam rows in `journal-emitters-scan.test.ts` /
   `journal-seam.test.ts`. Driver: `tdd` (`door.test.ts`). Touches a route's behaviour (`POST
   /api/newsletter/unsubscribe`), no rendered UI. Full e2e: yes (the anon newsletter-delivery spec exercises the route).
   Closes `2026-11-30-tester-request-form` #2 with evidence (door already imports `NO_STORE|JSON_TYPE|answer|accepted`).
4. **List mail without the owner sections + #155 spec wait** — H-328 strip in `composeListMail` (exported titles from
   `render.ts`, owner hash test), and the `action-skew.spec.ts` hydration wait. Driver: `tdd` for the strip; the spec
   edit is test-only (driver `e2e` or folded into `impl` with the repeat-run as evidence). Full e2e: yes (spec change).

Phases 2 and 3 are small; merging them is acceptable if the plan prefers 3 phases. No phase touches rendered UI.

## Code References

- `deploy/systemd/ai-digest-run.sh` — `mode_friday` (start block after `alert=`), `mode_newsletter`, `step`
  (newsletter branch, `NEWSLETTER_SEND_ERE`), `friday_alerts`, `check_fail`, `finish`
- `deploy/systemd/ai-digest-newsletter.service`, `deploy/systemd/ai-digest-friday.service`, `deploy/systemd/ai-digest-friday.timer`
- `deploy/systemd/ai-digest-run.test.ts` — FRIDAY_SENTENCE key test; „starts the list unit after the alert line…”; counts copy test
- `deploy/engine-line-fixtures.ts` — `NEWSLETTER_SEND_ERE`, `NEWSLETTER_USAGE_PREDATES`, `PORTAL_ERROR_EREs.doorFailed|fault|originMismatch`
- `src/core/run-notify-failure.ts` — `INTRO`, `FRIDAY_SENTENCE`, `FRIDAY_REASONS_LINE_RE`, `DOOR_FAILED_CLAUSE`
- `src/core/run-record-run.ts` — `TOKEN`
- `src/core/newsletter/door.ts` — `handleDoor`, `doorLog`, `oneClickField`
- `src/core/newsletter/deliver.ts` — `deliverEdition`, `LIST_STALE_MS`
- `src/core/db/newsletter-sends.ts` — `createDeliveryStore` `begin|forget|markSent|markRejected`
- `src/core/db/newsletter.ts` — `withNewsletterRead`, `NewsletterRead`; `src/core/db/read-only.ts` — `classifyDbError`, `withReadPass`
- `src/core/mail/list-mail.ts` — `composeListMail`; `src/core/mail/compose.ts` — `composeDigestMail`, `SUMMARY_LINE`, `PICK_SUFFIX`
- `src/core/digest/render.ts` — `renderDigest` (`section`, `fullEntry`, summary line)
- `tests/e2e/action-skew.spec.ts`, `tests/e2e/signal-portal-settings.spec.ts`, `src/app/settings/prompt-editor.tsx` `PromptEditor`
- `scripts/prod-reinstall-local.sh` (window refusals)

## Architecture Insights

- Wrapper/engine line contracts are anchored EREs copied in two places with an equality test; extending a line breaks
  the other generation, so new facts go on new lines.
- Friday reasons are mail-raising by construction (`WORST ≥ 1`); advisory only exists in daily mode.
- Owner mail and list mail share `composeDigestMail`; list-only transforms belong in `composeListMail`.

## Historical Context

- `context/archive/2026-12-02-newsletter-delivery/` — S-08 plan decision „list outcome never touches the Friday alert”
  (now reversed under H-335), follow-ups 3 and 5.
- `context/foundation/human-ledger.md` Session 2026-12-03 — H-328 (sections cut), H-329 (newsletter INTRO accepted),
  H-334 (#155 when simple), H-335 (fix now).
- `context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md` — OB-419..OB-425.

## Related Research

Not applicable beyond the archived S-08 change.

## Open Questions

- Copy (DESIGN-GAP, owner `[human]` rows): `FRIDAY_SENTENCE["newsletter-start"]` (proposal above). Optional: a clause
  for `result=none` in the newsletter INTRO (recommended: none).
- OB-424 stays deferred to this change's follow-ups (trigger: the first `rejected=` above 0 in a `run: mode=newsletter`
  line, or the owner's answer).
