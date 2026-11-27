---
change_id: summarise-failure-visibility
title: Widoczność błędów summarise i digestu oraz przesunięć werdyktów
status: archived
created: 2026-11-26
updated: 2026-11-26
archived_at: 2026-11-26T17:47:57Z
---

## Notes

make summarise and digest failures and verdict shifts visible — verdict counts in the summarise summary line and an alarm on an all-skip / zero-skim batch (OB-316), SDK auth errors and a retired model treated as environment failures (OB-324), a stopping failure streak spends no attempts (OB-325), invalid stored summaries are reclaimed instead of repeating the Friday alarm (OB-335), every skipped digest item carries a reason (OB-336). Source: closing observability audit of run 2026-11-26-verdict-skim (non-roadmap change).

Non-roadmap change (`fix:summarise-failure-visibility`), run `2026-11-26-summarise-failures`, branch
`feat/summarise-failure-visibility` cut from `main` at `b2d50f7`. HOW FAR: stop at an open PR (owner 2026-11-26: no
merge, no deploy before the Friday 2026-11-27 send).

## Source

- Report `context/audits/observability/2026-11-26_verdict-assignment-summarise-failures-digest-mail.md` (static, commit
  `eb42cc2`), HIGH findings OB-316, OB-324, OB-325, OB-335, OB-336; its § 6 order puts them in fix groups 1–3.
- Owner's choice 2026-11-26 (run contract): this group only, plus the medium/low findings of the same report that touch
  the same files when cheap; the 2026-11-25 ops/deploy findings (OB-277, OB-288, OB-290, OB-300…302) go to a later run.

## Claims checked against the repo (2026-11-26, branch at `b2d50f7`)

| Finding claim | Repo now | Correction |
|---|---|---|
| OB-316: `src/core/run-summarise.ts` `summaryLine` has no verdict counts; the verdict is only on the per-item line | `summaryLine` = `summarise: ok= failed= exhausted= uncounted= posts_deferred=` + `usageWords()` (`tokens= cost_usd= usage=`); the verdict is only in `summariseOne`'s `line` (`video|post=<id> verdict=…`) | Confirmed. |
| OB-316: `ai-digest-run.sh` `daily_alerts` has no word for the distribution; an all-`skip` night is exit 0, `alert=no` | `daily_alerts` returns at `((rc == 1)) || return 0` before the `summarise` greps (`^stopped: `, `(record\|count)=failed`); only `settings_alerts` runs before the exit-code gate | Confirmed, with a consequence for the fix: a skew grep must sit before the rc gate (next to `settings_alerts`), because an all-`skip` batch exits 0. New reason must enter `ADVISORY_REASONS` + `ADVISORY_SENTENCE` (`src/core/run-notify-failure.ts`) and the wrapper's case list (seam). |
| OB-316 fix direction: alarm on "all `skip`" or "zero `skim`" | The shipped post prompt v2 (sha8 `6d868e99`) gave posts 0 watch / 0 skim / 10 skip on the tuning corpus (archived `verdict-skim-narrowing` `handoff.md` § 3, follow-up 5) | **Corrected:** a post-side "all skip / zero skim" rule would alarm on the expected outcome every night. The skew rule must be per kind (videos) or posts must be excluded / thresholded differently — research to settle; threshold is `[human-review]`. |
| OB-324: `src/core/summarise/agent.ts` `AUTH_ERRORS` lacks `verification_required`, `cloud_credential_error`; `model_not_found`, `invalid_request` unmapped; a 4xx gives `class=item` via `status == null \|\| status >= 500` | `AUTH_ERRORS` = `authentication_failed, oauth_org_not_allowed, billing_error, account_on_hold`; `rate_limit` is the only other mapped word; `environment` for `success` subtype with `is_error` = `!(terminal ∈ ITEM_TERMINAL_REASONS) && (status == null \|\| status >= 500)`. Installed SDK 0.3.322 `sdk.d.ts` `SDKAssistantMessageError` = `authentication_failed \| oauth_org_not_allowed \| account_on_hold \| verification_required \| billing_error \| rate_limit \| overloaded \| invalid_request \| model_not_found \| server_error \| unknown \| max_output_tokens \| cloud_credential_error` | Confirmed. Note for research: `invalid_request` is not always systemic (an item-specific bad request is possible; `prompt_too_long` is already item via `terminal_reason`), and `max_output_tokens` is item-like; the mapping must be decided per word, not "all 4xx → environment". Also unproven at runtime which word a retired model really produces (report § 8). |
| OB-325: `summariseOne` calls `store.recordFailure` before the streak decision | `summariseOne`: `const attempts = outcome.auth \|\| outcome.limit \|\| outcome.environment ? 0 : store.recordFailure(…)` — an item failure spends its attempt inside `summariseOne`, before the batch loop sees `streak`; rule R (`createPendingFailures`, `pending.add`) covers only `environment` | Confirmed. Design question for research: an item failure held like rule R and dropped at a natural end without a pass would leave a single genuinely bad item retried daily until the `STUCK_AFTER_MS` age bound; the hold rule for item class probably differs ("count unless the batch stopped"). |
| OB-335: `src/core/db/digests.ts` `classifyVideo`/`classifyPost` return `invalid` for a stored JSON failing `validateSummary`; `src/core/db/summaries.ts` `waitingForSummary`/`waitingPosts` filter `s.item_id IS NULL`, so it is never re-summarised; Friday repeats | Exactly: both classifiers check `r.json != null` first → `{ kind: "invalid" }`; `eligible` puts it in `invalid`, never claimed; `waiting`/`waitingPosts` SQL `s.item_id IS NULL`; `runBuildDigest` returns 1 for `skipped > 0`; `mode_friday` raises `WORST` on any exit > 0 | Confirmed (same as open DG-2). Corrected scope: the portal also reads this class — `src/core/status/dashboard.ts` (`counts.invalid` → `src/app/dashboard/queue-sentences.tsx` „nieczytelne”) and `src/core/status/items.ts` `stateOf` → `src/app/items/[id]/item-detail.tsx` „Zapisane podsumowanie jest nieczytelne.” A reclaim that changes the `ItemClass` (e.g. invalid + exhausted → `summary_failed`) changes what those views show for such an item; no new copy needed (both states have copy). |
| OB-336: `src/core/run-build-digest.ts` prints `item=<id> skipped reason=` only for `eligible.invalid`; claimed-then-unreadable rows (`counts.unreadable`) have no id | `skipped = eligible.invalid.length + counts.unreadable`; the loop prints only `eligible.invalid`; `renderDigest` returns `counts` only, no ids | Confirmed. |
| OB-339 / verdict-skim follow-up 1: `src/core/digest/render.ts` `verdictOf` files an unreadable entry by the `verdict` column, default `skim`, and counts it in the subject | `verdictOf`: valid → summary verdict, else `e.verdict ?? "skim"`; `summary` section: `counts[v]++` then `counts.unreadable++` | Confirmed. |

### Other findings of the same report touching the same files

| Finding (weight) | File + symbol | Take |
|---|---|---|
| OB-317 (medium) | `agent.ts` `attempt` (`issues[0]?.message`) | **In** — one-line change, same file; reuse the `validateSummary` `at <path>:` format. |
| OB-327 (medium) | `run-summarise.ts` `databaseFailure` / `summariseOne` | **In** — the OB-325 edit restructures the same failure path. |
| OB-328 (medium) | `ai-digest-run.sh` `daily_alerts` (`exhausted>0` no reason) | **In (candidate)** — same `daily_alerts` edit as OB-316; advisory word `summarise-exhausted`. Research confirms cheapness. |
| OB-331, OB-332, OB-334 (low) | `agent.ts` catch (`describeError`), `stopped: authentication failure` word, `tailSuffix` for error results | **In** — trivial, same classifier edit as OB-324. |
| OB-339 (medium), OB-341 (low) | `render.ts` `verdictOf`, `renderDigest` counts | **In** — closes verdict-skim follow-up 1; ids for OB-336 come from the same loop. |
| OB-340 (medium) | `run-build-digest.ts` line `posts=` without verdicts | **In (build line words)**; the `run: mode=friday verdicts=` wrapper line is a research call (adds to the 12-line friday tail of `ad-ops runs`). |
| OB-337 (medium) | `ai-digest-run.sh` `friday_alerts` (only `send`, only recipients) | **Partly, research decides**: a `digest-skipped` token for build exit 1 is cheap in the same wrapper edit; the send tokens (`send-uncertain`, `send-not-built`, …) stay later. |
| OB-318 (medium) | success line `attempts=` | Later — cheap but not a failure-visibility gap of this group; may ride along if the plan touches the line anyway. |
| OB-326 (medium) | `agent.ts` `rate_limit_event`, `blocking_limit` | Later — needs evidence of what the SDK sends (report § 8 unproven); carried with EF-4 / follow-up "429 thrown". |
| OB-330 (medium) | `agent.ts` "last attempt decides" | Later, unless the OB-324 mapping needs a rule for mixed attempts (research). |
| OB-319, OB-322, OB-329 (medium/low) | `--force` history, `prompt_source` in the row, env-failure columns | Out — each needs a migration. |
| OB-320, OB-321, OB-323, OB-333 (low) | `SQLITE_CONSTRAINT` class, `model_mismatch`, `skim_no_ts`, usage recorder `try` | Later. |
| OB-338 (medium) | `render.ts` „Brak nowych pozycji…” with `held>0` | Out — changes user-facing digest copy (Polish, owner's text). |
| OB-342, OB-343, OB-344 (low) | portal vs mail count, no-transcript cause, deferred count | Out. |

### Migration, deploy, UI

- **Migration: not expected.** Reclaiming invalid rows is a query/validation change (the stored JSON is re-validated in
  code; `save` already upserts with `ON CONFLICT`); the item-failure hold is in-memory like rule R. Would change: a
  plan that stores the hold or a reclaim marker.
- **`deploy/` changes: yes.** `deploy/systemd/ai-digest-run.sh` `daily_alerts` (skew word before the rc gate, likely
  `summarise-exhausted`), possibly `friday_alerts`/`mode_friday`; `deploy/engine-line-fixtures.ts` gains the new
  `summarise:` line EREs (old-image lines without the words must not alarm); `src/core/run-notify-failure.ts`
  `ADVISORY_REASONS`/`ADVISORY_SENTENCE` in step. `deploy/ops/ad-ops-root` not expected: `cmd_runs` passes every
  `run: mode=daily ` line already. **The reinstall is needed at ship** (profile § 5 `DEPLOY_CMD` runs
  `prod-reinstall-local.sh`); the ship stops at an open PR this run, so the reinstall happens with the owner's deploy.
- **UI: no new view, no new copy.** Changes reach the portal only through the `ItemClass` an invalid stored summary
  gets (dashboard `counts.invalid` sentence, item page state card) if the reclaim changes it; both states already have
  copy. The digest Markdown (user-facing mail) changes in where an unreadable entry is shelved and counted (OB-339) —
  existing strings `UNREADABLE` „streszczenie nieczytelne” / `SUMMARY_FAILED` „ — nie udało się streścić” cover it.
  E2E selectors untouched expected; no visual gate expected.

## Open follow-ups whose Trigger names this area

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-26-verdict-skim-narrowing` #1 `verdictOf` files unreadable under `skim` | „an invalid summary in a built digest, or the next edit of `render.ts`” | **Fires; in** (OB-339/OB-341). |
| `2026-11-26-verdict-skim-narrowing` #4 (carried `video-verdict-summary` #8: prompt-input hardening, `input.ts`/`summaries.ts`) | „the next edit of `src/core/summarise/` that touches `input.ts` or `summaries.ts` logic” | **Fires** (OB-335 edits `summaries.ts` `waiting*`). Take: the `get` validation part (`summarySchema.safeParse` of stored JSON) is the OB-335 mechanism → **in**; header whitespace already done (source-health-and-blog-fixes #2), `ON CONFLICT` done (failed-item-retries); draft-7 `cliJsonSchema` and minimal SDK `env` need a live call → **carry**. |
| `2026-11-11-audit-fixes-batch` #2 / `2026-11-12-blog-post-summaries` #1 (DG-2: stored summary failing the schema never claimed or retried) | „a `summarySchema` change, or an `item=… skipped reason=…` line repeated in 2 consecutive builds” | Not formally fired, but it is OB-335 — **closed by this change**. |
| `2026-11-17-filters-prompts-model` #1/#3 (= `observability-fixes` #24, `env-failures-and-unsent-week` #1): `oneLine`/`tailSuffix` scrub only userinfo, no quote/control strip, no total cap; printed inside `reason="…"` | „the next edit of the error classification or result parsing in `agent.ts`” | **Fires** (OB-324). **In** — strip `"`/control chars and cap the reason; same function as OB-334. |
| `2026-11-17-filters-prompts-model` #2 / `audit-fixes-batch` #6 (EF-4): 429 thrown as an exception classed by message text | same | **Fires; carry** with OB-326 (needs SDK evidence). |
| `2026-11-17-filters-prompts-model` #4 / `env-failures-and-unsent-week` #2 / `markdown-weekly-digest` #6: digest language, writer-side validation | same / „next edit of `agent.ts` or `summaries.ts`” | **Fires; carry** — not failure visibility. |
| `2026-11-17-filters-prompts-model` #5 / `source-health-and-blog-fixes` #2 / `usage-metering` #1 (rest of verdict-summary #8) | „next edit of … `agent.ts`” / „next edit of `summaries.ts`” | **Fires**; same split as verdict-skim #4: `get` validation in, draft-7 and `env` carry. |
| `2026-11-12-source-health-and-blog-fixes` #4 / `digest-email-delivery` #1 / `failed-item-retries` #7: exhausted summary summarised by id loses its „nie udało się streścić” suffix on a rebuild (`weekEntries` `summaryFailed`) | „next edit of `render.ts` or `createDigestStore` `weekEntries`” | **Fires**. Research decides: in if it is a one-condition change in `weekEntries`/`render.ts`, otherwise carry. |
| `2026-11-12-source-health-and-blog-fixes` #5 (OB-9: post with empty text gets a verdict) | „the next edit of `buildPostMessage` or `waitingPosts`” | **Fires** (OB-335 edits `waitingPosts`). **Carry** — a different defect (input, not failure visibility). |
| `2026-11-11-audit-fixes-batch` #5 (EF-3 partial outage spends attempts) | log condition | Not fired; OB-325 is adjacent — research notes whether the new hold rule changes it. |
| `2026-11-11-failed-item-retries` #5 (`save` throwing on CHECK not counted) | „real logs showing either” | Not fired; relates OB-320 (later). |
| `2026-11-23-engine-store-faults` „escalate Friday advisory reasons” | „a decision to escalate Friday advisory reasons” | Fires only if the plan adds Friday reasons (OB-337 part); research notes it. |

## Autonomous decisions

1. **Next step `/10x-research`, not the skill default `/10x-plan`.** Chosen: research (fixed by the step prompt; the
   change spans the classifier, the batch accounting, two stores, the renderer and the wrapper seam, with open design
   questions). Rejected: `/10x-plan` (the item-hold rule, the `invalid_request` mapping and the skew threshold are
   undecided), `/10x-frame` (the framing is an audit with checked claims, not a self-diagnosed fix). Would change it:
   none of the design questions remaining.
2. **Scope = the five HIGH findings + OB-317, OB-327, OB-328, OB-331, OB-332, OB-334, OB-339, OB-340 (build line),
   OB-341, and the fired follow-ups marked „in” above; OB-337 partial at research's call.** Rejected: the whole report
   (19 more findings, three need migrations, OB-338 changes owner copy); only the five HIGH (leaves cheap same-function
   gaps that the edits already open, and verdict-skim #1 fires anyway). Would change it: research finding one of the
   „in” items is not cheap → move it to later.
3. **Verdict-skew alarm is advisory and per kind; posts not judged by "zero skim".** Chosen: an advisory reason (the
   run completed; stamp still written), video-based or with a post rule that tolerates the v2 prompt's all-`skip`
   corpus outcome. Rejected: the report's literal "zero `skim`" for all items (would alarm nightly on posts). Would
   change it: the owner softening the post `skim` bar (verdict-skim follow-up 5), or wanting a hard alarm.
   `[human-review]` — threshold N and the rule are the owner's to confirm.
4. **No migration, deploy/ changes with reinstall at ship.** As above. Would change it: a plan that persists the hold
   or a reclaim marker.
5. **Reclaim over quarantine for OB-335 (preference handed to research).** Prefer re-summarising an invalid stored
   summary (it reaches a mail with a real verdict) and, once exhausted, listing it once under „Bez transkryptu … nie
   udało się streścić”; rejected as first choice: claiming it at once into that section (loses an item a retry would
   fix). Would change it: research showing re-summarise of a schema-invalid row is costly or loops.
