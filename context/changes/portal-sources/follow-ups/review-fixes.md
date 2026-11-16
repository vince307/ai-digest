# Follow-ups — portal-sources (S-06)

Each entry has a `Trigger:` line; a later slice greps for it.

1. `channels.json` (the channel-id cache) is not pruned when a channel is removed; harmless leftovers.
   Trigger: any slice that touches `src/core/youtube/` caching, or a cache that grows noticeably.
2. Feed autodiscovery (a blog's home page URL instead of its feed URL) is re-deferred; the add form takes a feed URL only.
   Trigger: owner asks for „dodaj blog po adresie strony”.
3. The daily `fetch` collectors (`collect-blogs.ts`, `blogs/page.ts`) still use plain `fetch`: no SSRF guard on collector requests (only the add check is guarded).
   Trigger: a slice that lets the portal or another untrusted input choose a feed URL without the add check, or any collector hardening.
4. No enable/disable toggle („Uwzględniaj to źródło”) per source; not in FR-010.
   Trigger: owner asks to pause a source without deleting it (S-07 or later).
5. `ui-literals`-clean dialog uses `w-11/12`; the kit's `w-[calc(100%-32px)]` is not allowed in views.
   Trigger: a second dialog in the portal (then publish a dialog-width token).
6. The blocked-address CLI line still echoes the typed input (`Refused <input>: …`); the portal never does.
   Trigger: the CLI output being shipped to a shared log.

## From the implementation review (2026-11-16, `reviews/impl-review.md`)

7. F5 — `src/core/sources/lock.ts` `withSourcesLock`: two writers that both see a stale lock can both enter (B's `rmSync` deletes A's fresh lock), and the `finally` unlinks the path without checking it is still this writer's lock. Needs a crashed writer plus two writers at once. Fix: rename the stale file to a unique name before unlinking and release only a lock holding this writer's nonce.
   Trigger: a third writer of the store (a scheduled job or an API), or any `busy`/lost-edit report.
8. F6 — `tests/e2e/portal-sources.spec.ts` „Anuluj keeps the row…”: with the dialog skipped the test goes red only as a 30 s test timeout on the „Anuluj” click (the removal unmounts the dialog), not as an assertion that names the rule. Fix: count the Server Action POSTs (`page.on("request")` with a `next-action` header) and assert zero before „Usuń bezpowrotnie”.
   Trigger: the next edit of `portal-sources.spec.ts` or of `confirm-delete.tsx`.
9. F7 — `src/core/net/address.ts` `isBlockedAddress` lets through Teredo `2001::/32`, the TEST-NETs, `2001:db8::/32`, `100::/64`, `fec0::/10` and `192.88.99.0/24` (none is a local or metadata address).
   Trigger: the collector-side guard of item 3, or any new reserved-range report.
10. F8 — `src/core/sources/operations.ts` `addSource` maps `SourceEditError` code `invalid_entry` (the entry fails the schema after the edit) to `refused/invalid_input`; the plan listed only `not_listed|last_channel|invalid`. Kept: the code is the user's entry failing the schema, not a broken store (that is `invalid` → `failed`, the AS-10 test). Also: a blog key is stored as the trimmed input, not `URL.href` (userinfo kept as typed).
   Trigger: a `refused invalid_input` for an entry that `classifySource` accepted, or the next edit of `addSourceEntry`.
11. F9 — small portal follow-ups: `src/app/sources/actions.ts` `logEvent` gives every event a unique `dedupKey`, filling `portal/log.ts`'s 256-entry `seen` map (add a no-dedup option); a `not_listed` remove refusal does not revalidate, so a row removed by the CLI meanwhile stays until reload; focus falls to `body` after a successful delete; `src/components/reading-desk/source-row.tsx` imports icons from `src/app/dashboard/icons` (shared component depending on a route folder); the YAML-to-list mapping is repeated in `src/core/status/sources.ts` `readSourceStates` and `src/core/status/dashboard.ts` `readEngineStatus`.
   Trigger: the next edit of `src/app/sources/` or `src/components/reading-desk/source-row.tsx`.
