# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-tdd` step for phase 3 (list mail without owner sections, docs, seam sweep), the last phase, committed as `30c0f7b`. All three phases are implemented; `change.md` is `implemented`.
The next step must not weaken the owner byte-identity row (`compose.test.ts` hash): the strip lives in `composeListMail` only.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, from `main` at `efd5874` |
| Commits | docs x4, `6ee6507` p1, `4957595` p2, `30c0f7b` p3, handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): [reviewer] 1.9, 2.9, 2.10, 3.7, 3.8; [human] 1.8, 3.9, 3.10 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/digest/render.ts` | exports `NO_TRANSCRIPT_TITLE`, `SOURCES_FAILING_TITLE`, used by `renderDigest` |
| `src/core/mail/list-mail.ts` | `stripOwnerSections` (exact `## <title>` block to next `## ` or end, blank lines collapsed, one trailing newline; unchanged Markdown returned as is), used by `composeListMail` only |
| tests | `list-mail.test.ts` (describe „owner-only sections”, 5 rows), `compose.test.ts` (describe „owner mail”: both headings kept, sha256 taken before the strip) |
| `AGENTS.md`, `deploy/README.md` | `newsletter-start`, run-line words (`skipped|refused reason=`, `result=none`), `held` line, `store=`, one-click 503, `via=`, list mail sections; README § 7 and § 15 reasons list |
| `follow-ups/review-fixes.md` | #5 closed with `30c0f7b`, #3 with `4957595` |
| `plan.md`, `change.md` | rows 3.1–3.6 ticked; status implemented |

## 3. Verification

| Check | Result |
|---|---|
| RED (stub `stripOwnerSections` returned input) | `AssertionError: expected '# AI Digest W49\n\n3 nowych · 2 warto…' not to contain '⚠️ Bez transkryptu'`; 5 failures first run (one was a test-shape error in the footer regex, fixed) |
| GREEN | mail+digest suites green; full Vitest 250 files / 5041 tests (p2 head 5035, +6; baseline 5013, +28), sandbox disabled |
| Lint, format:check, typecheck | OK |
| build, smoke 3100 | OK (`portal-local: ok`) |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Break B1: strip inside `composeDigestMail` | owner row red: `expected '# AI Digest W49…' to contain '## ⚠️ Bez transkryptu'` (first attempt was a TDZ ReferenceError, red for the wrong reason, discarded and redone), restored |
| Break B2: cut to end instead of next `## ` | 2 rows red (middle section, single blank line), restored |
| Meta-check | B1 proves the owner mail is untouched through content plus hash; B2 proves the next-heading bound; the `neither section` row stays green under both by design |
| Seam greps (3.4) | `never touches`: only unrelated hits (plan_db breaker, guests handle, stamps, Caddyfile, a guest-store test); `never changes the exit`: AGENTS.md usage line only; `Error("read")`: none; `after the alert line`: two test names that are correct (daily record; list trigger after alert line, its comment now matches); `Bez transkryptu` / `Źródła z błędami`: literals only in `render.ts` constants and tests (plus unrelated item-page UI copy); the `deliver.ts` „row stays started” comment is accurate after OB-421 |
| Servers | none left running |

## 4. Next command

`/10x-impl-review newsletter-delivery-audit-fixes`

## 5. Open

- [human] rows: 1.8 (accept `FRIDAY_SENTENCE["newsletter-start"]`, `[human-review]` decision 1); 3.9, 3.10 post-ship, all `blocks: none`. [reviewer] 1.9, 2.9, 2.10, 3.7, 3.8 (CI at ship, expect no `flaky` line; #143 may recur).
- DESIGN-GAP: `FRIDAY_SENTENCE["newsletter-start"]` text.
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 deferred with Trigger.
- Timing: Friday 2026-12-04 05:00–09:15 refuses deploy and reinstall; the wrapper half needs the reinstall.
- Known: a list mail whose edition has an item literally titled like an owner section heading would be cut (headings are exact lines, render-produced).

## 6. Autonomous decisions

1. Skill gates decided in place: one commit, proposed message, stop after phase 3. Phase stays `Driver: tdd`; the docs and seam sweep are the inline part (docs have no test), no `tdd → impl`.
2. The owner-byte-identity hash was taken on the unchanged `composeDigestMail` before any strip existed (the fixture contains both sections). Would change: nothing.
3. Docs state `newsletter-start` in README § 7 (list run paragraph) and § 15 (reasons list), AGENTS.md in the `deploy/` bullet and the `newsletter send` command line.
