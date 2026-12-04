# Handoff — `demo-account` (slice S-10)

Written by the `/10x-research demo-account` step of run `2026-12-04-audit-batch`. `research.md` resolves the store
(`data/demo.db`, own track), the login path (`/login/verify` reused, third lookup in `confirmLoginLink`), the guards,
the reachable-surface map, the redaction seams and a 6-phase shape. Do not get wrong: **redaction lives in the server
props builders** (recipient and guest addresses, USD, prompt text, owner chat threads and the manual-run log all reach
client leaves or server HTML today) and `requireOwner` stays owner-only — demo reads through a new `requireViewer()`.

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` (merge of #163) |
| Commits | 2 on the branch after `ce38697`: `docs(demo-account): change identity (autonomous run)`, `docs(demo-account): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/demo-account/research.md` | research: role model, gate, reachable-surface map, private-data seams, store/door/mail/ops patterns, design binding (incl. the kit's static example chat), recommendations per unknown, 6 proposed phases |
| `context/changes/demo-account/change.md` | frontmatter only: `status: new` → `preparing`, `updated` 2026-12-04 (body unchanged) |
| `context/changes/demo-account/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/demo-account` (observed) |
| Spot-checks of worker claims (grep, observed) | `metric-strip.tsx` `MetricStrip` 4-cell grid; `list-mail.ts` `composeListMail` adds `List-Unsubscribe` and a newsletter footer; `editions.ts` `latestSent` present; `session.ts` `requireOwner` redirects non-owner to `/items`; `public-form.ts` `WindowKind` = newsletter, newsletter_door, tester; `run-backup.ts` guests/newsletter under `AI_DIGEST_BACKUP_PEOPLE`; `engine-line-fixtures.ts` client EREs match `caller=owner` only; `navLinks` owner vs `/items` only |
| Design kit read | `designs/signal/dist/app/index.html` `.demo-strip`; `app.css` `.demo-strip`, `.callout`, `.tag`; `app.js` detail template example chat |
| `metadata-guard.mjs inspect` / `mark-researched` | change.md sha matched; `changed: true` |
| Gate (lint/typecheck/vitest/build/smoke/e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan demo-account`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (administrator ARIOM, purpose, 12 months, right to removal; PRD v4 OQ6, D13) before the first real outside entry on production; the door ships closed behind a `portal.env` switch until then — `context/changes/demo-account/research.md` „Recommendations to the plan” (Consent row) — blocks: none
- QUESTION: Leave `data/demo.db` out of the people backup in this slice (D16 says „jeśli plan tak zdecyduje”; adding it widens `SNAP_FILE_RE`/`SUMS_LINE_RE` and needs the owner's Pi pull-script copy) — `src/core/run-backup.ts` optional stores list, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE` — blocks: none
- DESIGN-GAPs: 1, 2, 3 (banner label), 5, 8, 9, 10, 11 unchanged; 4 and 6 get the kit's `.callout`/`.tag` visual; 7 narrowed (kit detail template has the example chat panel „Rozmowa o materiale”, tag „PRZYKŁAD”, callout copy); **new 12**: placement of the „Demo: N nowych w 7 dni” tile (`MetricStrip` holds four cells).
- PRD silent: 12-month retention clock start (consent vs last entry; recommended last entry) — plan decides.
- Follow-ups: guest-access #5 (scan page rule) and #6 (role unions, dead `readSessionCookie`, `findGuestByAddress`) in scope; `readBoundedBody` swap (audit-s09-fixes #1) **does not fire** under the recommended design (no owner route edited); guest-access #4, #7 carried. Forward note for S-03 `guest-chat-pool` (third role in `Role`/`Caller`/`NavRole`, `chatForRole`, chat pool gate) still to be written into `follow-ups/review-fixes.md` at archive.
- Rollback exposure to note in the plan: a reinstalled wrapper with a `demo-prune` step on image `ce38697` gives a daily advisory until roll-forward (same as `newsletter-prune`).

## 6. Autonomous decisions

1. **Store: `data/demo.db` on a new track.** Rejected: `guests-migrations` `0002` (previous image reads it as
   `DB_TOO_NEW` via `read-only.ts` `versionFailure` → guest login breaks after rollback). Changes if: the owner
   wants one people list and accepts the rollback break.
2. **Guards: new `requireViewer()`/`requireDemo()`, `requireOwner` and `routeSession("owner")` untouched.**
   Rejected: widening `requireOwner` or `requireReader` (would open every Server Action or put owner pages behind a
   guest-capable guard). Changes if: the plan finds an owner page that must stay closed to demo (then it keeps
   `requireOwner`).
3. **Recommended backup out of this slice** `[human-review]` (D16 leaves it to the plan; deferring avoids an owner
   Pi step and a regex widening inside this run). Changes if: the owner wants the contacts backed up now — then a
   separate flag set only by the new wrapper plus a frozen-regex test.
4. **Door closed by a portal.env switch until the consent text is accepted** `[human-review]` (OQ6 „pierwsze
   wejście na produkcji czeka na akceptację”). Rejected: shipping the CTA live with a proposed text. Changes if: the
   owner accepts the text before the plan or implement step.
5. **Owner contacts on `/guests`, no new nav link.** Rejected: an 8th `/settings` section (index fixed at 7, and
   section 07 shows counts only by FR-028). Changes if: the design source places it elsewhere.
6. **Phase shape: 6 coarse phases** (store+ops tdd; role+gate tdd; door+entry; read-only views+redaction;
   sample+owner side; e2e). Changes if: plan review finds a phase too large for one implement agent.
