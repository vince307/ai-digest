# Follow-ups — first-video-fetch-review

## 1. Channel with no uploads answering 404

`listUploads` treats `pageInfo.totalResults === 0` as "no uploads". A real zero-upload channel may answer 404 `playlistNotFound` instead, which still fails the channel. Add a `channels.list` `videoCount` check before listing.

Trigger: first channel with no uploads in sources.yaml

## 2. Re-entering deleted pending rows and abandoned premieres

A deleted pending row that reappears on the first uploads page gets a new `seen_at`. A premiere that never starts stays `pending` forever; an attempt limit is needed.

Trigger: S-05 (re-entry `seen_at`); FR-013 for the attempt limit

## 3. Cron line needs no `cd`

The engine now anchors paths to the repo root, so the cron entry can drop `cd <repo> &&`. Confirm after merge that the next scheduled run collects into the repo's `data/`.

Trigger: F-02

## 4. Empty-lookup guard per batch (impl-review F1)

`collectChannel` guards only the whole lookup (`lookupIds.length >= 2 && lengths.size === 0`). With more than 50 ids, `lookupLengths` batches; a transient empty last batch (where pending ids sit) deletes them while the first batch answered. Add a per-batch guard in `lookupLengths` (`bad_response` when a batch of 2 or more ids returns no items).

Trigger: a channel run looks up more than 50 ids while it has pending rows

## 5. Guard fails a channel with only absent fresh ids (impl-review F2)

Absent fresh ids are never stored and are looked up every run; 2 or more of them with no pending row fail the channel (exit 1) until they age past `max_age_days`. If seen, apply the guard in `collectChannel` only when `pendingIds` is non-empty and rely on the `unavailable` warn line for fresh ids.

Trigger: a run exits 1 with "videos.list returned no items" for a channel that has no pending rows

## 6. Harmonogram zastępuje poprawkę linii crona

Decyzja właściciela 2026-11-11 (wiersz 3.11): linia crona z `cd` nie istnieje na serwerze; harmonogram (timer, kadencja, katalog roboczy) robi S-07, więc #3 zamyka się tam.

Trigger: S-07

Closed by automatic-friday-run, phase 3: the units mount the root by absolute path, no `cd` (§ 3 and § 6 of this file)
