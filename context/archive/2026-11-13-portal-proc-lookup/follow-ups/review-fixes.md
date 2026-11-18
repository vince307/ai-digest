# Follow-ups — portal-proc-lookup

## 1. Fixture cleanup removes every `lookupfx-*` dir (impl-review F2)

`afterAll` in describe "the lookup run against fixture /proc trees" (`deploy/systemd/ai-digest-run.test.ts`) deletes all `lookupfx-*` entries of `tmpdir()`, not only those this run created; two local Vitest runs of the file at once could delete each other's fixtures. Keep the `mkdtempSync` results in an array and remove only those.
Trigger: the next edit of `deploy/systemd/ai-digest-run.test.ts`, or a flaky `lookup run against fixture /proc trees` case

Closed in substance: afterAll removes only the dirs in made[] (checked by digest-recipients-test-mail p4).

## 2. Runbook drill copies `stop_js` from a file not on the server (impl-review F3)

`deploy/README.md` § 16 drill uses `stop_js` from `scripts/image-smoke.sh`; the server holds only `deploy/`, so the maintainer pastes the string by hand.
Trigger: the maintainer's hung-server drill (row 4.11 of the archived portal-backup-watch plan) tripping on the copy step
