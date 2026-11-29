# Visual review — `portal-feedback-overview` rows 1.7, 3.7, 4.7 (2026-11-29)

Visual gate step of run `2026-11-28-m3`, slice S-04. Subjects: the overview card „Źródła z problemem” (FR-017) and the
one message rule (FR-018) on `/settings`, `/sources`, `/guests` and the share page. Capture method, roots and file list:
`../screenshots/README.md`. Claude-in-Chrome (preflight browser), visual port 3101 only, standalone build of the branch
(rebuilt after `a004af5`), engine roots seeded by `tests/e2e/support/engine-seed.ts` under the scratchpad, SMTP to the
test sink on 3103.

## Captured (69 frames, one of them the before-fix evidence)

| view | states | widths × themes |
|---|---|---|
| `/` | 4 problem sources; more than 5 (7); all OK; engine unavailable | 1280 and 400 × dark, light; 1000 in at least one theme per state (both for 4 problems and unavailable) |
| `/settings` | success toast; inline refusal; stale notice; recipients refusal list | toast 1280/1000/400 × both; refusal 1280/400 × both + 1000 dark; stale and recipients 1280/400 × both |
| `/settings` | toast with the pressed button at the 400 px viewport bottom | before and after the fix, dark |
| `/sources` | add refusal; after a confirmed removal | 1280/400 × both |
| `/guests` | invite toast; row toast („Gość wyłączony.”); refusals invalid / owner / exists | invite 1280/400 × both; row toast 400 dark; refusals 1280 dark+light, 400 dark+light |
| share page | copy toast (also flipped to the top at 400 px); copy failure inline; send refusal inline | toast 1280 × both, 400 × both; failure and refusal 1280 dark, 400 light |

States not reachable here: a `/sources` success toast needs a feed check over the internet or a YouTube key (the
SSRF-guarded add refuses local feeds), so only the add refusal was captured; the success path is the same `settledBy`
as the guests invite (code-reviewed, PF/portal-sources specs). A confirmed removal has no toast by design (plan:
„a confirmed delete only clears the page message”; the row goes and focus moves to the list heading — checked).

## DOM and keyboard checks (in the page, not from the picture)

- The toast is the always-mounted `role="status"` „Wynik akcji”; it holds text only for a success (every refusal frame
  read `toastState()` = empty), and an inline refusal sits in the acting card's own `role="status"`.
- Toast vs the form it answers (row 4.7), measured with `getBoundingClientRect` inside the frame:
  - 1280/1000, filters saved with the button centred: toast 691–736, form 222–402, overlap 0.
  - 400, button centred: toast 680–744, form 56–402, overlap 0. Guests invite (page end): button overlap 0.
  - 400, button at the bottom edge (716–760): **before the fix** the toast (680–744) covered 9161 px² of the button and
    20762 px² of the form; **after `a004af5`** the toast sits at 16–80 (`data-top`), overlap 0 with button and form.
    The same flip shows on the share page's „Kopiuj Markdown” at the bottom edge.
- After a confirmed removal focus lands on the „Źródła” heading (`sources-heading`), the row is gone; no dialog opened
  with initial focus on the destructive button (not re-measured here; `action-skew.spec.ts` asserts „Anuluj”).
- `scrollWidth` equal to the frame width on every frame; the theme class matched `ai-digest-theme`.

## Hand-checked values

Read-only from `r1/root/data/ai-digest.db` (`sqlite3 -readonly … "select * from source_health"`), page in Europe/Warsaw
(CET, UTC+1):
- `@e2e-failing` `problem=failed`, `problem_since=2026-11-29T01:15:16.955Z`, `last_reason=HTTP 500 e2e` → 01:15 + 1 h =
  02:15 → row „Błąd · od 29 lis, 02:15 · HTTP 500 e2e”. Match.
- `hollow.e2e.invalid` `problem=empty`, same time, `no entries` → „Brak wpisów · od 29 lis, 02:15 · no entries”. Match.
- `fresh`/`gone-soon` have no row → state `never` → „Jeszcze nie sprawdzono”. `@e2e-steady` `problem=NULL` → ok, not
  listed. Problem count 4 = 5 sources − 1 ok. Match.
- r2: 8 sources in `sources.yaml` (2 channels, 6 feeds) − 1 ok (steady) = 7 problems; cap `PROBLEM_CAP` 5 → 5 rows in
  severity order (failed, empty, then never in file order: fresh, gone-soon, extra-one) and „i 7 − 5 = 2 więcej”. Match.
- After the four removals on r1 the tile reads „1 · Wszystkie działają poprawnie” and the card the kit sentence. Match.

## Against the kit and the accepted frames

- Toast vs the kit's `#toast` (`designs/signal/dist/app/app.css`): bottom right, `surface-raised`, `border-strong`,
  shadow, small text, no close control — same pattern; ours spans the width below 800 px (DESIGN-GAP 2, row 3.6).
- Overview card vs `2026-11-22-signal-portal` overview frames: same `Card` (title + aside link, divided rows, the
  `SourceRow` of `/sources` in its compact layout), panel borders without shadow, tokens only. The kit has no such card
  (DESIGN-GAP 1, row 1.6). With the engine unavailable the card is absent and the runs/state row is followed directly by
  „Ręczny przebieg”: no empty area.
- Inline refusals use the warning tone under the form footer as in the accepted settings frames; the stale notice keeps
  the shared `StalePageNotice` with „Odśwież”.

## Discrepancies

1. **Fixed (`a004af5`) — the toast covered the button it answered at 400 px** (impl-review F9, row 4.7). Evidence
   `before-fix-settings-toast-covers-button-400-dark`. `ActionMessageProvider` now remembers the control that started
   the action (`pointerdown`/`focusin`, so Safari's unfocused buttons count) and `ActionToast` moves to the top
   (`data-top`) when the bottom placement would cover it; the rule is `src/lib/action-message.ts` `toastCoversAnchor`
   with four Vitest rows (deliberate break: rule returns false → two rows red; restored). At the top the toast may cover
   text above the pressed control for 5 s (pointer-events none); a neighbouring form's button can sit under the toast at
   1280 (e.g. „Zapisz model” under the filters toast) — not the answering form, so within the row.
2. **Observation, not fixed — the all-OK tile sentence wraps at 1280** („Wszystkie działają / poprawnie” with the check
   icon). The plan's decision named this wrap as the trigger for a short form; the tile row does not grow (the first
   tile already wraps to two lines), so the kit sentence stays and the choice goes to the owner with row 1.6.
3. **Observation, pre-existing — recipients refusal copy**: a list with one valid and two invalid addresses answers
   „Podaj co najmniej jeden poprawny adres. Niepoprawne: nie-adres, zly@.” (`src/app/settings/copy.ts`
   `RECIPIENT_TEXT.invalid`, on main since `36f8096`); the list is right, the first sentence reads oddly. Follow-up #9.
4. **Observation, known — the share copy failure is muted** (no warning tone, shares the autosave status line):
   follow-up #7 (F8), row 4.8.

VISUAL: PASS — overview (problems, >5, all OK, unavailable) and the message rule on settings/sources/guests/share match the Signal patterns in both themes at 1280/1000/400 with values hand-checked; the 400 px toast-over-button overlap (F9) fixed in a004af5 and re-captured
