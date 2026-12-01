# Follow-ups — summarise-failure-visibility

## Open

1. Chat and preview adapters lack the two auth words.
   `src/core/chat/agent.ts` `AUTH_ERRORS` has no `verification_required` / `cloud_credential_error`, so a chat turn or a
   settings preview classifies them as an ordinary error instead of an account-wide stop (the summarise adapter has
   them since Phase 1).
   Trigger: the next edit of `src/core/chat/agent.ts` error classification.

2. By-id `weekEntries` suffix (carried).
   A claimed item whose summary turned unreadable shows through `summaryFailed` only by the stored failure row; a
   stored claim cause would let the digest say why.
   Trigger: the next edit of `src/core/digest/render.ts` or `weekEntries` together with a migration on `digest_items`.

3. A digest is never all „Pomiń”: the owner wants the engine to pick one item automatically (2026-11-26, „z automatu
   jeden wybieramy, żeby zawsze był”). Planned as the separate change `digest-always-one-pick`; `verdict-skew` stays an
   advisory in this change.
   Trigger: `digest-always-one-pick` opened.

4. The `verdict-skew` mail sentence still says the one-pick rule „jest planowana”.
   `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["verdict-skew"]` ends „osobna reguła gwarantująca jeden wybór
   jest planowana”; the rule shipped as `digest-always-one-pick` (#132, 2026-11-27). Owner decision 2026-12-01 (H-228):
   the rule and threshold stay, the sentence ends with a pointer to „⭐ Wybór automatyczny” instead (wording proposed
   by the fix, the owner accepts it).
   Trigger: fix:<next audit or alarm fix slice>.

## Closed with evidence

- DG-2 (`audit-fixes-batch` #2 / `blog-post-summaries` #1): an invalid stored summary is reclaimed (Phase 3).
- verdict-skim #1: unreadable entries no longer count as „warto obejrzeć” (Phase 4, `render.ts`).
- `filters-prompts-model` #1 / #3: item/environment classification and clean reasons (Phases 1-2).
- Single-id `summarise <id>` save that throws: now prints `record=failed | <cause>` on stderr after the verdict line and exits 1, no attempt spent (impl-review fix, `run-summarise.test.ts` "single id: a save that throws…").
- Reasons with zod's quoted enum options: the invalid-output reason goes through `oneLine` (impl-review fix, `agent.test.ts` "an invalid enum issue keeps no quotes").
- The `get` part of verdict-skim #4 / `filters-prompts-model` #5: `get` returns `undefined` for an invalid row (Phase 3).
