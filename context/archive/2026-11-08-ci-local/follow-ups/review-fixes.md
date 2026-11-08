# Follow-ups — ci-local

## Retire or rework the Image workflow when F-02 delivers images
`Image` (`publish`, the unreachable `image` job) is kept only as the manual GHCR path. F-02 should deliver images from the Mac (CoiledSpring's deploy-local pattern) and then retire or rework it.
Trigger: F-02

## test-plan.md still says CI runs in Actions
`context/foundation/test-plan.md` describes the CI gate as a GitHub Actions run; it is now the local `ci-local` status. The skill that owns the file must refresh it.
Trigger: /10x-test-plan --refresh

## Close the ci-gate follow-up "Widen the standing authorisation"
`context/archive/2026-11-07-ci-gate/follow-ups/review-fixes.md` still lists "Widen the standing authorisation"; profile § 5 now grants merge on a green `ci-local` status. Close it with a pointer to this change. ("Google Fonts fetched at build" stays there; check it with `scripts/ci-local.sh --log <sha> gate`.)
Trigger: /10x-archive ci-local

## Run the image smoke with a reduced environment (impl-review F4)
`scripts/ci-local.sh` `job_image` runs the commit's `scripts/image-smoke.sh` on the host with the maintainer's full shell environment, and its output goes to `.ci-local/<sha>/image.log`. Run it under a reduced env (keep what Docker Desktop needs to find its context/socket) and say "trusted commits only" in `deploy/README.md` § 11. Needs a real run to prove Docker still resolves.
Trigger: F-02 (it reworks image delivery and the smoke), or any run of `scripts/ci-local.sh` on a commit not written by the maintainer or the run

## Harden the signal and lock windows (impl-review F6, F7)
`scripts/ci-local.sh`: set `pending_posted`/`final_done` around the POSTs in `post_status` callers so a signal cannot leave `pending` or overwrite a posted success with `error`; `trap … TERM` should exit 143; the lock takeover still has a tiny race between `mkdir` and the pid write (empty pid read as dead holder).
Trigger: a `ci-local` status seen stuck at `pending`, or two `ad-ci` runs observed at once
