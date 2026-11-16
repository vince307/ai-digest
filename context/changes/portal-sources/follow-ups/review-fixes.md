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
