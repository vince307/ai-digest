# Follow-ups — digest-email-delivery (S-06)

1. Carried from failed-item-retries #7: an exhausted summary failure summarised by id loses its `summaryFailed` suffix on a rebuild (`createDigestStore` `weekEntries`). `render.ts` was not edited here; the trigger is unchanged.
   Trigger: next edit of `src/core/digest/render.ts` or `createDigestStore` `weekEntries`
2. First real send: check the e-mail landed in the inbox of `MAIL_TO`, not in spam (roadmap Unknown); if in spam, mark "not spam" and check SPF/DKIM of the sender domain. `[human]` row 4.13.
   Trigger: first real send (`[human]` row 4.12)
3. S-07 must chain `build-digest` then `send`, map `send` exit 1 (`not built`, `uncertain`, failed) to its failure e-mail, and decide whether an older unsent week is caught up (`send <week>`) or only reported.
   Trigger: S-07
4. Weeks built on the server before this slice (if any) have no send marker and appear as `send: unsent older week=<label>` lines on the first automatic `send`.
   Trigger: S-07 first server run
5. Decyzja właściciela 2026-11-11 (audyt SE-1, zmienia odpowiedź na #3): tydzień na pewno niewysłany (brak znacznika) automatyczny `send` dosyła przed bieżącym; tydzień niepewny (znacznik `kept`) nigdy automatycznie — exit 1 i mail o błędzie w S-07, ręczne `send <tydzień>`. Miejsca z audytu: `src/core/run-send.ts` `runSend` (pętla `unsentOlder` w trybie auto, kod wyjścia), `src/core/db/digests.ts` `unsentOlder`/`restoreSendStarted`.
   Trigger: fix:env-failures-and-unsent-week (przed S-07)
