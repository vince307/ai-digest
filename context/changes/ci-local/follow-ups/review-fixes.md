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
