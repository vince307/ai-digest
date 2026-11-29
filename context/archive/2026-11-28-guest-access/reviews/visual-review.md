# Visual review — `guest-access` rows 5.6 and 6.9 (2026-11-29)

Visual gate step of run `2026-11-28-m3`, slice S-02. Subjects: `/login` with the guest address field, the guest's item
list and item page (no chat), and the owner's `/guests`. Capture method, data and file list: `../screenshots/README.md`.
Claude-in-Chrome (preflight browser), visual port 3101 only, standalone build of the branch (rebuilt after `a6e835d`),
engine root seeded by `tests/e2e/support/engine-seed.ts` under the scratchpad, SMTP to the test sink on 3103.

## Captured (54 frames, one of them the before-fix evidence)

| view | states | widths × themes |
|---|---|---|
| `/login` | empty, filled, after „Wyślij link logowania” | 1280, 400 × dark, light; filled and sent also 1000 dark |
| guest `/items` | list | 1280, 1000, 400 × dark, light |
| guest `/items/<id>` | item page without chat | 1280, 1000, 400 × dark, light |
| `/guests` | no guest | 1280, 1000, 400 × dark, light |
| `/guests` | invited, active with login history, disabled, expired (one list) | 1280, 1000 × dark, light; 400 dark (top) and light (history open) |
| `/guests` | „Zaproszenie wysłane.” | 1280, 400 × dark, light |
| `/guests` | refusals: invalid (1280 dark, 400 dark/light), exists and owner (1280 dark, card crop) | as listed |
| `/guests` | „Usuń” dialog; after a confirmed removal | dialog 1280, 400 × dark, light; after-delete 400 light |

How the expired state was reached: `pnpm run guests` has no clock option, so `inviteGuest`
(`src/core/guests/operations.ts`, the operation the CLI and the portal call) was run once through tsx with
`now = Date.now() − 8 days` against the scratch root (a script under the scratchpad, never in the repo). No database
was edited by hand; every other state came through the UI.

## DOM and keyboard checks (in the page, not from the picture)

- `/login`: label „Adres e-mail (dla gości)”, hint „Właściciel zostawia pole puste.”, the status after sending is the
  neutral „Jeśli logowanie jest dozwolone, link jest już w drodze. …” for an unknown address, and the sink received no
  mail for any of the six unknown addresses (mail count stayed 0 until the owner's own request).
- Guest: the confirm landed on `/items`; nav „Główna nawigacja” has one link, „Materiały”; the item page has the summary
  headings („W skrócie”, „Co nowego”, „Dla kogo”, „Fragmenty”), no „Rozmowa” heading and no textarea; the reading
  measure comes from the `max-w-reading` wrapper of `item-detail.tsx`, so the full-width card (no chat column) keeps
  short lines.
- „Usuń”: an in-page `role="alertdialog"` (`ConfirmDelete`, no `window.confirm`), initial focus on „Anuluj” (never on
  „Usuń bezpowrotnie”), Escape closes it and returns focus to the row's „Usuń”, a confirmed removal takes the row away
  and moves focus to the „Goście” heading (`guests-heading`).
- `scrollWidth` equal to the frame width at 1280, 1000 and 400; theme class matched `ai-digest-theme` on every frame.

## Hand-checked values

Read-only from `<root>/data/guests.db` after the second login (`sqlite3 -readonly`), page in Europe/Warsaw (CET, UTC+1):
- anna `activated_at` `2026-11-28T23:43:48.385Z` → 23:43 + 1 h = 00:43 on 29 Nov → „aktywny od 29 lis, 00:43”. Match.
- anna `guest_logins` `23:43:48.385Z` and `23:45:01.737Z` → „ostatnie logowanie 29 lis, 00:45” and the history
  „29 lis, 00:45 / 29 lis, 00:43” (newest first). Match.
- darek `invite_expires_at` `2026-11-27T23:42:37.159Z` < page time `2026-11-28T23:45Z` → derived status `expired` →
  „wygasło” (warning tone); the CLI `guests list` printed `status=expired` too. Other invitations expire
  `2026-12-05T23:4x` (invited + 7 days, `INVITE_TTL_DAYS`) → „zaproszony”. Match.

## Against the accepted frames and the kit

- `/guests` vs `2026-11-22-signal-portal-settings` `sources-*`: same page header (mono kicker, display h1, lede), the
  list card with title + aside and divided rows, the form card on the right at 1280 (`wide:grid-cols-sources`), one
  column below 1150 px, the quiet „Usuń”, the same `ConfirmDelete` dialog (eyebrow, name in quotes, note, „Anuluj” /
  „Usuń bezpowrotnie”), panel borders without shadow, tokens only. Status tones: success for „aktywny”, warning for
  „wygasło”, muted for „zaproszony”/„wyłączony”.
- `/login` vs the accepted login card: same card, mark, title and button; the field and hint are the new DESIGN-GAP 1.
- Guest list and item page vs `2026-11-22-signal-portal` `items-*` and `detail-*`: identical list and detail, the
  sidebar/top bar holds only „Materiały”, the item card spans the main column where the owner sees the chat beside it.
- The kit has no guest, invitation or address-field screen: DESIGN-GAPs 1–5 stand (rows 5.5 and 6.8, owner).

## Discrepancies

1. **Fixed (`a6e835d`)**: a refused invitation („exists”, „owner”, „invalid”) wiped the typed address — React resets
   an uncontrolled form after every action — while `/sources` keeps it (`before-fix-exists-field-cleared-1280-dark`).
   `type="email"` also put the browser's own English bubble in front of the Polish server message „Podaj jeden poprawny
   adres e-mail.”. `InviteForm` is now controlled like `AddSourceForm` (cleared only on „invited”), `type="text"` with
   `inputMode="email"`; the server's normaliser (`src/core/guests/address.ts`) is the one check.
2. **Fixed (`a6e835d`)**: when a long status line (active guest: „aktywny od … · ostatnie logowanie …”) wrapped the
   actions under the address, they jumped to the left edge while every other row keeps them right; `GuestActions` now
   carries `ml-auto`, so wrapped actions stay right (also at 400 px, like the sources' „Usuń”).
3. **Gap, not fixed — impl-review F3 is visible**: on a client navigation to `/items` the owner's nav loses its links
   while the page streams. Measured with a MutationObserver after clicking „Materiały” on `/`: nav anchors 1 (the brand
   only) at +16 ms and +49 ms, 6 at +314 ms (local build, scratch root). Both fixes the follow-up names are trade-offs
   (show the guest's set to everyone, or guess the owner's set for a guest), so the choice is left to the owner;
   follow-up #4 updated with the measurement.
4. **Gap, not fixed**: at 400 px the owner's top bar has five links in its horizontally scrolling row (scrollWidth 437
   in 368): „Goście” starts at x=379 and is cut, so on `/guests` the active link is off-screen until the row is
   scrolled. The scrolling row is the accepted Signal pattern; follow-up #7.

VISUAL: GAPS — login, guest list/item and /guests match the Signal patterns in both themes at 1280/1000/400 with values hand-checked; two form/row defects fixed in a6e835d; owner nav empties for ~0.3 s while /items streams (F3) and „Goście” sits off-screen in the 400 px top bar
