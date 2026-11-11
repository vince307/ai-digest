# Follow-ups — video-verdict-summary (S-04)

Each item ends with its trigger line; later slices grep for them.

1. Server `summarise` run: needs network to the Claude API, a writable `CLAUDE_CONFIG_DIR` under the container's `--read-only`, and a telemetry opt-out decision.
   Trigger: S-07 (scheduled digest run on the VPS)
2. `apiKeySource` value under `CLAUDE_CODE_OAUTH_TOKEN` is unobserved (statically `none`; the adapter denylists API-key sources). Observe it on the first token run.
   Trigger: S-07 (first run with `CLAUDE_CODE_OAUTH_TOKEN`)
3. Summary history for verdict-shift review (`--force` overwrites without history; test plan § 3 Phase 2).
   Trigger: test-plan § 3 Phase 2 work, or the first request to compare verdicts across prompt versions
4. Retry limit over summaries that keep failing (today a failed video is retried on every batch).
   Trigger: S-08
   Closed by failed-item-retries (S-08), phase 4: failed summaries are stored in `summary_failures` and exhausted at `ATTEMPT_LIMIT` (phase 3), listed once with a suffix (phase 4).
5. Reuse the channel label lookup (`channelLabels`/`labelFor` in `src/core/summarise/input.ts`) for digest lines.
   Trigger: S-05
6. SDK or model bump procedure: re-run the tuning set in `tuning.md` on a temporary root and compare verdicts before and after.
   Trigger: next `@anthropic-ai/claude-agent-sdk` or `SUMMARY_MODEL` bump
7. Remove the nine `minimumReleaseAgeExclude` entries from `pnpm-workspace.yaml` once `0.3.322` is older than the release-age window (published 2026-11-10T01:57Z), so the supply-chain guard covers the SDK again; `pnpm install --frozen-lockfile` must still pass. (impl-review F3)
   Trigger: the next `pnpm install` / dependency change after 2026-11-12, or the next SDK bump (whichever first)
8. Prompt-input hardening left from impl-review F8: collapse whitespace in the header fields of `buildUserMessage` (`src/core/summarise/input.ts`; a creator-controlled title with a newline can forge header lines); validate the stored JSON in `createSummaryStore().get` with `summarySchema.safeParse`; switch `save` from `INSERT OR REPLACE` to `ON CONFLICT(item_id) DO UPDATE` like `createTranscriptStore`; consider `z.toJSONSchema(summarySchema, { target: "draft-7" })` in `cliJsonSchema` (needs a live call) and an explicit minimal `env` for the SDK subprocess.
   Trigger: S-05 (first reader of `summaries`) or the next edit of `src/core/summarise/`
   Closed by failed-item-retries (S-08), phase 4: `save` half only (`ON CONFLICT DO UPDATE`, phase 2); the rest of #8 stays open.

Closed by automatic-friday-run, phase 3: `summarise` runs under the wrapper flags (read-only, tmpfs Claude home); image smoke proves it

Closed here: follow-up `2026-11-08-vps-agent-ops` #1 (global Claude CLI version skew) is closed by Phase 4: the image now carries only the SDK-bundled binary (2.1.322).

Found in Phase 5 (fixed there): the CLI rejects the `$schema` URI that zod emits; `cliJsonSchema()` in `src/core/summarise/agent.ts` drops it. Unit tests with a fake `query` could not see this; only a live call did.

Carried (observability-fixes): #8 — its trigger "next edit of `src/core/summarise/`" fired in Phase 3 but the item is prompt-input and store hardening, not observability, so it stays open under S-05 (first reader of `summaries`).

9. Decyzja właściciela 2026-11-11 (wiersz 5.12): wyjątek `minimumReleaseAgeExclude` do usunięcia, gdy paczki SDK 0.3.322 przekroczą próg wieku. `pnpm-workspace.yaml` nie ustawia `minimumReleaseAge`, więc obowiązuje domyślne 1440 min (pnpm 11+; repo ma pnpm 12): publikacja 2026-11-10T01:57Z + 1 dzień = próg minął 2026-11-11T01:57Z. Doprecyzowuje datę z #7.
   Trigger: najbliższy `pnpm install` / zmiana zależności po 2026-11-11T01:57Z albo następny bump SDK (co pierwsze)
