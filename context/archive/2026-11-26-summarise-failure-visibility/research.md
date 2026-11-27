---
date: 2026-11-26T17:44:34+0100
researcher: Claude (autonomous run 2026-11-26-summarise-failures, research step)
git_commit: 94a451dc353ebf0c4ad86cf331ebf7c433718517
branch: feat/summarise-failure-visibility
repository: ai-digest
topic: "Summarise and digest failure visibility: OB-316, OB-324, OB-325, OB-335, OB-336 and the cheap same-file findings"
tags: [research, summarise, agent-sdk, rule-r, build-digest, render, wrapper, seam]
status: complete
last_updated: 2026-11-26
last_updated_by: Claude (autonomous run, research step)
---

# Research: summarise and digest failure visibility

**Date**: 2026-11-26T17:44:34+0100
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: `94a451d` (branch head; code identical to `b2d50f7` main, the only later commit is docs)
**Branch**: `feat/summarise-failure-visibility`
**Repository**: ai-digest

## Research Question

From `change.md` (claims table, "Other findings", fired follow-ups) and the step prompt, settle before planning:

- (a) the error words of the pinned Agent SDK and which are environment vs item, including a retired/unknown model (OB-324);
- (b) the end rule for held item failures (OB-325) and how it composes with rule R and `counted=age`;
- (c) how an invalid stored summary is reclaimed without a migration (OB-335) and what build-digest, render and the portal readers then show; the `weekEntries` `summaryFailed` follow-up;
- (d) the verdict-skew alarm word, threshold and advisory status (OB-316), the post rule, `summarise-exhausted` (OB-328), and the OB-337 part (`digest-skipped`);
- (e) every parser of the `summarise:` and `build-digest:` lines that a changed line must keep matching.

Plus: phase grouping for `/10x-plan`, schema-change check, live-call need.

## Summary

- **(a)** SDK `0.3.322` (`node_modules/@anthropic-ai/claude-agent-sdk/package.json`), `sdk.d.ts` `SDKAssistantMessageError` has 13 words. Recommended map in `src/core/summarise/agent.ts`: **auth** (stop the batch, never counted) = `authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`, `billing_error`, `verification_required`, `cloud_credential_error`; **limit** = `rate_limit`; **environment** (held by rule R) = `overloaded`, `server_error`, `model_not_found`, `invalid_request`, `unknown`; **item** = `max_output_tokens`. Without a word, a status-only result keeps 401/403 → auth and 429 → limit, and every other status (4xx included) becomes environment. Item class needs positive evidence: `ITEM_TERMINAL_REASONS`, an item subtype (`error_max_turns`, `error_max_structured_output_retries`), invalid structured output, or `max_output_tokens`. A retired model is `model_not_found` → environment, so it stops after 3 and spends nothing. Rule R already counts a held environment failure once a later item passes, so an `invalid_request` caused by one item is still counted on a night when other items pass (`src/core/pending-failures.ts` `pass`).
- **(b)** Item failures join the pending streak too. A pass counts the whole streak, both classes. A stop (3 in a row, auth, limit) drops the whole streak uncounted. At the natural end, item entries are **always counted** and environment entries only when `hadPass` (rule R unchanged). `counted=age` (`STUCK_AFTER_MS`, 7 days) is applied to both classes, so it counts at once even in a stopped batch. The `recordFailure` call moves out of `summariseOne` into the batch loop and the single-id path. That also gives OB-327: print the outcome first, then write, and a failed write is `count=failed`, never a held "database write failed" reason.
- **(c)** Reclaim by re-summarising, in code, with no migration. `waiting`/`waitingPosts` also return unclaimed accepted items that have a stored row, with `s.json`; TypeScript keeps a row only when `validateSummary` fails. `classifyVideo`/`classifyPost` change one branch: invalid JSON with `sAttempts >= ATTEMPT_LIMIT` becomes `ready … cause: summary_failed`. `entries`/`weekEntries` compute `summaryFailed` in code as `attempts >= LIMIT && (json == null || !valid)` and treat such a row as having no summary. The weekly Friday exit 1 then ends within at most 3 nightly summarise runs. The portal shows existing copy only (item page „Nie udało się podsumować”, dashboard „nieczytelne” count). The by-id `weekEntries` follow-up stays **carried**: it needs a stored claim cause (a migration).
- **(d)** Video-only advisory reason **`verdict-skew`**: on a night with at least **N = 5** video summaries, one verdict has 100% of them. Posts print counts but never alarm: the shipped post prompt v2 gave 0/0/10 on the corpus. Add the advisory **`summarise-exhausted`** for `exhausted>0` on the *summary* line, and the Friday reason **`digest-skipped`** for `build-digest: … skipped=[1-9]`. Both advisory words go into `ADVISORY_REASONS` + `ADVISORY_SENTENCE` and into the wrapper's `only_advisory_reasons` case list in the same phase. `digest-skipped` gets a `FRIDAY_SENTENCE`. N, the rule and every new Polish sentence are `[human-review]`.
- **(e)** Parsers: `deploy/systemd/ai-digest-run.sh` (`settings_alerts` header ERE, `daily_alerts` `^stopped: ` and `(record|count)=failed`, `friday_alerts`, `only_advisory_reasons`), `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts` (fixture and advisory-set seams), and `src/core/run-notify-failure.ts` (`DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE`, sentence maps). Docs only: `AGENTS.md` and `deploy/README.md`. Not readers: `deploy/ops/ad-ops-root` (it reads only `run: mode=…` and `portal:` lines), the portal (the manual-run log is shown raw), and `tests/e2e/manual-run.spec.ts` (it uses a fake log text).
- **No schema change is needed** for anything recommended here. Two items would need one and are left out: the by-id `summaryFailed` follow-up (a claim cause) and OB-319/OB-322/OB-329 (already out in change.md).
- **No live Claude call is needed** (see "Live call" below).

## Detailed Findings

### (a) SDK error words and the class map (OB-324, OB-331, OB-332, OB-334, OB-317)

Observed:

- `sdk.d.ts` `SDKAssistantMessageError` = `authentication_failed | oauth_org_not_allowed | account_on_hold | verification_required | billing_error | rate_limit | overloaded | invalid_request | model_not_found | server_error | unknown | max_output_tokens | cloud_credential_error`. The word comes on `SDKAssistantMessage.error?`, on `SDKAPIRetryMessage.error` (`type: 'system', subtype: 'api_retry'`, with `error_status`) and on `StopFailureHookInput.error`.
- `sdk.d.ts` `TerminalReason` includes `blocking_limit`, `rapid_refill_breaker`, `prompt_too_long`, `model_error`, `api_error`, `structured_output_retry_exhausted`, `max_turns` and others. Error result subtypes: `error_during_execution | error_max_turns | error_max_budget_usd | error_max_structured_output_retries`.
- `src/core/summarise/agent.ts` `attempt`: `AUTH_ERRORS` has 4 words (`authentication_failed`, `oauth_org_not_allowed`, `billing_error`, `account_on_hold`). `rate_limit` or a bare 429 → limit. On an `is_error` success-subtype result, environment = `!(terminal ∈ ITEM_TERMINAL_REASONS) && (status == null || status >= 500)`. So on this path `verification_required` and `cloud_credential_error`, which are auth words, come out as item, and `model_not_found` or `invalid_request` with a 404/400 status come out as item too. `ENVIRONMENT_SUBTYPES` = `error_during_execution`, `error_max_budget_usd`. Every other error subtype is item.
- The chat adapter `src/core/chat/agent.ts` already lists all 13 words (`ASSISTANT_ERRORS`, `assistantCause`), but exports the same 4-word `AUTH_ERRORS`. `src/core/settings/preview-agent.ts` imports that set. So the chat and the preview have the same auth gap. That stays out of scope (different subsystem, portal copy): a follow-up with `Trigger: next edit of src/core/chat/agent.ts AUTH_ERRORS`.

Recommendation (inference, grounded in rule R):

| Word / signal | Class | Why |
|---|---|---|
| `authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`, `billing_error`, `verification_required`, `cloud_credential_error` | auth | Account-wide; the SDK groups them first in the union. Stop the batch and spend nothing (exit 2 when `ok=0`, as today). |
| `rate_limit` | limit | As today. |
| `overloaded`, `server_error`, `unknown` | environment | Not the item's fault. |
| `model_not_found` (retired or unknown model, a `/settings` model the CLI no longer knows) | environment | The same for every item. 3 in a row → `stopped:`, dropped uncounted. Stopping at once (like auth) was considered. Rejected: the 3-streak stop already bounds the waste, and a 404 costs no tokens. |
| `invalid_request` | environment | Ambiguous: a schema the CLI rejects (systemic) or an item-specific 400. Under rule R an item-specific one is still counted when a later item passes, so environment is the safe default. |
| `max_output_tokens` | item | The output of this input was too long. Caused by the item, counted under the new (b) rule. |
| no word, status 401/403 | auth | As today. |
| no word, status 429 | limit | As today. |
| no word, any other status (4xx included) or none | environment | Replaces `status == null \|\| status >= 500`. An unknown future 4xx is held, not spent. |
| `terminal ∈ ITEM_TERMINAL_REASONS`, subtypes `error_max_turns`/`error_max_structured_output_retries`, invalid structured output | item | As today (positive evidence of the item). |

- Carry the word into the reason as ` error=<word>`: an allow-listed word only, never free text. `stopped: authentication failure` becomes `stopped: authentication failure error=<word|status_<n>|api_key>` (OB-332). The `^stopped: ` prefix stays, which is all the wrapper reads.
- The OB-330 "last attempt decides" rule needs no change for this mapping: both attempts see the same account and model. OB-330 stays later.
- OB-317: replace `issues[0]?.message` with the `validateSummary` format (`src/core/db/digests.ts` `validateSummary`: `at <path>: <message>`) plus ` issues=<n>`.
- OB-331: the `catch` uses `describeError(err)` (`src/core/fatal.ts`), passed through `oneLine`, instead of `err.message`.
- OB-334: `tailSuffix()` is appended to error results too (today only `no_result` and `thrown` get it).
- Follow-up `filters-prompts-model` #1/#3: `oneLine` strips `"` and control characters, because the reason is printed inside `reason="…"`. `sanitizeDetail` (`src/core/transcripts/types.ts`) is the existing helper to compare against; the caps (300/500) stay.

### (b) Item-failure hold (OB-325, OB-327) and rule R

Observed in `src/core/run-summarise.ts`:

- `summariseOne` calls `store.recordFailure` for item class before the batch loop sees `streak`. So the 3 failures that print `stopped: 3 summaries failed in a row` have already spent their attempts.
- Rule R (`createPendingFailures`) holds environment entries only.
- `databaseFailure` adds `{ reason: "database write failed: …" }` to `pending`, which `settle` later spends as an attempt. It prints `class=environment record=failed` even when the real outcome was an item failure (`recordFailure` threw) or a paid success (`save` threw).
- The single-id path counts an item failure through `summariseOne` (archived `env-failures-and-unsent-week/plan.md` Phase 2: "item failure → row as today").

Recommended end rule:

| Event | Environment entries | Item entries |
|---|---|---|
| a later item passes (`pass`) | counted | counted |
| the batch stops (3 in a row, auth, limit) | dropped (uncounted) | dropped (uncounted) |
| natural end, `hadPass` | counted | counted |
| natural end, no pass | dropped | **counted** |
| aged (`waitingSince` ≥ `STUCK_AFTER_MS`) | counted at once (` counted=age`) | counted at once (` counted=age`) |

- Why item entries are counted at a natural end without a pass: holding them like rule R would retry one genuinely bad item on every quiet night until the 7-day bound. "Count unless the batch stopped" keeps FR-013's attempt limit (`prd.md` FR-013, Socrates note "kept z limitem prób") and closes OB-325 for the systemic case. That case always ends in a stop, because 3 in a row is the only way a systemic failure shows in one night.
- `PendingFailures<T>.end(hadPass)` needs the entry's class: either `T` carries `cls: "item" | "environment"`, or there is a second `createPendingFailures` for item entries with its own `end(true)`. A second instance is the smaller change: `pass`/`drop` are called on both, and `end(hadPass)` for environment with `end(true)` for item. `pending-failures.ts` is shared with `src/core/run-transcripts.ts` (rule R for transcripts). Transcripts must not change: a second instance keeps the helper untouched.
- OB-327: `recordFailure` moves to the batch loop (pending entries are written by `settle`) and to the single-id path. The per-item `failed …` line is printed before any write. A `save` that throws after a paid success prints the verdict line, then `video=<id> failed class=environment record=failed | <cause>`, and is **not** added to `pending`. The streak still increments, so 3 database faults stop the batch, and `record=failed` keeps the `db-write` alarm.
- Summary-line wording: `uncounted=` now also counts dropped item entries. `AGENTS.md` (summarise command: "environment failure … held under rule R … the summary line ends `uncounted=<n>`") must say "failures" in the same phase.
- EF-3 follow-up (`audit-fixes-batch` #5, a partial outage spends attempts): this does not change it. A partial outage that alternates passes and environment failures still counts at each pass, as rule R designs. It stays not fired.

### (c) Reclaiming an invalid stored summary (OB-335) and what readers show

Observed:

- `src/core/db/summaries.ts` `waiting`/`waitingPosts` SQL filter `s.item_id IS NULL`, so a row whose JSON fails `summarySchema` is never selected. `countExhausted`/`postsExhausted` also filter `s.item_id IS NULL`.
- `get` does `JSON.parse(r.json)` unvalidated. In `summariseOne` the `previous = store.get(id)` read runs **after** a paid success and **before** `save`. A non-JSON row makes it throw, the batch loop sends it to `databaseFailure`, and the paid summary is lost: one more reason to reclaim through a validated `get`. The single-id path's `existing && !force` prints that JSON, or throws.
- `src/core/db/digests.ts` `classifyVideo`/`classifyPost` return `invalid` whenever `json != null` and `validateSummary` fails, whatever `sAttempts` is. `eligible` lists those as `invalid`, never claimed. `runBuildDigest` prints `item=<id> skipped reason=…` and returns 1. `mode_friday` raises `WORST`.
- `weekEntries` SQL: `summaryFailed = (s.item_id IS NULL AND f.attempts >= ?)`. `save` deletes the failure row (`clearFailure`).

Recommendation (no migration):

1. `waiting`/`waitingPosts`: select `(s.item_id IS NULL OR NOT EXISTS (SELECT 1 FROM digest_items d WHERE d.item_id = i.id))` with `s.json` and keep the attempts filter `< ATTEMPT_LIMIT`. Then in TypeScript keep a row only when it has no summary or when `validateSummary(json).ok === false`. Reclaim only **unclaimed** rows, the same set `eligible().invalid` lists. A claimed row that turns unreadable later belongs to a built week, and re-summarising it would reach no mail: it gets OB-336's id line instead. The order (`COALESCE(f.attempts,0), published_at, id`) is unchanged.
2. `get` returns a validated row: `validateSummary` on read. An invalid row reads as `undefined` for the "existing" check in the single-id path, so `summarise <id>` re-summarises it without `--force`. `previous` is then skipped for an invalid row. `src/core/settings/preview.ts` already `safeParse`s `get(...)?.summary`; `src/core/status/dashboard.ts` calls `get` only for `ready` entries. Neither changes behaviour.
3. `save` already upserts (`ON CONFLICT(item_id) DO UPDATE`) and clears the failure row, so a successful reclaim needs no new SQL. A failed reclaim counts through `recordFailure` like any item.
4. `classifyVideo`: `json != null && !valid && (sAttempts ?? 0) >= ATTEMPT_LIMIT` → `{ kind: "ready", section: "no_transcript", cause: "summary_failed" }`. `classifyPost`, same condition → `{ kind: "ready", section: "post", cause: "summary_failed" }`. Invalid under the limit stays `invalid`: it stays visible and is reclaimed that night. The weekly exit 1 ends after at most 3 nightly summarise runs that reach the item.
5. `entries` (`weekEntries`): add `f.attempts` to the select and compute `summaryFailed = attempts >= ATTEMPT_LIMIT && (json == null || !validateSummary(json).ok)` in code. For such an entry `summary` becomes `null`, so `renderDigest` lists a video under „⚠️ Bez transkryptu” with „ — nie udało się streścić” and a post in `postsFailed` with the same suffix. Neither counts as `unreadable`, so the build exits 0.
6. `countExhausted`/`countPostsExhausted` (header `exhausted=`/`posts_exhausted=`) miss an invalid row at the limit, because the SQL has `s.item_id IS NULL`. Make them count rows with no summary or an invalid one, by the same code-side filter. Otherwise the header understates the count. This is a count only, no alarm reads the header's `exhausted=` (see (d)).

What readers show after the change (existing copy only):

- `src/core/status/items.ts` `stateOf` → `src/app/items/[id]/item-detail.tsx`: an invalid + exhausted item changes from `invalid` („Zapisane podsumowanie jest nieczytelne.”) to `summary_failed` („Podsumowanie nie powstało. Powód: …”, from `failure(id)`). Invalid under the limit is unchanged.
- `src/core/status/dashboard.ts` `counts.invalid` (→ `src/app/dashboard/queue-sentences.tsx` „nieczytelne”) drops by the exhausted ones. `waiting.posts` (`summaries.waitingPosts().length`) now includes invalid unclaimed posts, which is correct: they are waiting. The dashboard's video waiting count comes from `transcripts.waitingVideos`, not the summary store.
- No E2E spec or seed depends on an invalid summary (`grep` of `tests/e2e` for „nieczytelne”/`invalid`: only addresses and a fake manual log).

`weekEntries` follow-up (`source-health-and-blog-fixes` #4 / `digest-email-delivery` #1 / `failed-item-retries` #7):

- The case: a video claimed as `summary_failed` and later summarised by id. `save` deletes the failure row, so on a rebuild of the same unsent week `summaryFailed` is false and the „Bez transkryptu” line loses its suffix.
- The reclaim needs the code-side `summaryFailed` above. The by-id case is a different matter: once the failure row is gone, nothing stored says the claim's cause was `summary_failed` (`digest_items` has only `section`). Inferring it from `t.status = 'ok'` would mislabel a `no_captions` claim whose transcript was later fetched by id (`pnpm run transcripts <id>`). A correct fix needs a stored claim cause, which is a migration. **Carry**, with the trigger unchanged.

### (d) Alarm words, thresholds, advisory status (OB-316, OB-328, OB-337 part, OB-340)

Observed:

- `deploy/systemd/ai-digest-run.sh` `daily_alerts`: `settings_alerts` runs before the exit-code gate, then rc ≥ 2 → `<step>-exit<rc>`, and `((rc == 1)) || return 0`. Then, for summarise, `^stopped: ` → `summarise-stopped` and `(record|count)=failed` → `db-write`.
- `only_advisory_reasons` lists 8 tokens and must equal `ADVISORY_REASONS` (`src/core/run-notify-failure.ts`). The test `deploy/systemd/ai-digest-run.test.ts` ("the advisory set of the script equals ADVISORY_REASONS") parses the `case` line by regex.
- `ADVISORY_SENTENCE` needs one entry per advisory token: `runNotifyFailure` indexes `ADVISORY_SENTENCE[t]!` in its daily branch.
- `friday_alerts` returns at once unless the step is `send`. `check_fail` appends to `RUN_REASONS`, and `mode_friday` raises `WORST ≥ 1` for any reason. `FRIDAY_SENTENCE` filters to known tokens, so an unknown token gets no sentence and does not crash.

Recommendations:

- **OB-316, engine.**
  - `summaryLine` gains ` watch=<n> skim=<n> skip=<n> post_watch=<n> post_skim=<n> post_skip=<n>`, after `posts_deferred=` and before `usageWords()`. `AGENTS.md` says the line "ends ` tokens=… usage=…`", so it must keep that ending.
  - The early `auth`/`limit` returns print `summaryLine()` too, so the words appear on every summary line.
- **OB-316, wrapper: advisory `verdict-skew`.**
  - Sits in `daily_alerts` next to `settings_alerts`, before the rc gate: an all-`skip` batch exits 0.
  - It greps the summary line: `^summarise: ok=[0-9]+ .* watch=([0-9]+) skim=([0-9]+) skip=([0-9]+) `. It fires when `watch+skim+skip ≥ 5` and one of the three equals the sum.
  - An old-image line has no `watch=` and does not match, so it never alarms. The fixtures need that old line as a no-alarm case.
  - Posts are counted but never judged: the v2 post prompt (sha8 `6d868e99`) gave posts 0 watch / 0 skim / 10 skip on the tuning corpus (`context/archive/2026-11-26-verdict-skim-narrowing/handoff.md` § 3, follow-up 5). Any post rule would alarm on the expected outcome.
  - The threshold and rule are `[human-review]`. The PRD is silent on a distribution alarm. Business Logic (`prd.md` "## Business Logic": "przy wątpliwości między „skim” a „skip” wygrywa „skip”") makes small all-`skip` nights plausible, hence N = 5 rather than 1–2.
  - The nightly video volume in production could not be measured here: the local `data/ai-digest.db` has 0 `summaries` rows, read with `sqlite3 -readonly`. N is a proposal.
  - Non-goal check: `prd.md` Non-Goals "Brak alertów w czasie rzeczywistym" is not violated. This is one more reason on the existing daily alarm mail, not a real-time alert.
- **OB-328: advisory `summarise-exhausted`.**
  - Fires when the *summary* line has `exhausted=[1-9]`: `^summarise: ok=[0-9]+ failed=[0-9]+ exhausted=[1-9]`.
  - Pitfall: the *header* also has ` exhausted=<all-time count>`, nonzero for months. A bare `exhausted=[1-9]` grep would alarm every night.
  - An exhaustion comes with a failure, so the night exits 1. Placing the check before the rc gate (beside `verdict-skew`) keeps the two summary-line greps together and safe against an exit-0 shape.
  - Advisory: the item is listed once in the Friday digest, so the run did its job. The mail tells the owner it happened.
- **OB-337 part: Friday reason `digest-skipped`.**
  - `friday_alerts build-digest`: `^build-digest: week=[0-9]{4}-W[0-9]{2} .* skipped=[1-9]` → `check_fail digest-skipped`, plus a `FRIDAY_SENTENCE` entry (Polish, `[human-review]` like the earlier DESIGN-GAP sentences).
  - The exit is already 1 from the build. The reason only names it in `run: mode=friday alert=yes reasons=…`.
  - The `send-*` tokens stay later, as change.md says.
  - The `engine-store-faults` follow-up "escalate Friday advisory reasons" does not fire: `digest-skipped` is an ordinary Friday reason, not an advisory one. Friday has no advisory set.
- **OB-340.**
  - The `build-digest:` line gains ` post_watch=<n> post_skim=<n> post_skip=<n> unreadable=<n>` before ` sources_failing=`. `AGENTS.md` says the line "ends ` sources_failing=<n>`", so it must keep that ending.
  - No new `run: mode=friday verdicts=` wrapper line. `ssh ad-ops runs` keeps only the last 12 Friday `run:` lines over 14 days, and each Friday already prints several. The verdict signal that matters is nightly (`verdict-skew`). Would change it: the owner wanting a weekly tally in `ad-ops runs`.

### (e) Parsers of the `summarise:` and `build-digest:` lines

| Reader | What it matches | Constraint on the change |
|---|---|---|
| `ai-digest-run.sh` `settings_alerts` | header `^summarise: .* settings=([a-z_]{1,20})( \|$)`, first match | The header stays unchanged. The summary line must not contain ` settings=` (it does not). |
| `ai-digest-run.sh` `daily_alerts` | `^stopped: ` anywhere in output; `(record\|count)=failed` anywhere | New stop words keep the prefix. New words must not include `record=failed`/`count=failed` except for real write faults. |
| `ai-digest-run.sh` `friday_alerts` | `send` lines only (`recipients=`, `sent … rejected=`) | `build-digest` is a new branch; the `send` branches stay byte-identical. |
| `ai-digest-run.sh` `only_advisory_reasons` | `case` token list | Equals `ADVISORY_REASONS` (seam test by regex). |
| `deploy/engine-line-fixtures.ts` | `SUMMARISE_SETTINGS_*` header EREs, `HEAD`, `OLD_IMAGE_LINES`/`NEW_IMAGE_LINES` | New EREs for the summary line and the build line, each with an old-image (no words) no-alarm row and a new-image row. The `reason` union type gains the new tokens. |
| `deploy/systemd/ai-digest-run.test.ts` | asserts the script contains each fixture ERE verbatim; stub-runs `daily`/`friday` with `STUB_OUT_<step>` | New cases: skew yes/no and an old image; exhausted on the summary line vs only in the header; `digest-skipped`. |
| `src/core/run-notify-failure.ts` | `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE` (`[a-z0-9-]{1,40}` tokens), `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE` | The new tokens fit the grammar. Sentences are added for the advisory tokens (required) and for `digest-skipped`. |
| `record-run --reasons` (`src/core/run-record-run.ts`) | `^(?!sk-)[a-z0-9-]{1,40}$` | `verdict-skew`, `summarise-exhausted` and `digest-skipped` fit. |
| `deploy/ops/ad-ops-root` `cmd_runs` | only `^<ts>run: mode=<m> ` and `portal:` lines | Engine lines are never read, so no change. New `run:` reason tokens show through `alert=yes reasons=`. |
| Portal (`src/core/manual/status.ts`, the dashboard log `<details>`) | shows the masked raw log, no parse | None. |
| `tests/e2e/manual-run.spec.ts` | a fake log string `build-digest: 1 summary invalid` | None (not an engine line). |
| `src/core/run-summarise.test.ts`, `src/core/run-build-digest.test.ts`, `src/core/summarise/agent.test.ts` | exact line assertions | Updated in the phase that changes each line. |
| `AGENTS.md` (Commands), `deploy/README.md` (§ 7 alarm policy, the `build-digest:` example) | prose | Updated in the same phase as the line or wrapper change. |

## Code References

- `src/core/summarise/agent.ts` `AUTH_ERRORS`, `ITEM_TERMINAL_REASONS`, `ENVIRONMENT_SUBTYPES`, `attempt`, `oneLine`, `tailSuffix`: the classifier (a).
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` `SDKAssistantMessageError`, `TerminalReason`, `SDKAPIRetryMessage`: SDK 0.3.322 words (a).
- `src/core/chat/agent.ts` `ASSISTANT_ERRORS`, `AUTH_ERRORS`; `src/core/settings/preview-agent.ts`: the same auth gap, out of scope (a).
- `src/core/run-summarise.ts` `summariseOne`, `databaseFailure`, `settle`, `summaryLine`, batch loop: accounting (b) and the line (d).
- `src/core/pending-failures.ts` `createPendingFailures`, shared with `src/core/run-transcripts.ts` (b).
- `src/core/db/attempts.ts` `ATTEMPT_LIMIT`, `STUCK_AFTER_MS` (7 days) (b).
- `src/core/db/summaries.ts` `waiting`, `waitingPosts`, `get`, `exhausted`, `postsExhausted`, `save`/`clearFailure` (c).
- `src/core/db/digests.ts` `validateSummary`, `classifyVideo`, `classifyPost`, `eligible`, `weekEntries`/`entries` (c).
- `src/core/digest/render.ts` `verdictOf`, `renderDigest` counts, `postLine`, „Bez transkryptu” section (c), OB-339/OB-341.
- `src/core/run-build-digest.ts` `skipped`, the `item=` loop, the `build-digest:` line (OB-336, OB-340).
- `src/core/status/items.ts` `stateOf`; `src/app/items/[id]/item-detail.tsx`; `src/core/status/dashboard.ts` `counts.invalid`, `waitingPosts`; `src/app/dashboard/queue-sentences.tsx` (c).
- `src/core/mail/compose.ts` `SUMMARY_LINE`: the subject reads the Markdown count line, so OB-339 changes the subject number through `renderDigest` only.
- `deploy/systemd/ai-digest-run.sh` `settings_alerts`, `daily_alerts`, `friday_alerts`, `only_advisory_reasons`, `check_fail`, `mode_friday`, `step` (d), (e).
- `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE`, `DAILY_ALERT_LINE_RE`, `FRIDAY_REASONS_LINE_RE` (d).
- `deploy/engine-line-fixtures.ts`; `deploy/systemd/ai-digest-run.test.ts` (advisory-set seam and fixture seam) (e).

### Render findings OB-336, OB-339, OB-341 (same loop)

- OB-339: `renderDigest` `summary` branch does `counts[v]++` before `counts.unreadable++` for an unreadable entry. Fix: count only readable entries in `counts[v]`, so the subject and the „N nowych · …” line stop counting an unreadable item as „warto obejrzeć”.
- Placement: keep the entry under its column verdict, as the existing `line()` with `UNREADABLE` does. This needs no new copy (closes verdict-skim follow-up 1 for the count part). The section choice is the owner's text, so it is not moved.
- OB-341: `verdictOf` guards with `VERDICTS.includes(v)`. An unknown or null column falls back to `skim` placement, never `groups[v]` undefined.
- OB-336: `renderDigest` returns `unreadableIds: { id, reason }[]` (the reason from `validateSummary`). `runBuildDigest` prints `item=<id> skipped reason=<…> claimed=yes` for each, beside the existing `eligible.invalid` lines, which keep their exact spelling.
- After (c), an invalid + exhausted claimed entry has `summary: null` and is not unreadable, so it gets no skipped line.

## Architecture Insights

- Rule R is the project's single mechanism for "don't spend attempts on things that are not the item's fault". The cleanest OB-324 map leans on it: any ambiguous word goes to environment, and rule R decides counting from what the rest of the batch shows.
- The engine-line seam (`deploy/engine-line-fixtures.ts`) is the contract between image and wrapper. New wrapper words need an old-image no-alarm row because the reinstall of `deploy/` and the image deploy happen at different times (runbook § 15).
- The digest classifier (`classifyVideo`/`classifyPost`) is shared by the engine and the portal. A class change is visible in both, which is why (c) keeps to existing `ItemClass` kinds.

## Historical Context (from prior changes)

- `context/archive/2026-11-11-env-failures-and-unsent-week/plan.md` Phase 2: introduced rule R for summarise ("environment failures follow rule R …; item class as today", single id: "item failure → row as today"). (b) extends it to item entries without changing environment semantics.
- `context/archive/2026-11-26-verdict-skim-narrowing/handoff.md` § 3: corpus outcome videos 1/3/16, posts 0/0/10 with the v2 prompts. That is the basis for the video-only skew rule.
- `context/archive/2026-11-11-failed-item-retries/` (`ATTEMPT_LIMIT`, `ON CONFLICT` upsert): why `save` needs no change for a reclaim.
- DG-2 (`2026-11-11-audit-fixes-batch` #2 / `2026-11-12-blog-post-summaries` #1) is the same defect as OB-335 and is closed by (c).

## Related Research

- `context/archive/2026-11-26-verdict-skim-narrowing/research.md` (verdict rules and prompt tuning).
- `context/changes/summarise-failure-visibility/change.md` (claims table this research builds on).

## Live call

Not needed, and not made. The only fact a live call could add is which word a retired model really produces (report § 8, "unproven").

- The recommended map is robust to the answer. `model_not_found` → environment. A bare 404 with no word → environment through the new status fallback. A `model_error` terminal reason with no word or status → environment, because it is not in `ITEM_TERMINAL_REASONS`.
- Every path ends uncounted at the 3-streak stop.
- Proving it would need a bogus model id against the subscription on a temporary root (profile § 8). That costs a call, and the map's outcome would not change.

## Proposed phases for `/10x-plan` (5 coarse phases)

1. **Classifier (`agent.ts`)**: OB-324 map, ` error=` word, OB-317, OB-331, OB-334, the `oneLine` scrub. Driver `tdd` (fake `query`, `agent.test.ts`). No UI; Full e2e: no.
2. **Batch accounting and the summary line (`run-summarise.ts`, a second pending instance)**: OB-325 hold rule, OB-327 write order, OB-332 stop word, verdict counts on `summaryLine` (OB-316 engine part), `AGENTS.md` summarise text. Driver `tdd`. No UI; Full e2e: no.
3. **Reclaim invalid summaries (`summaries.ts`, `digests.ts`, the single-id path)**: OB-335 (waiting filter, validated `get`, exhausted counts, classify branch, code-side `summaryFailed`). Driver `tdd`. It changes what the portal item page and the dashboard count show for one rare state, with existing copy and no rendered-component edit. Full e2e: no, with `src/core/status/items` and dashboard unit tests (impl-review and CI run the suite).
4. **Digest build and render (`render.ts`, `run-build-digest.ts`)**: OB-336, OB-339, OB-341, OB-340 build-line words; `AGENTS.md` build-digest text. Driver `tdd`. The digest Markdown (mail) changes in counts only; no portal UI; Full e2e: no.
5. **Wrapper and seam, all of `deploy/` in one phase**: `verdict-skew`, `summarise-exhausted` (advisory), `digest-skipped` (Friday). Also `ADVISORY_REASONS`/`ADVISORY_SENTENCE`/`FRIDAY_SENTENCE` in `run-notify-failure.ts`, `engine-line-fixtures.ts`, the wrapper tests and `deploy/README.md` § 7. Driver `tdd` (stub-run wrapper tests). Needs the reinstall at ship. No UI; Full e2e: no.

No phase touches a rendered UI component or a route handler. Phase 3 is the only one whose output reaches portal pages, and only through data.

## Scope dropped or carried (beyond change.md)

- The `weekEntries` by-id suffix follow-up: **carried** (needs a stored claim cause = migration).
- The chat/preview `AUTH_ERRORS` gap: **out**, new follow-up.
- A `run: mode=friday verdicts=` wrapper line (OB-340 second half): **not added**.
- OB-330, OB-326, OB-318: stay later as change.md says.

## Open Questions

- `[human-review]` Skew rule and threshold (video-only, N = 5, 100% one verdict). Production nightly volume unmeasured.
- `[human-review]` Polish sentences for `verdict-skew`, `summarise-exhausted` (advisory) and `digest-skipped` (Friday) are DESIGN-GAP proposals in the plan, for the owner to accept.
- Whether `summarise-exhausted` should be advisory (recommended) or a hard alarm: owner's call; advisory matches FR-013's "digest wychodzi mimo błędów".
