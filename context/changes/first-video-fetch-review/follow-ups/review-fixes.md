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
