# Handoff — `digest-always-one-pick` (slice fix:digest-always-one-pick)

Written by the `/10x-research` step of run `2026-11-27-one-pick`: `research.md` recommends a deterministic,
render-time pick (no prompt, schema or migration change; stored verdict unchanged). The next agent must not get wrong:
the summary line must keep the prefix the previous image's `compose.ts` `SUMMARY_LINE` reads (append only), and the
pick fires only when the four **readable** watch/skim counts are 0 and a readable skip entry exists.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-always-one-pick`, cut from `main` at `74b8780` |
| Commits | 2 on the branch (`3878686` change identity; this step `docs(digest-always-one-pick): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-always-one-pick/research.md` | Research: weighting options (a)/(b)/(c) compared, recommendation (b), ranking key, mark/subject/line proposals, rollback analysis, phase shape |
| `context/changes/digest-always-one-pick/change.md` | Frontmatter only: `status: new → preparing` |
| `context/changes/digest-always-one-pick/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-always-one-pick` (observed) |
| `sqlite3 -readonly data/ai-digest.db "SELECT count(*) FROM summaries"` | `0` — no local summaries; key not measured on real rows (evidence gap in research.md) |
| grep `nowych · ` / `warto obejrzeć ·` over `src deploy scripts tests` | one parser: `src/core/mail/compose.ts` `SUMMARY_LINE` (observed) |
| grep `build-digest` in `deploy/systemd/ai-digest-run.sh` | only `BUILD_SKIPPED_ERE` grep in `friday_alerts` (observed) |
| lint / typecheck / unit / build / smoke / e2e | not run — docs-only step, no code changed |
| Claude calls | 0 |

## 4. Next command

`/10x-plan digest-always-one-pick`

## 5. Open

- Plan needs a `[human]` row: owner accepts the Polish mark (`## ⭐ Wybór automatyczny` + explanatory line), the
  subject `AI Digest W<ww> — <n> warto obejrzeć, 1 wybór automatyczny` and the summary-line suffix
  ` · wybór automatyczny: 1` (research.md § Summary) — `src/core/digest/render.ts` `renderDigest`,
  `src/core/mail/compose.ts` `composeDigestMail`.
- Evidence gap: ranking key (`whats_new.length`, `highlights.length`, complete text, newer `publishedAt`, `id`) not
  measured on real skip rows; owner check on the first real all-„Pomiń” digest.
- Follow-ups to file in the plan/archive: portal pick mark (DESIGN-GAP, Trigger „owner asks to see the pick in the
  portal, or the pick gets stored”); model score hybrid (c) (Trigger „owner judges the deterministic pick poor on a
  real week”). Carried unchanged: `2026-11-11-digest-email-delivery` #1 (needs a `digest_items` migration),
  `2026-11-26-verdict-skim-narrowing` #5.
- `[human-review]` carried from `change.md` decision 5: the promoted item departs from „pogrupowane według werdyktu”
  (`context/foundation/prd.md` FR-009, § Business Logic); PRD update via `/10x-prd` after ship.

## 6. Autonomous decisions

- **Weighting (b) deterministic** over (a) model score and (c) hybrid: old rows dominate W49, stored owner prompts
  would not emit a score, (a)/(c) cost live calls and touch the shared output schema. Would change: the owner finding
  the deterministic pick poor on a real week → (c) on top of the same fallback.
- **Pick condition on readable counts only** (`watch+skim+postWatch+postSkim == 0`, ≥1 readable skip): an unreadable
  entry neither blocks nor is a candidate. Would change: owner treating an unreadable watch line as „outside Pomiń”.
- **Subject keeps the honest watch count and names the pick**; summary-line counts stay stored verdicts. Would
  change: owner wanting „1 warto obejrzeć”.
- **` auto_pick=<0|1>` informational word** appended to the `build-digest:` line, no alarm, one seam fixture row.
  Would change: owner wanting an alarm on an all-skip week (then wrapper + seam in the same phase).
- **Phases 2–3, all `Driver: tdd`, `Full e2e in phase gate: no`** (no UI/route). Would change: a portal mark.
- Research done locally (no sub-agents): the scope is four engine files and one seam; delegation would have re-read the
  same files.
