# Follow-ups — gated-server-deploy

## Retire the `Image` workflow

`Deploy` builds and pushes the image itself; `Image` stays only as a manual fallback and a second place that holds the lint/test steps.

Trigger: first green real Deploy

## Reduced-env smoke of the image

`scripts/image-smoke.sh` and `ad-deploy-root` smoke run the image with the full environment of the runner/host; a smoke with a reduced environment (no inherited variables) would catch an accidental dependency.

Trigger: a change to `job_image` in `scripts/ci-local.sh`

## Separate uid for the engine data and the cron `cd`

The engine data under `/opt/ai-digest/root/` is owned by uid 1000 (probably CoiledSpring's `deploy`), and a cron/timer entry must `cd` to the repo root or set `AI_DIGEST_ROOT`.

Trigger: S-07

## A `ci-local` success overwritten by `error`

`Deploy` fires on the `success` status event. If a later `error`/`failure` status replaces that success on the same sha, an already started deploy of that sha is not stopped.

Trigger: a deploy of a sha whose final `ci-local` is `error`
